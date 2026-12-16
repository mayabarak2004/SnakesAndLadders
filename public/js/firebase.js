// All Firebase access: anonymous auth, nickname, game history (private) and leaderboards (per level).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, addDoc, collection, query, orderBy, limit, where,
  getDocs, getCountFromServer, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Resolves with the signed-in user from a previous visit (same browser), or null.
export const authReady = new Promise((resolve) => {
  const stop = onAuthStateChanged(auth, (user) => { stop(); resolve(user); });
});

export async function getSavedNickname() {
  const user = await authReady;
  if (!user) return null;
  const snap = await getDoc(doc(db, 'users', user.uid));
  return snap.exists() ? snap.data().nickname : null;
}

export async function login(nickname) {
  await authReady;
  const user = auth.currentUser || (await signInAnonymously(auth)).user;
  await setDoc(doc(db, 'users', user.uid), { nickname, updatedAt: serverTimestamp() }, { merge: true });
  return user.uid;
}

// Saves one finished game: private history + the level's leaderboard. Returns the leaderboard doc id.
export async function saveGame({ nickname, level, boardSize, won, score, turns }) {
  const uid = auth.currentUser.uid;
  const [, entry] = await Promise.all([
    addDoc(collection(db, 'users', uid, 'games'), {
      difficulty: level, boardSize, won, score, turns, playedAt: serverTimestamp(),
    }),
    addDoc(collection(db, 'leaderboards', level, 'scores'), {
      uid, nickname, score, boardSize, won, createdAt: serverTimestamp(),
    }),
  ]);
  return entry.id;
}

export async function getTopScores(level) {
  const q = query(collection(db, 'leaderboards', level, 'scores'), orderBy('score', 'desc'), limit(10));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getRank(level, score) {
  const q = query(collection(db, 'leaderboards', level, 'scores'), where('score', '>', score));
  const snap = await getCountFromServer(q);
  return snap.data().count + 1;
}

export async function getHistory() {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const q = query(collection(db, 'users', uid, 'games'), orderBy('playedAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
