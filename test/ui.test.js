// Plays the real interface with random moves on several screen sizes. Needs Playwright.
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const { chromium } = require('playwright');
const url = 'file://' + path.join(__dirname, '../www/index.html'), KEY = 'rishabh-blackjack-v1';
test.describe('random play', { concurrency: 4 }, () => { for (const [w, h] of [[320, 568], [375, 667], [393, 852], [440, 956], [768, 1024]]) {
  test(`plays at ${w}x${h}`, { timeout: 90000 }, async t => {
    const b = await chromium.launch(); t.after(() => b.close()); const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }), p = await c.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    // Run the pauses between cards ten times faster; every step still happens.
    await p.addInitScript(() => { const t = window.setTimeout; window.setTimeout = (f, ms, ...a) => t(f, ms / 10, ...a); });
    await p.goto(url);
    const state = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
    let rounds = 0, reloads = 0, splits = 0;
    for (let i = 0; i < 130; i++) {
      await p.waitForFunction(() => [...document.querySelectorAll('#controls button')].some(b => !b.disabled && b.id !== 'hint'));
      const ids = await p.$$eval('#controls button:not(:disabled)', x => x.map(b => b.id));
      let pick = ids[Math.random() * ids.length | 0];
      if (ids.includes('m-split')) { pick = 'm-split'; splits++; }
      if (ids.includes('deal') && Math.random() < .5) pick = 'deal';
      if (['again', 'deal'].includes(pick)) rounds++;
      await p.click('#' + pick);
      const bad = await p.evaluate(() => {
        const out = [...document.querySelectorAll('button,.card,.tag,#msg,h1')].filter(e => { if (e.closest('dialog') || !e.offsetWidth) return false; let r = { left: 0, top: 0 }, n = e; while (n) { r.left += n.offsetLeft; r.top += n.offsetTop; n = n.offsetParent; } return r.left < -1 || r.top < -1 || r.left + e.offsetWidth > innerWidth + 1 || r.top + e.offsetHeight > innerHeight + 1; }).map(e => e.id || e.className);
        const t = document.getElementById('table'); if (t.scrollHeight > t.clientHeight + 1) out.push(`table overflows ${t.scrollHeight - t.clientHeight}`);
        const peek = [...document.querySelectorAll('.card.down>*')].some(e => getComputedStyle(e).display !== 'none'); if (peek) out.push('hole card visible');
        return out;
      });
      assert.deepEqual(bad, [], `after ${pick}`);
      if (i % 25 === 24) { // quitting mid-round must not change the round
        const s = await state(); await p.reload(); reloads++;
        const after = await state(); if (s.game.phase === 'play') assert.deepEqual(after.game, s.game);
      }
    }
    assert.deepEqual(errors, []);
    const s = await state(); assert(s.game.bank >= 0); assert(s.stats.rounds > 5);
    console.log(`${w}x${h}: ${rounds} rounds, ${splits} splits, ${reloads} reloads`);
  });
} });
