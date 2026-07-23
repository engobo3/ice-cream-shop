const functions = require("firebase-functions");
const admin = require("firebase-admin");
const Flutterwave = require("flutterwave-node-v3");
const cors = require("cors")({ origin: true });
const { GoogleGenerativeAI } = require("@google/generative-ai");

admin.initializeApp();

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || functions.config().gemini?.api_key || "");

// Initialize Flutterwave with keys from Firebase Setup
// User must run: firebase functions:config:set flutterwave.public_key="PK..." flutterwave.secret_key="SK..."
// Or hardcode for testing (NOT RECOMMENDED FOR PROD)
const flw = new Flutterwave(
    process.env.FLUTTERWAVE_PUBLIC_KEY || "FLWPUBK_TEST-SANDBOX",
    process.env.FLUTTERWAVE_SECRET_KEY || "FLWSECK_TEST-SANDBOX"
);

// ---------------------------------------------------------------------------
// Payment provider configuration.
//
// PAYMENT_PROVIDER selects how customer web orders get paid:
//   'simulated'   (default) — no external processor. The client calls
//                 confirmSimulatedPayment after showing a fake USSD prompt.
//                 Full demo flow works with zero credentials.
//   'flutterwave' — hosted payment page (initiatePayment returns a redirect
//                 link) + webhook confirmation (flutterwaveWebhook). Requires
//                 FLUTTERWAVE_SECRET_KEY and FLUTTERWAVE_WEBHOOK_HASH env vars
//                 on the function.
//
// The provider decision lives SERVER-side on purpose: the client just calls
// initiatePayment and branches on the returned mode, so swapping providers
// (e.g. to FlexPay or CinetPay for better DRC mobile-money coverage) never
// touches client code.
// ---------------------------------------------------------------------------
const PAYMENT_PROVIDER = process.env.PAYMENT_PROVIDER || 'simulated';
const FLUTTERWAVE_WEBHOOK_HASH = process.env.FLUTTERWAVE_WEBHOOK_HASH || '';

// Guard against a malicious client sending huge nested paymentDetails (would
// otherwise be stored as-is and cost reads later). 2 KB is plenty for last4 /
// provider / phone fields — anything bigger is suspicious.
const MAX_PAYMENT_DETAILS_BYTES = 2000;
function validatePaymentDetails(d) {
    if (d == null) return;
    if (typeof d !== 'object' || Array.isArray(d)) {
        throw new functions.https.HttpsError('invalid-argument', 'paymentDetails must be an object.');
    }
    if (JSON.stringify(d).length > MAX_PAYMENT_DETAILS_BYTES) {
        throw new functions.https.HttpsError('invalid-argument', 'paymentDetails exceeds maximum size.');
    }
}

// Server-authoritative POS order creation.
//
// Why a Cloud Function instead of a client-side Firestore transaction:
// - Client cannot be trusted to compute totalPrice (could lie about item prices).
// - Client cannot be trusted to pick which batches to deduct.
// - Order number generation must be atomic with order write to avoid duplicates.
//
// The client sends only the cart + payment metadata. The function:
//   1. Auth + role check (employee/manager/admin)
//   2. Fetches authoritative flavor prices from Firestore
//   3. Applies active sale discount server-side
//   4. Runs a transaction that: reads FIFO batches, validates stock, deducts
//      qty, computes COGS, assigns the next order number, writes the order doc
// Returns { orderId, orderNumber, totalPrice, totalCost }.
exports.createPosOrder = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }

    const db = admin.firestore();
    const uid = context.auth.uid;

    // Role check
    const userDoc = await db.collection('users').doc(uid).get();
    if (!userDoc.exists) {
        throw new functions.https.HttpsError('permission-denied', 'User profile not found.');
    }
    const role = userDoc.data().role;
    if (!['employee', 'manager', 'admin'].includes(role)) {
        throw new functions.https.HttpsError('permission-denied', 'Insufficient role for POS.');
    }

    // Input validation
    const { items, paymentMethod, paymentDetails, customerName, customerPhone } = data || {};

    if (!Array.isArray(items) || items.length === 0) {
        throw new functions.https.HttpsError('invalid-argument', 'items is required and must be a non-empty array.');
    }
    for (const item of items) {
        // Number.isInteger rejects NaN, Infinity, and fractionals — a bare
        // `typeof === 'number'` let all three through and corrupted totals.
        if (!item || typeof item.flavorId !== 'string'
            || !Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 1000) {
            throw new functions.https.HttpsError('invalid-argument', 'Each item must have flavorId (string) and an integer quantity between 1 and 1000.');
        }
    }
    if (!['cash', 'card', 'mobile_money'].includes(paymentMethod)) {
        throw new functions.https.HttpsError('invalid-argument', 'paymentMethod must be cash | card | mobile_money.');
    }
    validatePaymentDetails(paymentDetails);

    // Fetch authoritative flavor docs
    const flavorIds = [...new Set(items.map(i => i.flavorId))];
    const flavorSnaps = await db.getAll(...flavorIds.map(id => db.collection('flavors').doc(id)));
    const flavorsById = {};
    for (const snap of flavorSnaps) {
        if (!snap.exists) {
            throw new functions.https.HttpsError('failed-precondition', `Flavor ${snap.id} not found.`);
        }
        flavorsById[snap.id] = snap.data();
    }

    // Read active sale config (config/sales)
    const saleSnap = await db.collection('config').doc('sales').get();
    const sale = saleSnap.exists ? saleSnap.data() : null;
    const discountPct = sale && sale.isActive ? (sale.discountPercentage || 0) : 0;

    // Compute server-side prices and total
    let totalPrice = 0;
    const enrichedItems = items.map(item => {
        const flavor = flavorsById[item.flavorId];
        const finalPrice = Math.round(flavor.price * (1 - discountPct / 100));
        totalPrice += finalPrice * item.quantity;
        return {
            id: `${item.flavorId}-${item.type || 'cornet'}`,
            flavorId: item.flavorId,
            name: flavor.name,
            price: finalPrice, // cents, server-computed
            type: item.type || 'cornet',
            quantity: item.quantity,
            image: flavor.image || '',
        };
    });

    // Pre-read candidate FIFO batches per item (re-validated inside the transaction).
    const candidatesByItem = await Promise.all(
        enrichedItems.map(async (item) => {
            const snap = await db.collection('inventory_batches')
                .where('flavorId', '==', item.flavorId)
                .where('qty', '>', 0)
                .get();
            const sortedRefs = snap.docs
                .slice()
                .sort((a, b) => {
                    const at = a.data().receivedDate?._seconds ?? a.data().receivedDate?.seconds ?? 0;
                    const bt = b.data().receivedDate?._seconds ?? b.data().receivedDate?.seconds ?? 0;
                    return at - bt;
                })
                .map(d => d.ref);
            return { item, refs: sortedRefs };
        })
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const result = await db.runTransaction(async (tx) => {
        let totalCost = 0;
        const writes = [];

        // All reads first.
        for (const { item, refs } of candidatesByItem) {
            let remaining = item.quantity;
            for (const ref of refs) {
                if (remaining <= 0) break;
                const snap = await tx.get(ref);
                if (!snap.exists) continue;
                const batch = snap.data();
                if (!batch || batch.qty <= 0) continue;
                const deduction = Math.min(batch.qty, remaining);
                totalCost += (batch.costPerUnit || 0) * deduction;
                writes.push({ ref, newQty: batch.qty - deduction });
                remaining -= deduction;
            }
            if (remaining > 0) {
                throw new functions.https.HttpsError('failed-precondition', `Stock insuffisant pour ${item.name}`);
            }
        }

        // Atomic order-number assignment: count today's orders inside the tx.
        const ordersTodaySnap = await tx.get(
            db.collection('orders').where('timestamp', '>=', today)
        );
        const orderNumber = ordersTodaySnap.size + 1;

        // Then all writes.
        for (const w of writes) {
            tx.update(w.ref, { qty: w.newQty });
        }

        const orderRef = db.collection('orders').doc();
        tx.set(orderRef, {
            items: enrichedItems,
            totalPrice,
            totalCost,
            discountAmount: 0,
            status: 'PAID',
            paymentMethod,
            paymentDetails: paymentDetails || null,
            customerName: customerName || null,
            customerPhone: customerPhone || null,
            orderNumber,
            source: 'pos',
            userId: uid,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            paidAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        return { orderId: orderRef.id, orderNumber, totalPrice, totalCost };
    });

    return result;
});

// Server-authoritative web/pickup order creation.
//
// Mirror of createPosOrder for the customer self-service flow (Cart.tsx). The
// key differences from POS:
// - status starts at PENDING_PAYMENT (no inventory deduction — that should
//   happen on payment confirmation, ideally via a payment-webhook function)
// - source is 'web'
// - server atomically applies loyalty-point redemption (50 pts → $5 off) AND
//   awards new points (1 pt per dollar spent) in the same transaction as the
//   order creation, so an abandoned checkout no longer silently burns points
// Returns { orderId, orderNumber, finalPrice, pointsEarned, pointsRedeemed }.
const POINTS_REDEEM_COST = 50;
const POINTS_REDEEM_DISCOUNT_CENTS = 500;

exports.createWebOrder = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }

    const db = admin.firestore();
    const uid = context.auth.uid;

    // Input validation
    const { items, pickup, paymentMethod, paymentDetails, redeemPoints } = data || {};

    if (!Array.isArray(items) || items.length === 0) {
        throw new functions.https.HttpsError('invalid-argument', 'items is required and must be a non-empty array.');
    }
    for (const item of items) {
        // Number.isInteger rejects NaN, Infinity, and fractionals — a bare
        // `typeof === 'number'` let all three through and corrupted totals.
        if (!item || typeof item.flavorId !== 'string'
            || !Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 1000) {
            throw new functions.https.HttpsError('invalid-argument', 'Each item must have flavorId (string) and an integer quantity between 1 and 1000.');
        }
    }
    if (!pickup || typeof pickup.name !== 'string' || pickup.name.trim().length === 0) {
        throw new functions.https.HttpsError('invalid-argument', 'pickup.name is required.');
    }
    if (typeof pickup.phone !== 'string' || pickup.phone.trim().length === 0) {
        throw new functions.https.HttpsError('invalid-argument', 'pickup.phone is required.');
    }
    if (!['card', 'mobile_money'].includes(paymentMethod)) {
        throw new functions.https.HttpsError('invalid-argument', 'paymentMethod must be card | mobile_money.');
    }
    validatePaymentDetails(paymentDetails);

    // Fetch authoritative flavor docs
    const flavorIds = [...new Set(items.map(i => i.flavorId))];
    const flavorSnaps = await db.getAll(...flavorIds.map(id => db.collection('flavors').doc(id)));
    const flavorsById = {};
    for (const snap of flavorSnaps) {
        if (!snap.exists) {
            throw new functions.https.HttpsError('failed-precondition', `Flavor ${snap.id} not found.`);
        }
        flavorsById[snap.id] = snap.data();
    }

    // Read active sale config
    const saleSnap = await db.collection('config').doc('sales').get();
    const sale = saleSnap.exists ? saleSnap.data() : null;
    const discountPct = sale && sale.isActive ? (sale.discountPercentage || 0) : 0;

    // Compute server-side prices and subtotal
    let subtotal = 0;
    const enrichedItems = items.map(item => {
        const flavor = flavorsById[item.flavorId];
        const finalPrice = Math.round(flavor.price * (1 - discountPct / 100));
        subtotal += finalPrice * item.quantity;
        return {
            id: `${item.flavorId}-${item.type || 'cornet'}`,
            flavorId: item.flavorId,
            name: flavor.name,
            price: finalPrice,
            type: item.type || 'cornet',
            quantity: item.quantity,
            image: flavor.image || '',
        };
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const result = await db.runTransaction(async (tx) => {
        // All reads first.
        const userRef = db.collection('users').doc(uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) {
            throw new functions.https.HttpsError('failed-precondition', 'User profile not found.');
        }
        const userData = userSnap.data();
        const currentPoints = userData.points || 0;

        let pointsRedeemed = 0;
        let discount = 0;
        if (redeemPoints === true) {
            if (currentPoints < POINTS_REDEEM_COST) {
                throw new functions.https.HttpsError('failed-precondition', `Solde insuffisant: ${currentPoints} points (50 requis).`);
            }
            pointsRedeemed = POINTS_REDEEM_COST;
            discount = POINTS_REDEEM_DISCOUNT_CENTS;
        }

        const finalPrice = Math.max(0, subtotal - discount);
        // Points are NOT awarded here. Awarding happens when the order is
        // actually paid (settleOrderAsPaid), so a customer can't farm points
        // by creating orders they never pay for. Redemption IS applied here
        // (the discount is baked into finalPrice), and pointsRedeemed is
        // stored on the order so cancelOrderAndRefund can return them.
        const pointsEarned = Math.floor(finalPrice / 100); // planned, credited on payment

        const ordersTodaySnap = await tx.get(
            db.collection('orders').where('timestamp', '>=', today)
        );
        const orderNumber = ordersTodaySnap.size + 1;

        // Then writes.
        if (pointsRedeemed > 0) {
            tx.update(userRef, {
                points: admin.firestore.FieldValue.increment(-pointsRedeemed),
            });
        }

        const orderRef = db.collection('orders').doc();
        tx.set(orderRef, {
            items: enrichedItems,
            totalPrice: finalPrice,
            totalCost: 0,
            discountAmount: discount,
            status: 'PENDING_PAYMENT',
            paymentMethod,
            paymentDetails: paymentDetails || null,
            customerName: pickup.name,
            customerPhone: pickup.phone,
            pickupDetails: pickup,
            deliveryType: 'pickup',
            orderNumber,
            source: 'web',
            userId: uid,
            pointsRedeemed,
            pointsAwarded: 0, // set by settleOrderAsPaid on payment
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });

        return { orderId: orderRef.id, orderNumber, finalPrice, pointsEarned, pointsRedeemed };
    });

    return result;
});

// ---------------------------------------------------------------------------
// Payment settlement core.
//
// The ONLY code that transitions an order PENDING_PAYMENT -> PAID. Called by:
//   - confirmSimulatedPayment (demo provider)
//   - flutterwaveWebhook      (real provider, signature-verified)
//   - markOrderPaid           (staff collecting cash at the counter)
//
// Idempotent: settling an already-PAID order is a no-op success (webhooks
// retry). Refuses to settle CANCELLED orders — if money arrives for a
// cancelled order, it flags the order for manual reconciliation instead of
// resurrecting it. Awards loyalty points (1 pt / $) to the order's user in
// the same transaction, so points and payment can never disagree.
// ---------------------------------------------------------------------------
async function settleOrderAsPaid(orderId, paymentInfo) {
    const db = admin.firestore();
    const orderRef = db.collection('orders').doc(orderId);

    return db.runTransaction(async (tx) => {
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists) {
            throw new functions.https.HttpsError('not-found', 'Commande introuvable.');
        }
        const order = orderSnap.data();

        if (order.status === 'PAID' || order.status === 'PREPARING'
            || order.status === 'READY_FOR_PICKUP' || order.status === 'COMPLETED'
            || order.status === 'FULFILLED') {
            return { alreadyPaid: true, orderId, orderNumber: order.orderNumber };
        }
        if (order.status === 'CANCELLED') {
            // Money arrived for a cancelled order — do not resurrect it.
            tx.update(orderRef, {
                'paymentFlags.paidAfterCancel': true,
                'paymentFlags.info': paymentInfo || null,
            });
            return { alreadyPaid: false, cancelled: true, orderId, orderNumber: order.orderNumber };
        }
        if (order.status !== 'PENDING_PAYMENT') {
            throw new functions.https.HttpsError('failed-precondition', `Statut inattendu: ${order.status}`);
        }

        // Read the user before any writes (transaction rule: reads first).
        const pointsEarned = Math.floor((order.totalPrice || 0) / 100);
        let userRef = null;
        if (order.userId && order.userId !== 'guest' && pointsEarned > 0) {
            userRef = db.collection('users').doc(order.userId);
            const userSnap = await tx.get(userRef);
            if (!userSnap.exists) userRef = null; // guest-ish: skip award
        }

        tx.update(orderRef, {
            status: 'PAID',
            paidAt: admin.firestore.FieldValue.serverTimestamp(),
            pointsAwarded: userRef ? pointsEarned : 0,
            payment: paymentInfo || null,
        });
        if (userRef) {
            tx.update(userRef, {
                points: admin.firestore.FieldValue.increment(pointsEarned),
            });
        }

        return { alreadyPaid: false, orderId, orderNumber: order.orderNumber, pointsAwarded: userRef ? pointsEarned : 0 };
    });
}

// Step 1 of customer payment: the client calls this with an orderId it just
// created. The AMOUNT comes from the order doc, never from the client. The
// response tells the client how to proceed:
//   { mode: 'redirect', link }  — send the browser to the hosted payment page
//   { mode: 'simulated' }       — show the fake USSD prompt, then call
//                                 confirmSimulatedPayment
exports.initiatePayment = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }
    const { orderId } = data || {};
    if (typeof orderId !== 'string' || orderId.length === 0) {
        throw new functions.https.HttpsError('invalid-argument', 'orderId is required.');
    }

    const db = admin.firestore();
    const orderSnap = await db.collection('orders').doc(orderId).get();
    if (!orderSnap.exists) {
        throw new functions.https.HttpsError('not-found', 'Commande introuvable.');
    }
    const order = orderSnap.data();
    if (order.userId !== context.auth.uid) {
        throw new functions.https.HttpsError('permission-denied', 'Cette commande ne vous appartient pas.');
    }
    if (order.status !== 'PENDING_PAYMENT') {
        throw new functions.https.HttpsError('failed-precondition', 'Cette commande n\'attend pas de paiement.');
    }

    if (PAYMENT_PROVIDER === 'flutterwave') {
        const payload = {
            tx_ref: `SCOOPS_${orderId}`, // reference IS the order — webhook maps it back
            amount: (order.totalPrice || 0) / 100,
            currency: 'USD',
            payment_options: 'mobilemoneyfranco, card, ussd',
            redirect_url: `https://ice-cream-shop-7ebac.web.app/payment-success?orderId=${orderId}`,
            customer: {
                email: context.auth.token.email || 'client@scoops.cd',
                phonenumber: order.customerPhone || '',
                name: order.customerName || 'Client SCOOPS',
            },
            customizations: {
                title: 'SCOOPS Ice Cream Kinshasa',
                description: `Commande #${order.orderNumber}`,
            },
        };
        const response = await flw.Payment.standard(payload);
        if (response.status !== 'success') {
            console.error('Flutterwave initiate failed:', response);
            throw new functions.https.HttpsError('aborted', 'Impossible de démarrer le paiement. Réessayez.');
        }
        await orderSnap.ref.update({
            payment: { provider: 'flutterwave', reference: payload.tx_ref, state: 'initiated' },
        });
        return { mode: 'redirect', link: response.data.link };
    }

    // Simulated provider (default)
    await orderSnap.ref.update({
        payment: { provider: 'simulated', reference: `SIM_${orderId}`, state: 'initiated' },
    });
    return { mode: 'simulated' };
});

// Step 2 (simulated provider only): confirm the fake payment. Server-gated on
// PAYMENT_PROVIDER so this endpoint is dead the moment a real provider is
// configured — a client cannot self-mark orders paid in production.
exports.confirmSimulatedPayment = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }
    if (PAYMENT_PROVIDER !== 'simulated') {
        throw new functions.https.HttpsError('failed-precondition', 'Simulated payments are disabled.');
    }
    const { orderId } = data || {};
    if (typeof orderId !== 'string' || orderId.length === 0) {
        throw new functions.https.HttpsError('invalid-argument', 'orderId is required.');
    }

    const db = admin.firestore();
    const orderSnap = await db.collection('orders').doc(orderId).get();
    if (!orderSnap.exists) {
        throw new functions.https.HttpsError('not-found', 'Commande introuvable.');
    }
    if (orderSnap.data().userId !== context.auth.uid) {
        throw new functions.https.HttpsError('permission-denied', 'Cette commande ne vous appartient pas.');
    }

    return settleOrderAsPaid(orderId, {
        provider: 'simulated',
        reference: `SIM_${orderId}`,
        state: 'confirmed',
    });
});

// Step 2 (flutterwave provider): webhook called by Flutterwave when a payment
// completes. Security, in order:
//   1. verif-hash header must equal our configured secret hash
//   2. tx_ref must map to a real order
//   3. we re-verify the transaction server-to-server with Flutterwave
//      (never trust the webhook body alone) and check amount + currency
exports.flutterwaveWebhook = functions.https.onRequest(async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).send('Method not allowed');
        return;
    }
    if (!FLUTTERWAVE_WEBHOOK_HASH || req.headers['verif-hash'] !== FLUTTERWAVE_WEBHOOK_HASH) {
        res.status(401).send('Invalid signature');
        return;
    }

    try {
        const body = req.body || {};
        const txRef = body.data?.tx_ref || body.txRef || '';
        const transactionId = body.data?.id || body.id;
        if (!txRef.startsWith('SCOOPS_') || !transactionId) {
            res.status(400).send('Unrecognized payload');
            return;
        }
        const orderId = txRef.slice('SCOOPS_'.length);

        const db = admin.firestore();
        const orderSnap = await db.collection('orders').doc(orderId).get();
        if (!orderSnap.exists) {
            res.status(404).send('Order not found');
            return;
        }
        const order = orderSnap.data();

        // Server-to-server verification — the webhook body can be forged even
        // with a leaked hash; the verify call cannot.
        const verification = await flw.Transaction.verify({ id: String(transactionId) });
        const v = verification?.data;
        if (verification?.status !== 'success' || v?.status !== 'successful') {
            console.warn(`Webhook for order ${orderId}: verification not successful`, verification?.status, v?.status);
            res.status(200).send('Ignored (not successful)');
            return;
        }
        // Bind the verified transaction to THIS order. Without this an attacker
        // who knows the hash could post {tx_ref: victimOrder, id: someOtherReal
        // successful txn} and settle the victim's order with an unrelated
        // payment. The verified transaction's own tx_ref must match.
        if (String(v.tx_ref) !== txRef) {
            console.error(`Webhook for order ${orderId}: tx_ref mismatch — body ${txRef}, verified ${v.tx_ref}`);
            res.status(400).send('tx_ref mismatch');
            return;
        }
        const expectedAmount = (order.totalPrice || 0) / 100;
        if (v.currency !== 'USD' || Number(v.amount) < expectedAmount) {
            console.error(`Webhook for order ${orderId}: amount mismatch — expected ${expectedAmount} USD, got ${v.amount} ${v.currency}`);
            await orderSnap.ref.update({ 'paymentFlags.amountMismatch': true });
            res.status(200).send('Amount mismatch flagged');
            return;
        }

        await settleOrderAsPaid(orderId, {
            provider: 'flutterwave',
            reference: txRef,
            transactionId: String(transactionId),
            state: 'confirmed',
        });
        res.status(200).send('OK');
    } catch (err) {
        console.error('flutterwaveWebhook error:', err);
        // 500 so Flutterwave retries — settleOrderAsPaid is idempotent.
        res.status(500).send('Internal error');
    }
});

// Staff path: customer chose to pay cash at pickup, or online payment failed
// and they paid at the counter. Same settlement core, gated on staff role.
exports.markOrderPaid = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }
    const db = admin.firestore();
    const staffSnap = await db.collection('users').doc(context.auth.uid).get();
    const role = staffSnap.exists ? staffSnap.data().role : null;
    if (!['employee', 'manager', 'admin'].includes(role)) {
        throw new functions.https.HttpsError('permission-denied', 'Réservé au personnel.');
    }
    const { orderId } = data || {};
    if (typeof orderId !== 'string' || orderId.length === 0) {
        throw new functions.https.HttpsError('invalid-argument', 'orderId is required.');
    }

    return settleOrderAsPaid(orderId, {
        provider: 'counter',
        reference: `CASH_${orderId}`,
        state: 'confirmed',
        collectedBy: context.auth.uid,
    });
});

// Cancel with refund. Handles the money-adjacent side effects the client-side
// cancel path can't: returning redeemed points and reversing awarded points.
// Owner can cancel while PENDING_PAYMENT or PAID; staff can cancel any order
// that isn't COMPLETED or already CANCELLED.
exports.cancelOrderAndRefund = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }
    const { orderId, reason } = data || {};
    if (typeof orderId !== 'string' || orderId.length === 0) {
        throw new functions.https.HttpsError('invalid-argument', 'orderId is required.');
    }
    if (reason != null && (typeof reason !== 'string' || reason.length > 500)) {
        throw new functions.https.HttpsError('invalid-argument', 'reason must be a short string.');
    }

    const db = admin.firestore();
    const callerSnap = await db.collection('users').doc(context.auth.uid).get();
    const callerRole = callerSnap.exists ? callerSnap.data().role : null;
    const isStaff = ['employee', 'manager', 'admin'].includes(callerRole);

    return db.runTransaction(async (tx) => {
        const orderRef = db.collection('orders').doc(orderId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists) {
            throw new functions.https.HttpsError('not-found', 'Commande introuvable.');
        }
        const order = orderSnap.data();

        const isOwner = order.userId === context.auth.uid;
        if (!isOwner && !isStaff) {
            throw new functions.https.HttpsError('permission-denied', 'Cette commande ne vous appartient pas.');
        }
        if (order.status === 'CANCELLED') {
            return { alreadyCancelled: true };
        }
        if (order.status === 'COMPLETED') {
            throw new functions.https.HttpsError('failed-precondition', 'Commande déjà récupérée — annulation impossible.');
        }
        // Owners (non-staff) can only cancel before the kitchen starts.
        if (!isStaff && !['PENDING_PAYMENT', 'PAID'].includes(order.status)) {
            throw new functions.https.HttpsError('failed-precondition', 'La préparation a commencé — annulation impossible. Adressez-vous au comptoir.');
        }

        // Points math: give back what was redeemed, take back what was awarded.
        const refund = (order.pointsRedeemed || 0) - (order.pointsAwarded || 0);
        let userRef = null;
        if (order.userId && order.userId !== 'guest' && refund !== 0) {
            userRef = db.collection('users').doc(order.userId);
            const userSnap = await tx.get(userRef);
            if (!userSnap.exists) userRef = null;
        }

        tx.update(orderRef, {
            status: 'CANCELLED',
            cancelledAt: admin.firestore.FieldValue.serverTimestamp(),
            cancelReason: reason || (isOwner ? 'Annulée par le client' : 'Annulée par le personnel'),
        });
        if (userRef) {
            tx.update(userRef, { points: admin.firestore.FieldValue.increment(refund) });
        }

        return { cancelled: true, pointsRefunded: refund };
    });
});

// One-time bootstrap: promotes the caller to admin ONLY if no admins exist yet
exports.bootstrapAdmin = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }

    const db = admin.firestore();

    // Check if any admin already exists
    const admins = await db.collection('users').where('role', '==', 'admin').limit(1).get();
    if (!admins.empty) {
        throw new functions.https.HttpsError('already-exists', 'An admin already exists. Use the Admin panel to manage roles.');
    }

    // Promote the calling user
    const userRef = db.collection('users').doc(context.auth.uid);
    const userDoc = await userRef.get();
    if (!userDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Sign up first, then call this function.');
    }

    await userRef.update({ role: 'admin' });
    return { message: 'You are now the admin.' };
});

// NOTE: the old `createPayment` callable was removed. It trusted a
// client-supplied amount and its tx_ref wasn't linked to any order, so a
// successful payment could never be reconciled. Use initiatePayment instead.

// ========== AI FEATURES ==========

exports.generateSalesInsights = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }

    const db = admin.firestore();

    // Staff-only: this returns revenue figures and burns paid AI quota.
    const requesterSnap = await db.collection('users').doc(context.auth.uid).get();
    const requesterRole = requesterSnap.exists ? requesterSnap.data().role : null;
    if (!['employee', 'manager', 'admin'].includes(requesterRole)) {
        throw new functions.https.HttpsError('permission-denied', 'Réservé au personnel.');
    }

    // Check cache first
    const cacheRef = db.collection('ai_insights').doc('latest');
    const cacheDoc = await cacheRef.get();

    if (cacheDoc.exists) {
        const cached = cacheDoc.data();
        const cacheAge = Date.now() - (cached.generatedAt?.toMillis() || 0);
        const forceRefresh = data?.forceRefresh === true;

        if (cacheAge < 24 * 60 * 60 * 1000 && !forceRefresh) {
            return { insights: cached.insights, fromCache: true };
        }
    }

    // Query last 30 days of orders
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const ordersSnap = await db.collection('orders')
        .where('timestamp', '>=', thirtyDaysAgo)
        .orderBy('timestamp', 'desc')
        .get();

    const orders = ordersSnap.docs.map(doc => doc.data());

    // Aggregate
    const flavorSales = {};
    const dailyRevenue = {};
    const hourlyOrders = new Array(24).fill(0);
    let totalRevenue = 0;

    const REVENUE_STATUSES = ['PAID', 'PREPARING', 'READY_FOR_PICKUP', 'FULFILLED', 'COMPLETED'];
    orders.forEach(order => {
        // Skip unpaid (PENDING_PAYMENT) and CANCELLED orders — they are not revenue.
        if (!REVENUE_STATUSES.includes(order.status)) return;
        totalRevenue += (order.totalPrice || 0);
        (order.items || []).forEach(item => {
            const key = item.name || item.flavorId;
            if (!flavorSales[key]) flavorSales[key] = { qty: 0, revenue: 0 };
            flavorSales[key].qty += item.quantity || 1;
            flavorSales[key].revenue += (item.price || 0) * (item.quantity || 1);
        });
        if (order.timestamp?.seconds) {
            const date = new Date(order.timestamp.seconds * 1000);
            const dayKey = date.toISOString().split('T')[0];
            dailyRevenue[dayKey] = (dailyRevenue[dayKey] || 0) + (order.totalPrice || 0);
            hourlyOrders[date.getHours()]++;
        }
    });

    const prompt = `You are a business analyst for a small ice cream shop in DRC (Congo).
Analyze the following 30-day sales data and provide actionable insights.

DATA:
- Total Orders: ${orders.length}
- Total Revenue: $${(totalRevenue / 100).toFixed(2)}
- Average Order Value: $${orders.length > 0 ? (totalRevenue / orders.length / 100).toFixed(2) : '0'}
- Flavor Sales: ${JSON.stringify(Object.entries(flavorSales).map(([name, d]) => ({ name, qty: d.qty, revenue: '$' + (d.revenue / 100).toFixed(2) })))}
- Daily Revenue: ${JSON.stringify(Object.entries(dailyRevenue).slice(0, 30).map(([day, cents]) => ({ day, revenue: '$' + (cents / 100).toFixed(2) })))}
- Hourly Orders: ${JSON.stringify(hourlyOrders.map((count, hour) => ({ hour: hour + ':00', orders: count })).filter(h => h.orders > 0))}

Respond with ONLY valid JSON (no markdown, no code blocks):
{
  "topSellers": [{ "name": "...", "qty": 0, "revenue": "$0.00" }],
  "slowMovers": [{ "name": "...", "qty": 0 }],
  "peakHours": [{ "hour": "HH:00", "orders": 0 }],
  "revenueTrend": "increasing|stable|decreasing",
  "revenueTrendDetail": "Brief explanation...",
  "recommendations": ["Recommendation 1", "Recommendation 2", "Recommendation 3"],
  "summary": "2-3 sentence executive summary."
}`;

    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    let insights;
    try {
        insights = JSON.parse(responseText);
    } catch {
        const jsonMatch = responseText.match(/```json?\s*([\s\S]*?)```/);
        if (jsonMatch) {
            insights = JSON.parse(jsonMatch[1]);
        } else {
            throw new functions.https.HttpsError('internal', 'Failed to parse AI response');
        }
    }

    await cacheRef.set({
        insights,
        generatedAt: admin.firestore.FieldValue.serverTimestamp(),
        orderCount: orders.length,
        totalRevenue
    });

    return { insights, fromCache: false };
});

exports.getRecommendations = functions.https.onCall(async (data, context) => {
    // Require auth and derive the user from the token — previously this was
    // open and accepted a client-supplied userId (order-history IDOR + anyone
    // could burn AI quota unauthenticated).
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }
    const db = admin.firestore();
    const { cartItems } = data || {};
    const userId = context.auth.uid;

    // Get all active flavors
    const flavorsSnap = await db.collection('flavors').get();
    const allFlavors = flavorsSnap.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
        description: doc.data().description,
        price: doc.data().price,
        image: doc.data().image || '',
        popular: doc.data().popular
    }));

    // Get user order history
    let orderHistory = [];
    if (userId) {
        try {
            const historySnap = await db.collection('orders')
                .where('userId', '==', userId)
                .orderBy('timestamp', 'desc')
                .limit(10)
                .get();
            orderHistory = historySnap.docs.flatMap(doc =>
                (doc.data().items || []).map(item => item.name)
            );
        } catch { /* ignore if index missing */ }
    }

    // Check cache
    const cartKey = (cartItems || []).map(i => i.name).sort().join('|');
    if (cartKey) {
        const cacheId = Buffer.from(cartKey).toString('base64').substring(0, 128);
        const cached = await db.collection('ai_recommendations').doc(cacheId).get();
        if (cached.exists) {
            const cacheAge = Date.now() - (cached.data().generatedAt?.toMillis() || 0);
            if (cacheAge < 7 * 24 * 60 * 60 * 1000) {
                return { recommendations: cached.data().recommendations, fromCache: true };
            }
        }
    }

    const cartNames = (cartItems || []).map(i => `${i.name}`).join(', ');
    const availableFlavors = allFlavors
        .filter(f => !(cartItems || []).some(ci => ci.flavorId === f.id))
        .map(f => `${f.name} ($${(f.price / 100).toFixed(2)}) - ${f.description || ''}`);

    const prompt = `You are a friendly ice cream shop assistant. A customer has these items in their cart: ${cartNames || 'nothing yet'}.
${orderHistory.length > 0 ? `Their past orders include: ${[...new Set(orderHistory)].join(', ')}.` : ''}

Available flavors NOT in their cart:
${availableFlavors.join('\n')}

Suggest exactly 2-3 complementary flavors. Consider flavor pairings and variety.

Respond with ONLY valid JSON (no markdown):
{
  "recommendations": [
    { "name": "Flavor Name", "reason": "Brief 1-sentence reason" }
  ]
}`;

    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    let parsed;
    try {
        parsed = JSON.parse(responseText);
    } catch {
        const jsonMatch = responseText.match(/```json?\s*([\s\S]*?)```/);
        if (jsonMatch) parsed = JSON.parse(jsonMatch[1]);
        else return { recommendations: [] };
    }

    // Enrich with real flavor data
    const enriched = (parsed.recommendations || []).map(rec => {
        const flavor = allFlavors.find(f =>
            f.name.toLowerCase() === rec.name?.toLowerCase()
        );
        if (!flavor) return null;
        return {
            flavorId: flavor.id,
            name: flavor.name,
            price: flavor.price,
            image: flavor.image,
            reason: rec.reason
        };
    }).filter(Boolean).slice(0, 3);

    // Cache
    if (cartKey) {
        const cacheId = Buffer.from(cartKey).toString('base64').substring(0, 128);
        await db.collection('ai_recommendations').doc(cacheId).set({
            recommendations: enriched,
            generatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
    }

    return { recommendations: enriched, fromCache: false };
});
