const functions = require("firebase-functions");
const admin = require("firebase-admin");
const Flutterwave = require("flutterwave-node-v3");
const cors = require("cors")({ origin: true });

admin.initializeApp();

// Initialize Flutterwave with keys from Firebase Setup
// User must run: firebase functions:config:set flutterwave.public_key="PK..." flutterwave.secret_key="SK..."
// Or hardcode for testing (NOT RECOMMENDED FOR PROD)
const flw = new Flutterwave(
    process.env.FLUTTERWAVE_PUBLIC_KEY || "FLWPUBK_TEST-SANDBOX",
    process.env.FLUTTERWAVE_SECRET_KEY || "FLWSECK_TEST-SANDBOX"
);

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
