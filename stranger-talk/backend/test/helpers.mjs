import { randomUUID } from 'node:crypto';
import { after } from 'node:test';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, terminate, doc, getDoc, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions';

const open = [];
after(async () => {
  for (const p of open) { await terminate(p.db); await deleteApp(p.app); }
});

/** A signed-in app instance, like one phone. */
export async function phone({ sub = randomUUID(), ...profile } = {}) {
  const app = initializeApp({ projectId: 'demo-stranger-talk', apiKey: 'demo' }, randomUUID());
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const functions = getFunctions(app);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  const token = JSON.stringify({ sub, email: `${sub}@example.com`, email_verified: true });
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  const p = {
    app, db, sub, uid: user.uid,
    call: async (name, data = {}) => (await httpsCallable(functions, name)(data)).data,
    read: async (path) => (await getDoc(doc(db, path))).data(),
    say: (sid, from, text) => addDoc(collection(db, `sessions/${sid}/messages`), { from, text, at: serverTimestamp() }),
  };
  open.push(p);
  if (profile.age !== null) {
    await p.call('saveProfile', { name: 'Quiet Otter', emoji: '🦊', age: 25, country: 'IN', acceptedRules: true, ...profile });
  }
  return p;
}

/** Pairs two phones. A country of its own keeps parallel tests apart. */
export async function pair(country, mode = 'chat', a, b) {
  a ??= await phone({ country });
  b ??= await phone({ country });
  await a.call('findMatch', { mode, want: country });
  const { sessionId } = await b.call('findMatch', { mode, want: country });
  return { a, b, sid: sessionId };
}

export const denied = { code: 'permission-denied' };
export const fnError = (code, detail) => (e) =>
  e.code === `functions/${code}` && (detail === undefined || e.details?.code === detail);
