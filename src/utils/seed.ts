import { collection, addDoc, getDocs } from "firebase/firestore";
import { db } from "../firebase";

const INITIAL_FLAVORS = [
    { name: "Vanille Classique", description: "Gousses de vanille de Madagascar infusées dans notre crème signature.", price: "$5.00", image: "https://images.unsplash.com/photo-1570197788417-0e82375c9371?auto=format&fit=crop&w=600&q=80", popular: true, stock: 50 },
    { name: "Chocolat Noir", description: "Chocolat noir 70% avec des rubans de fudge maison.", price: "$5.50", image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80", popular: true, stock: 50 }
];

export const seedDatabase = async () => {
    try {
        const flavorsRef = collection(db, "flavors");

        // Check if data already exists to prevent duplicates
        const snapshot = await getDocs(flavorsRef);
        if (!snapshot.empty) {
            console.log("Database already seeded!");
            return;
        }

        console.log("Seeding database...");
        for (const flavor of INITIAL_FLAVORS) {
            await addDoc(flavorsRef, flavor);
        }
        console.log("Database successfully seeded!");
    } catch (error) {
        console.error("Error seeding database:", error);
    }
};
