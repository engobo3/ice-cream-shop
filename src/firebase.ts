// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// import { getAnalytics } from "firebase/analytics";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";
import { getAI, GoogleAIBackend } from "firebase/ai";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAOAF-7cZg55QTafY8ouAvQ3_LbP-SPoRM",
  authDomain: "ice-cream-shop-7ebac.firebaseapp.com",
  projectId: "ice-cream-shop-7ebac",
  storageBucket: "ice-cream-shop-7ebac.firebasestorage.app",
  messagingSenderId: "1053638969536",
  appId: "1:1053638969536:web:22f489825b3e32c20fc525",
  measurementId: "G-BSMYBG4ER0"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
// const analytics = getAnalytics(app);
const db = getFirestore(app);
const auth = getAuth(app);
const functions = getFunctions(app);
const storage = getStorage(app);
const ai = getAI(app, { backend: new GoogleAIBackend() });

export { db, app, auth, functions, storage, ai };
