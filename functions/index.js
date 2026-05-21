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
        if (!item || typeof item.flavorId !== 'string' || typeof item.quantity !== 'number' || item.quantity <= 0) {
            throw new functions.https.HttpsError('invalid-argument', 'Each item must have flavorId (string) and positive quantity.');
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
        if (!item || typeof item.flavorId !== 'string' || typeof item.quantity !== 'number' || item.quantity <= 0) {
            throw new functions.https.HttpsError('invalid-argument', 'Each item must have flavorId (string) and positive quantity.');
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
        const pointsEarned = Math.floor(finalPrice / 100);

        const ordersTodaySnap = await tx.get(
            db.collection('orders').where('timestamp', '>=', today)
        );
        const orderNumber = ordersTodaySnap.size + 1;

        // Then writes.
        tx.update(userRef, {
            points: admin.firestore.FieldValue.increment(pointsEarned - pointsRedeemed),
        });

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
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });

        return { orderId: orderRef.id, orderNumber, finalPrice, pointsEarned, pointsRedeemed };
    });

    return result;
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

exports.createPayment = functions.https.onCall(async (data, context) => {
    // 1. Validation
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'User must be logged in.');
    }

    const { amount, currency, email, name, phone, payment_options } = data;

    try {
        // 2. Create Payment Payload
        const payload = {
            tx_ref: "SCOOPS_" + Date.now(), // Unique Transaction Ref
            amount: amount,
            currency: currency || "USD",
            payment_options: payment_options || "card, mobilemoney, ussd",
            redirect_url: "https://ice-cream-shop-7ebac.web.app/payment-success", // Replace with your domain
            customer: {
                email: email,
                phonenumber: phone,
                name: name,
            },
            customizations: {
                title: "SCOOPS Ice Cream DRC",
                description: "Payment for Ice Cream",
                logo: "https://cdn-icons-png.flaticon.com/512/938/938063.png", // Example Icon
            },
        };

        // 3. Call Flutterwave
        const response = await flw.Payment.standard(payload);

        if (response.status === "success") {
            return { link: response.data.link };
        } else {
            throw new functions.https.HttpsError('aborted', 'Failed to generate payment link.');
        }

    } catch (error) {
        console.error(error);
        throw new functions.https.HttpsError('internal', error.message);
    }
});

// ========== AI FEATURES ==========

exports.generateSalesInsights = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be logged in.');
    }

    const db = admin.firestore();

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

    orders.forEach(order => {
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

exports.getRecommendations = functions.https.onCall(async (data) => {
    const db = admin.firestore();
    const { cartItems, userId } = data || {};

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
