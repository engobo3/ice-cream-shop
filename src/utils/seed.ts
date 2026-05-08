import { collection, addDoc, getDocs } from "firebase/firestore";
import { db } from "../firebase";

const INITIAL_FLAVORS = [
    { name: "Chocolat", description: "Chocolat riche et onctueux, un classique intemporel.", price: 300, cost: 120, image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80", popular: true, stock: 50, active: true },
    { name: "Vanille", description: "Vanille douce et crémeuse, la base parfaite.", price: 300, cost: 120, image: "https://images.unsplash.com/photo-1570197788417-0e82375c9371?auto=format&fit=crop&w=600&q=80", popular: true, stock: 50, active: true },
    { name: "Fraise", description: "Fraises fraîches et sucrées, un goût de soleil.", price: 300, cost: 130, image: "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?auto=format&fit=crop&w=600&q=80", popular: true, stock: 50, active: false },
    { name: "Citron", description: "Citron acidulé et rafraîchissant, parfait sous la chaleur de Kin.", price: 300, cost: 110, image: "https://images.unsplash.com/photo-1560008581-09826d1de69e?auto=format&fit=crop&w=600&q=80", popular: false, stock: 50, active: false },
    { name: "Banane", description: "Banane mûre et onctueuse, saveur tropicale du Congo.", price: 300, cost: 100, image: "https://images.unsplash.com/photo-1551024601-563d6b81d219?auto=format&fit=crop&w=600&q=80", popular: true, stock: 50, active: false }
];

export const INITIAL_FLAVORS_DATA = INITIAL_FLAVORS;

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
