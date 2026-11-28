import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, setLogLevel } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from './firebase-applet-config.json';

// Set log level to error to suppress "Disconnecting idle stream" warnings
setLogLevel('error');

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);

export const googleProvider = new GoogleAuthProvider();

// Connection helper — avoids unauthenticated server reads against restricted paths
export async function testConnection() {
  if (typeof window === 'undefined') return;
  try {
    if (!auth.currentUser) return;
    await getDocFromServer(doc(db, 'users', auth.currentUser.uid));
  } catch (error: any) {
    const message = error?.message || String(error);
    if (message.includes('unavailable') || message.includes('offline')) {
      console.log("Firestore initial connection status: offline or connecting.");
    }
  }
}

export { signInWithPopup, signOut, onAuthStateChanged, GoogleAuthProvider };
export type { User };
