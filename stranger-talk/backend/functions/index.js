const { createHash } = require('node:crypto');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { setGlobalOptions } = require('firebase-functions/v2');
const { defineSecret } = require('firebase-functions/params');

initializeApp();
const db = getFirestore();
setGlobalOptions({ region: 'us-central1', maxInstances: 20 });

const TURN_KEY_ID = defineSecret('TURN_KEY_ID');
const TURN_KEY_TOKEN = defineSecret('TURN_KEY_TOKEN');

const ANY = 'ANY';
const MIN_AGE = 18;
const WAITING_TTL_MS = 30_000; // the app calls findMatch every 8 s while searching
const CANDIDATES = 20;
const CLAIM_ATTEMPTS = 4;
const GRPC_ABORTED = 10;
const REPORT_WINDOW_MS = 7 * 24 * 3600_000;
const REPORTERS_TO_SUSPEND = 5;
const SUSPENSION_MS = 7 * 24 * 3600_000;
const SESSION_RETENTION_MS = 24 * 3600_000;
const REPORT_REASONS = ['underage', 'sexual', 'harassment', 'hate', 'scam', 'other'];

const emulated = process.env.FUNCTIONS_EMULATOR === 'true';

// ---------- helpers ----------

/**
 * Identifies the Google account rather than the Firebase uid, so bans and
 * blocks survive someone deleting their account and signing up again.
 */
function requirePerson(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const google = request.auth.token.firebase?.identities?.['google.com']?.[0];
  if (!google) throw new HttpsError('permission-denied', 'Google sign-in is required.');
  return { uid: request.auth.uid, key: createHash('sha256').update(`google:${google}`).digest('hex') };
}

function requireString(value, name, pattern) {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new HttpsError('invalid-argument', `Invalid ${name}.`);
  }
  return value;
}

const requireSessionId = (v) => requireString(v, 'sessionId', /^[A-Za-z0-9]{10,40}$/);

function assertAllowed(moderation) {
  const m = moderation.data();
  if (!m) return;
  if (m.underage) throw new HttpsError('permission-denied', 'Stranger Talk is only for adults.', { code: 'UNDERAGE' });
  if (m.suspendedUntil && m.suspendedUntil.toMillis() > Date.now()) {
    throw new HttpsError('permission-denied', 'Your account is suspended after several reports.', {
      code: 'SUSPENDED', until: m.suspendedUntil.toMillis(),
    });
  }
}

const refs = {
  user: (uid) => db.doc(`users/${uid}`),
  state: (uid) => db.doc(`state/${uid}`),
  queue: (uid) => db.doc(`queue/${uid}`),
  moderation: (key) => db.doc(`moderation/${key}`),
  block: (k1, k2) => db.doc(`blocks/${[k1, k2].sort().join('_')}`),
  session: (sid) => db.doc(`sessions/${sid}`),
  members: (sid) => db.doc(`sessions/${sid}/private/members`),
  role: (sid, uid) => db.doc(`sessions/${sid}/roles/${uid}`),
};

/** Ends a session inside a transaction whose reads are already done. */
function endSession(tx, sid, members, role) {
  tx.update(refs.session(sid), { status: 'ended', endedBy: role, endedAt: FieldValue.serverTimestamp() });
  for (const r of ['a', 'b']) tx.delete(refs.state(members[r].uid));
}

/** Leaves the queue and ends whatever live session the user is in. */
function leaveEverything(uid) {
  return db.runTransaction(async (tx) => {
    const state = (await tx.get(refs.state(uid))).data();
    let session, members;
    if (state?.sessionId) {
      [session, members] = await tx.getAll(refs.session(state.sessionId), refs.members(state.sessionId));
    }
    tx.delete(refs.queue(uid));
    if (session?.data()?.status === 'active') {
      const m = members.data();
      endSession(tx, state.sessionId, m, m.a.uid === uid ? 'a' : 'b');
    } else {
      tx.delete(refs.state(uid));
    }
  });
}

async function requireMember(sid, uid) {
  const [session, members] = await db.getAll(refs.session(sid), refs.members(sid));
  const m = members.data();
  const role = m?.a.uid === uid ? 'a' : m?.b.uid === uid ? 'b' : null;
  if (!session.exists || !role) throw new HttpsError('not-found', 'That conversation no longer exists.');
  return { session: session.data(), members: m, role, other: role === 'a' ? 'b' : 'a' };
}

// ---------- profile ----------

exports.saveProfile = onCall(async (request) => {
  const { uid, key } = requirePerson(request);
  const { name, emoji, age, country, acceptedRules } = request.data ?? {};

  assertAllowed(await refs.moderation(key).get());
  if (!Number.isInteger(age) || age < 1 || age > 99) throw new HttpsError('invalid-argument', 'Invalid age.');
  if (age < MIN_AGE) {
    // Remembered, so that trying again with a higher number doesn't work.
    await refs.moderation(key).set({ underage: true, at: FieldValue.serverTimestamp() }, { merge: true });
    await refs.user(uid).delete();
    await leaveEverything(uid);
    throw new HttpsError('permission-denied', 'Stranger Talk is only for adults.', { code: 'UNDERAGE' });
  }
  if (acceptedRules !== true) throw new HttpsError('failed-precondition', 'Accept the community rules first.');

  await refs.user(uid).set({
    // The app offers generated two-word names, which keeps contact details out.
    name: requireString(name, 'name', /^[A-Z][a-z]{1,11} [A-Z][a-z]{1,11}$/),
    emoji: requireString(emoji, 'emoji', /^(?=.{1,16}$)\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200d\ufe0f]*$/u),
    age,
    country: requireString(country, 'country', /^[A-Z]{2}$/),
    rulesAcceptedAt: FieldValue.serverTimestamp(),
  });
  return { ok: true };
});

// ---------- matching ----------

/**
 * Joins the queue, then tries to pair the caller with someone already in it.
 * The app repeats the call while it waits, which both retries and keeps the
 * queue entry fresh. Returns { sessionId } or { sessionId: null }.
 *
 * Everyone queues before looking, so of two people arriving together at least
 * one sees the other. Looking takes no locks; only claiming a person does, and
 * then just on the two people involved, so a busy queue doesn't slow down.
 */
exports.findMatch = onCall(async (request) => {
  const me = requirePerson(request);
  const mode = requireString(request.data?.mode, 'mode', /^(voice|chat)$/);
  const want = requireString(request.data?.want, 'want', /^(ANY|[A-Z]{2})$/);

  const joined = await joinQueue(me, mode, want);
  if (joined.sessionId) return joined;

  let query = db.collection('queue').where('mode', '==', mode).where('want', 'in', [ANY, joined.country]);
  if (want !== ANY) query = query.where('country', '==', want);
  const waiting = await query
    .where('lastSeen', '>', Timestamp.fromMillis(Date.now() - WAITING_TTL_MS))
    .orderBy('lastSeen').limit(CANDIDATES).get();
  const others = waiting.docs.filter((d) => d.id !== me.uid && d.data().key !== me.key);
  if (!others.length) return { sessionId: null };

  const blocks = await db.getAll(...others.map((d) => refs.block(me.key, d.data().key)));
  const candidates = shuffle(others.filter((_, i) => !blocks[i].exists)).slice(0, CLAIM_ATTEMPTS);
  for (const candidate of candidates) {
    const result = await claim(me, mode, want, candidate);
    if (result.done) return { sessionId: result.sessionId };
  }
  return { sessionId: null };
});

/** Queues the caller, or returns the live session they are already in. */
function joinQueue({ uid, key }, mode, want) {
  return db.runTransaction(async (tx) => {
    const [user, moderation, state] = await tx.getAll(refs.user(uid), refs.moderation(key), refs.state(uid));
    assertAllowed(moderation);
    if (!user.exists) throw new HttpsError('failed-precondition', 'Create a profile first.');
    if (state.data()?.sessionId) {
      const current = await tx.get(refs.session(state.data().sessionId));
      if (current.data()?.status === 'active') return { sessionId: current.id };
    }
    const { country } = user.data();
    tx.set(refs.queue(uid), { key, mode, want, country, lastSeen: FieldValue.serverTimestamp() });
    tx.set(refs.state(uid), { status: 'waiting' });
    return { sessionId: null, country };
  });
}

/** Starts a session with one candidate, provided both are still waiting for it. */
async function claim(me, mode, want, candidate) {
  const them = { uid: candidate.id, key: candidate.data().key };
  try {
    return await db.runTransaction(async (tx) => {
      const [mine, theirs, myUser, theirUser, state] = await tx.getAll(
        refs.queue(me.uid), refs.queue(them.uid), refs.user(me.uid), refs.user(them.uid), refs.state(me.uid));
      // Someone claimed us in the meantime, or we left.
      if (!mine.exists) return { done: true, sessionId: state.data()?.sessionId ?? null };
      const same = ['mode', 'want', 'country'].every((f) => theirs.data()?.[f] === candidate.data()[f]);
      if (!same || !theirUser.exists) return { done: false };

      const card = (user) => {
        const { name, emoji, age, country } = user.data();
        return { name, emoji, age, country };
      };
      const session = db.collection('sessions').doc();
      tx.set(session, {
        mode,
        status: 'active',
        a: card(theirUser),
        b: card(myUser),
        voice: mode === 'voice' ? { state: 'on', call: 1 } : { state: 'off', call: 0 },
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.set(refs.members(session.id), { a: them, b: me });
      for (const [person, role] of [[them, 'a'], [me, 'b']]) {
        tx.set(refs.role(session.id, person.uid), { role });
        tx.set(refs.state(person.uid), { status: 'matched', sessionId: session.id });
        tx.delete(refs.queue(person.uid));
      }
      return { done: true, sessionId: session.id };
    }, { maxAttempts: 2 });
  } catch (e) {
    // Lost a race for this person. Whoever won has them; the caller stays queued.
    if (e.code === GRPC_ABORTED) return { done: false };
    throw e;
  }
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Stops searching and ends the current session, whichever applies. */
exports.leave = onCall(async (request) => {
  await leaveEverything(requirePerson(request).uid);
  return { ok: true };
});

// ---------- voice ----------

/**
 * Voice inside a session. A voice session starts with it on; in a chat session
 * one side asks and the other has to accept before any audio flows.
 */
exports.voice = onCall(async (request) => {
  const { uid } = requirePerson(request);
  const sid = requireSessionId(request.data?.sessionId);
  const action = requireString(request.data?.action, 'action', /^(request|accept|stop)$/);
  await requireMember(sid, uid);

  await db.runTransaction(async (tx) => {
    const [session, roleDoc] = await tx.getAll(refs.session(sid), refs.role(sid, uid));
    const s = session.data();
    const { role } = roleDoc.data();
    if (s.status !== 'active') throw new HttpsError('failed-precondition', 'This conversation has ended.');
    const { state, by, call } = s.voice;

    let next = null;
    if (action === 'stop') {
      if (state !== 'off') next = { state: 'off', call };
    } else if (state === 'off' && action === 'request') {
      next = { state: 'requested', by: role, call };
    } else if (state === 'requested' && by !== role) {
      next = { state: 'on', call: call + 1 }; // both asking at once counts as a yes
    }
    if (next) tx.update(session.ref, { voice: next });
  });
  return { ok: true };
});

/**
 * Relay servers for a call. The app is told to use relays only, because a
 * direct connection would show each stranger the other's IP address.
 */
exports.iceServers = onCall({ secrets: [TURN_KEY_ID, TURN_KEY_TOKEN] }, async (request) => {
  const { uid } = requirePerson(request);
  const { session } = await requireMember(requireSessionId(request.data?.sessionId), uid);
  if (session.status !== 'active') throw new HttpsError('failed-precondition', 'This conversation has ended.');

  if (emulated) return { relayOnly: false, servers: [] }; // local network only

  const response = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${TURN_KEY_ID.value()}/credentials/generate-ice-servers`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${TURN_KEY_TOKEN.value()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 6 * 3600 }),
    },
  );
  if (!response.ok) {
    console.error('TURN credentials failed', response.status, await response.text());
    throw new HttpsError('unavailable', 'Calls are not available right now.');
  }
  const servers = [(await response.json()).iceServers].flat()
    .filter((s) => s.credential)
    .map((s) => ({ urls: [s.urls].flat(), username: s.username, credential: s.credential }));
  return { relayOnly: true, servers };
});

// ---------- safety ----------

/** Never pair these two again. Works during a session and after it. */
exports.block = onCall(async (request) => {
  const { uid } = requirePerson(request);
  const sid = requireSessionId(request.data?.sessionId);
  const { members, session } = await requireMember(sid, uid);
  await refs.block(members.a.key, members.b.key).set({ at: FieldValue.serverTimestamp() });
  if (session.status === 'active') await leaveEverything(uid);
  return { ok: true };
});

/** Files a report with the recent messages, blocks the pair and ends the session. */
exports.report = onCall(async (request) => {
  const { uid } = requirePerson(request);
  const sid = requireSessionId(request.data?.sessionId);
  const reason = request.data?.reason;
  if (!REPORT_REASONS.includes(reason)) throw new HttpsError('invalid-argument', 'Invalid reason.');
  const details = typeof request.data?.details === 'string' ? request.data.details.slice(0, 1000) : '';

  const { session, members, role, other } = await requireMember(sid, uid);
  const reported = members[other];
  const messages = await refs.session(sid).collection('messages').orderBy('at', 'desc').limit(100).get();

  await db.doc(`reports/${sid}_${role}`).set({
    reason,
    details,
    mode: session.mode,
    reporterKey: members[role].key,
    reportedKey: reported.key,
    reportedUid: reported.uid,
    reportedProfile: session[other],
    transcript: messages.docs.reverse().map((d) => ({
      from: d.data().from === other ? 'reported' : 'reporter', text: d.data().text, at: d.data().at,
    })),
    status: 'open',
    at: FieldValue.serverTimestamp(),
  });
  await refs.block(members.a.key, members.b.key).set({ at: FieldValue.serverTimestamp() });

  // Count people, not reports, so one person can't get someone suspended.
  const recent = await db.collection('reports').where('reportedKey', '==', reported.key)
    .where('at', '>', Timestamp.fromMillis(Date.now() - REPORT_WINDOW_MS)).get();
  if (new Set(recent.docs.map((d) => d.data().reporterKey)).size >= REPORTERS_TO_SUSPEND) {
    await refs.moderation(reported.key).set(
      { suspendedUntil: Timestamp.fromMillis(Date.now() + SUSPENSION_MS) }, { merge: true });
    await leaveEverything(reported.uid);
  }

  if (session.status === 'active') await leaveEverything(uid);
  return { ok: true };
});

// ---------- data lifecycle ----------

exports.deleteAccount = onCall(async (request) => {
  const { uid } = requirePerson(request);
  await leaveEverything(uid);
  await refs.user(uid).delete();
  await getAuth().deleteUser(uid);
  return { ok: true };
});

/** Conversations are erased a day after they start; reports keep their own copy. */
exports.cleanUp = onSchedule('every 60 minutes', async () => {
  const cutoff = Timestamp.fromMillis(Date.now() - SESSION_RETENTION_MS);
  const old = await db.collection('sessions').where('createdAt', '<', cutoff).limit(500).get();
  for (const doc of old.docs) {
    if (doc.data().status === 'active') {
      const m = (await refs.members(doc.id).get()).data();
      if (m) await leaveEverything(m.a.uid);
    }
    await db.recursiveDelete(doc.ref);
  }
  const stale = await db.collection('queue')
    .where('lastSeen', '<', Timestamp.fromMillis(Date.now() - 10 * 60_000)).limit(500).get();
  await Promise.all(stale.docs.flatMap((d) => [d.ref.delete(), refs.state(d.id).delete()]));
});
