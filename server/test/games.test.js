process.env.DB_PATH = ':memory:';
import test from 'node:test';
import assert from 'node:assert/strict';
const ludo = await import('../src/games/ludo.js');
const domino = await import('../src/games/domino.js');
const cards = await import('../src/games/cards.js');
const { WEIGHTS, multiplier } = await import('../src/games/spin.js');

const total = { domino: (s) => s.board.length + s.pile.length, cards: (s) => s.pile.length + s.deck.length };
for (const [name, e] of Object.entries({ ludo, domino, cards })) {
  test(`${name}: 300 random matches always finish with a valid winner`, () => {
    for (let g = 0; g < 300; g++) {
      const ids = [1, 2, 3, 4].slice(0, 2 + (g % 3)), s = e.init(ids);
      let n = 0;
      while (!s.winners) {
        if (n === 10 && g % 5 === 0) { e.drop(s, ids[1]); if (s.winners) break; }
        e.act(s, e.current(s), e.auto(s));
        assert.ok(++n < 5000, 'match never ends');
        if (total[name]) assert.equal(total[name](s) + s.seats.reduce((t, x) => t + x.hand.length, 0), name === 'domino' ? 28 : 108);
      }
      assert.ok(s.winners.length && s.winners.every((w) => ids.includes(w)));
    }
  });
}
test('ludo: needs a 6 to leave, captures send tokens back, three sixes lose the turn', () => {
  const s = ludo.init([1, 2]);
  ludo.act(s, 1, { type: 'roll' }, () => 3);
  assert.equal(ludo.current(s), 2, 'no move possible, turn passes');
  s.turn = 0; s.seats[0].tokens[0] = 10; s.seats[1].tokens[0] = 38; // blue-on-track square 12
  ludo.act(s, 1, { type: 'roll' }, () => 2);
  ludo.act(s, 1, { type: 'move', token: 0 });
  assert.equal(s.seats[1].tokens[0], -1);
  assert.equal(ludo.current(s), 1, 'capture gives another roll');
  for (let i = 0; i < 2; i++) { ludo.act(s, 1, { type: 'roll' }, () => 6); ludo.act(s, 1, { type: 'move', token: 1 }); }
  ludo.act(s, 1, { type: 'roll' }, () => 6);
  assert.equal(ludo.current(s), 2);
  assert.throws(() => ludo.act(s, 1, { type: 'roll' }), /turn/);
});
test('hidden hands are never sent to other players', () => {
  for (const e of [domino, cards]) {
    const v = e.view(e.init([1, 2, 3]), 1);
    assert.ok(v.seats.every((x) => !('hand' in x)));
    assert.ok(typeof v.pile !== 'object' && !('deck' in v));
  }
});
test('lucky spin returns 85-98% on average', () => {
  const sum = WEIGHTS.reduce((a, b) => a + b); let rtp = 0;
  WEIGHTS.forEach((a, i) => WEIGHTS.forEach((b, j) => WEIGHTS.forEach((c, k) => { rtp += (a * b * c) / sum ** 3 * multiplier([i, j, k]); })));
  assert.ok(rtp > 0.85 && rtp < 0.98, `rtp ${rtp}`);
});
