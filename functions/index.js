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
