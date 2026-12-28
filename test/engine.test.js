const test = require('node:test'), assert = require('node:assert');
const B = require('../www/engine.js');

// Build a shoe that deals the given ranks in order (player, dealer up, player, hole, then draws).
function rig(ranks, bank = 1000) {
  const R = 'A23456789TJQK', used = {};
  const cards = [...ranks].map(r => { const i = R.indexOf(r); used[r] = (used[r] ?? -1) + 1; return i + 13 * used[r]; });
  const rest = Array.from({ length: 312 }, (_, i) => i).filter(i => !cards.includes(i));
  return Object.assign(B.newGame(), { bank, shoe: [...rest, ...cards.reverse()] });
}
const finish = g => { while (g.phase === 'dealer') B.dealerStep(g); return g; };
const play = (ranks, moves = [], bet = 100, bank) => {
  const g = rig(ranks, bank); assert(B.deal(g, bet));
  for (const m of moves) assert(B.act(g, m), `${m} should be legal`);
  return finish(g);
};

test('scores aces', () => {
  assert.deepEqual(B.score([0, 5]), { total: 17, soft: true });
  assert.deepEqual(B.score([0, 13, 8]), { total: 21, soft: true });
  assert.deepEqual(B.score([0, 9, 8]), { total: 20, soft: false });
});
test('blackjack pays 3:2', () => { const g = play('A7KT'); assert.equal(g.bank, 1150); assert.equal(g.net, 150); });
test('two blackjacks push', () => assert.equal(play('ATKA').bank, 1000));
test('dealer ten-up blackjack ends the round before play', () => { const g = play('9T9A'); assert.equal(g.phase, 'done'); assert.equal(g.bank, 900); });
test('win, lose, push, bust', () => {
  assert.equal(play('TTT9', ['stand']).net, 100);
  assert.equal(play('T9TT', ['stand']).net, 100);
  assert.equal(play('TT8T', ['stand']).net, -100);
  assert.equal(play('TTTK', ['stand']).net, 0);
  const g = play('TT67K', ['hit']); assert.equal(g.net, -100); assert.equal(g.dealer.length, 2);
});
test('dealer stands on soft 17, draws on 16', () => {
  assert.equal(play('T6TA', ['stand']).dealer.length, 2);
  assert.equal(play('TT86K', ['stand']).net, 100);
});
test('double takes one card and doubles the stake', () => { const g = play('6T57T', ['double']); assert.equal(g.net, 200); assert.equal(g.hands[0].cards.length, 3); });
test('split plays two hands; ten on a split ace is not blackjack', () => {
  const g = play('AT A8KQ'.replace(' ', ''), ['split']);
  assert.deepEqual(g.hands.map(h => h.result), ['win', 'win']); assert.equal(g.net, 200);
});
test('double after split', () => { const g = play('8T8733TT', ['split', 'double', 'double']); assert.equal(g.net, 400); });
test('four hands at most', () => {
  const g = rig('8687888888'); B.deal(g, 10);
  B.act(g, 'split'); B.act(g, 'split'); B.act(g, 'split');
  assert.equal(g.hands.length, 4); assert.equal(B.legal(g).split, false);
});
test('insurance', () => {
  let g = rig('9A9K'); B.deal(g, 100); assert.equal(g.phase, 'insurance'); B.insure(g, true); assert.equal(g.net, 0);
  g = rig('TAT9'); B.deal(g, 100); B.insure(g, true); B.act(g, 'stand'); finish(g); assert.equal(g.net, -50);
  g = rig('9A9K'); B.deal(g, 100); B.insure(g, false); assert.equal(g.net, -100);
});
test('no insurance, double or split without the chips', () => {
  const g = rig('8687', 100); B.deal(g, 100);
  assert.deepEqual(B.legal(g), { hit: true, stand: true, double: false, split: false });
  const h = rig('8A87', 100); B.deal(h, 100); assert.equal(h.phase, 'play');
});
test('rejects bad bets', () => { const g = B.newGame(); for (const b of [0, 5, 15, -10, 1010, NaN, 10.5]) assert.equal(B.deal(g, b), false); assert.equal(g.bank, 1000); });
test('state survives JSON mid-round', () => {
  const g = rig('TT67K'); B.deal(g, 100); const c = JSON.parse(JSON.stringify(g)); B.act(c, 'hit'); assert.equal(c.net, -100);
});
test('basic strategy costs about 0.4% over many rounds', () => {
  let s = 12345; const rand = n => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
  const g = B.newGame(), N = 3e6; let net = 0;
  for (let i = 0; i < N; i++) {
    g.bank = 1e6; B.deal(g, 100, rand);
    if (g.phase === 'insurance') B.insure(g, false);
    while (g.phase === 'play') B.act(g, B.advise(g), rand);
    while (g.phase === 'dealer') B.dealerStep(g, rand);
    assert.equal(g.bank, 1e6 + g.net); net += g.net;
  }
  const edge = net / N; console.log(`player edge ${edge.toFixed(3)}%`);
  assert(edge < -0.15 && edge > -0.7, `edge ${edge}`);
});
