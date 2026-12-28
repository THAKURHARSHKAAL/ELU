import test from 'node:test';
import assert from 'node:assert/strict';
import { addDoc, collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { phone, pair, denied, fnError } from './helpers.mjs';

test('session contents are private to its members, and senders cannot be faked', async () => {
  const { a, b, sid } = await pair('FA');
  const outsider = await phone({ country: 'FB' });
  await a.say(sid, 'a', 'hello');
  assert.equal((await getDocs(collection(b.db, `sessions/${sid}/messages`))).size, 1);

  await assert.rejects(b.say(sid, 'a', 'pretending'), denied);
  await assert.rejects(b.say(sid, 'b', 'x'.repeat(501)), denied);
  await assert.rejects(outsider.read(`sessions/${sid}`), denied);
  await assert.rejects(outsider.say(sid, 'a', 'hi'), denied);
  await assert.rejects(getDocs(collection(outsider.db, `sessions/${sid}/messages`)), denied);
  await assert.rejects(setDoc(doc(b.db, `sessions/${sid}/presence/a`), { at: serverTimestamp() }), denied);
  await setDoc(doc(b.db, `sessions/${sid}/presence/b`), { at: serverTimestamp() });
});

test('nobody can find out who the other person is', async () => {
  const { a, b, sid } = await pair('GA');
  for (const path of [`users/${b.uid}`, `state/${b.uid}`, `sessions/${sid}/roles/${b.uid}`, `sessions/${sid}/private/members`]) {
    await assert.rejects(getDoc(doc(a.db, path)), denied);
  }
  for (const c of ['users', 'queue', 'sessions', 'reports', 'moderation', 'blocks', `sessions/${sid}/roles`]) {
    await assert.rejects(getDocs(collection(a.db, c)), denied);
  }
});

test('clients cannot change profiles or sessions directly', async () => {
  const { a, sid } = await pair('HA');
  await assert.rejects(setDoc(doc(a.db, `users/${a.uid}`), { age: 40 }), denied);
  await assert.rejects(updateDoc(doc(a.db, `sessions/${sid}`), { 'voice.state': 'on' }), denied);
});

test('messages and signals stop once the session has ended', async () => {
  const { a, b, sid } = await pair('IA');
  const signal = (call) => addDoc(collection(a.db, `sessions/${sid}/signals`),
    { from: 'a', call, type: 'offer', data: 'sdp', at: serverTimestamp() });
  await signal(1);
  await b.call('leave');
  await assert.rejects(a.say(sid, 'a', 'wait'), denied);
  await assert.rejects(signal(1), denied);
  await assert.rejects(a.call('iceServers', { sessionId: sid }), fnError('failed-precondition'));
});

test('a blocked pair never meets again, even after re-creating the account', async () => {
  const { a, b, sid } = await pair('JA');
  await a.call('block', { sessionId: sid });
  assert.equal((await b.read(`sessions/${sid}`)).status, 'ended');
  assert.equal((await pair('JA', 'chat', a, b)).sid, null);
  await a.call('leave');
  await b.call('deleteAccount');
  const again = await phone({ sub: b.sub, country: 'JA' });
  assert.notEqual(again.uid, b.uid);
  assert.equal((await pair('JA', 'chat', a, again)).sid, null);
});

test('five different reporters suspend someone; deleting the account does not lift it', async () => {
  const bad = await phone({ country: 'KA' });
  for (let i = 0; i < 5; i++) {
    const { a, sid } = await pair('KA', 'chat', undefined, bad);
    assert.ok(sid, `still allowed before report ${i + 1}`);
    await bad.say(sid, 'b', 'something nasty');
    await bad.call('leave'); // leaving first must not prevent the report
    await a.call('report', { sessionId: sid, reason: 'harassment' });
    if (i === 0) await a.call('report', { sessionId: sid, reason: 'other' }); // a repeat doesn't count twice
  }
  const search = (p) => p.call('findMatch', { mode: 'chat', want: 'KA' });
  await assert.rejects(search(bad), fnError('permission-denied', 'SUSPENDED'));
  await bad.call('deleteAccount');
  await assert.rejects(phone({ sub: bad.sub, country: 'KA' }), fnError('permission-denied', 'SUSPENDED'));
});

test('strangers to a session cannot report, block or call in it', async () => {
  const { sid } = await pair('LA');
  const outsider = await phone({ country: 'LB' });
  for (const [fn, data] of [['report', { reason: 'other' }], ['block', {}], ['iceServers', {}], ['voice', { action: 'request' }]]) {
    await assert.rejects(outsider.call(fn, { sessionId: sid, ...data }), fnError('not-found'));
  }
});
