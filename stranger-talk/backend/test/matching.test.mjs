import test from 'node:test';
import assert from 'node:assert/strict';
import { phone, pair, fnError } from './helpers.mjs';

test('two people are paired and see only each other\'s public card', async () => {
  const { a, b, sid } = await pair('AA');
  assert.ok(sid);
  assert.equal((await a.read(`state/${a.uid}`)).sessionId, sid);
  const seen = await a.read(`sessions/${sid}`);
  assert.deepEqual(Object.keys(seen.b).sort(), ['age', 'country', 'emoji', 'name']);
  const raw = JSON.stringify(seen);
  for (const secret of [a.uid, b.uid, a.sub, b.sub, 'example.com']) assert.ok(!raw.includes(secret));
});

test('country filter and mode are respected in both directions', async () => {
  const a = await phone({ country: 'BA' });
  const b = await phone({ country: 'BB' });
  await a.call('findMatch', { mode: 'chat', want: 'BA' });
  assert.equal((await b.call('findMatch', { mode: 'chat', want: 'BA' })).sessionId, null); // a only wants BA
  await b.call('leave');
  await a.call('findMatch', { mode: 'chat', want: 'BB' });
  assert.equal((await b.call('findMatch', { mode: 'voice', want: 'BA' })).sessionId, null);
  assert.ok((await b.call('findMatch', { mode: 'chat', want: 'BA' })).sessionId);
});

test('people searching at the same moment are all paired, quickly and without errors', async () => {
  const people = await Promise.all(Array.from({ length: 20 }, () => phone({ country: 'CA' })));
  const sids = new Map();
  for (let round = 0; round < 5 && sids.size < people.length; round++) {
    await Promise.all(people.filter((p) => !sids.has(p)).map(async (p) => {
      const { sessionId } = await p.call('findMatch', { mode: 'chat', want: 'CA' });
      if (sessionId) sids.set(p, sessionId);
    }));
  }
  assert.equal(sids.size, people.length);
  const counts = {};
  for (const s of sids.values()) counts[s] = (counts[s] ?? 0) + 1;
  assert.deepEqual(Object.values(counts), Array(10).fill(2));
});

test('two people starting together usually meet without waiting for a retry', async () => {
  const pairs = await Promise.all(Array.from({ length: 10 }, async (_, i) => {
    const country = `M${String.fromCharCode(65 + i)}`;
    const both = await Promise.all([phone({ country }), phone({ country })]);
    await Promise.all(both.map((p) => p.call('findMatch', { mode: 'chat', want: country })));
    const [a, b] = await Promise.all(both.map((p) => p.read(`state/${p.uid}`)));
    return a.status === 'matched' && a.sessionId === b.sessionId;
  }));
  assert.ok(pairs.filter(Boolean).length >= 8, `${pairs.filter(Boolean).length} of 10`);
});

test('leaving stops the search, or ends the session for both', async () => {
  const lone = await phone({ country: 'DA' });
  await lone.call('findMatch', { mode: 'chat', want: 'DA' });
  await lone.call('leave');
  const { a, b, sid } = await pair('DA');
  assert.ok(sid);
  assert.equal(await lone.read(`state/${lone.uid}`), undefined);
  await a.call('leave');
  assert.equal((await b.read(`sessions/${sid}`)).status, 'ended');
  assert.equal(await b.read(`state/${b.uid}`), undefined);
});

test('a chat needs both sides to agree to voice', async () => {
  const { a, b, sid } = await pair('EA');
  const voice = async () => (await a.read(`sessions/${sid}`)).voice;
  await a.call('voice', { sessionId: sid, action: 'request' });
  await a.call('voice', { sessionId: sid, action: 'accept' }); // can't accept your own request
  assert.equal((await voice()).state, 'requested');
  await b.call('voice', { sessionId: sid, action: 'accept' });
  assert.deepEqual(await voice(), { state: 'on', call: 1 });
  await b.call('voice', { sessionId: sid, action: 'stop' });
  assert.equal((await voice()).state, 'off');
});

test('profiles: adults only, no free-text names', async () => {
  const p = await phone({ age: null });
  const good = { name: 'Quiet Otter', emoji: '🦊', age: 30, country: 'IN', acceptedRules: true };
  await assert.rejects(p.call('findMatch', { mode: 'chat', want: 'ANY' }), fnError('failed-precondition'));
  await assert.rejects(p.call('saveProfile', { ...good, name: 'call 98765 43210' }), fnError('invalid-argument'));
  await assert.rejects(p.call('saveProfile', { ...good, emoji: 'hi' }), fnError('invalid-argument'));
  await assert.rejects(p.call('saveProfile', { ...good, acceptedRules: false }), fnError('failed-precondition'));
  await assert.rejects(p.call('saveProfile', { ...good, age: 16 }), fnError('permission-denied', 'UNDERAGE'));
  await assert.rejects(p.call('saveProfile', good), fnError('permission-denied', 'UNDERAGE')); // no second try
});
