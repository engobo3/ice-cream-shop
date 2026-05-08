import { collection, getDocs, addDoc, doc, updateDoc, deleteDoc, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import type { Flavor } from '../models/Schemas';
import { FlavorSchema } from '../models/Schemas';

const COLLECTION = 'flavors';

export const FlavorService = {
    async getAll(): Promise<Flavor[]> {
        const snapshot = await getDocs(collection(db, COLLECTION));
        return snapshot.docs.map(doc => {
            const data = doc.data();
            return { id: doc.id, ...data } as Flavor;
        });
    },

    async getActive(): Promise<Flavor[]> {
        const q = query(collection(db, COLLECTION), where('active', '==', true));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Flavor);
    },

    async add(flavor: Omit<Flavor, 'id'>): Promise<string> {
        const validData = FlavorSchema.omit({ id: true }).parse(flavor);
        const docRef = await addDoc(collection(db, COLLECTION), validData);
        return docRef.id;
    },

    async update(id: string, updates: Partial<Flavor>): Promise<void> {
        const ref = doc(db, COLLECTION, id);
        await updateDoc(ref, updates);
    },

    async deleteAll(): Promise<void> {
        const snapshot = await getDocs(collection(db, COLLECTION));
        for (const d of snapshot.docs) {
            await deleteDoc(doc(db, COLLECTION, d.id));
        }
    },

    async reseed(flavors: Omit<Flavor, 'id'>[]): Promise<void> {
        await this.deleteAll();
        for (const flavor of flavors) {
            await addDoc(collection(db, COLLECTION), flavor);
        }
    }
};
