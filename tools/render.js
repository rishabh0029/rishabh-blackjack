// Draws the app icon, splash and App Store screenshots. Needs Playwright.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const root = path.join(__dirname, '..'), out = path.join(root, 'store');
const P = { S: 'M16 2C12 9 3 13 3 20a6.5 6.5 0 0 0 11 4.5C14 27 13 29 11 30h10c-2-1-3-3-3-5.5A6.5 6.5 0 0 0 29 20C29 13 20 9 16 2z', H: 'M16 29C10 22 2 17 2 10a7 7 0 0 1 14-2 7 7 0 0 1 14 2c0 7-8 12-14 19z' };
const art = `<g transform="translate(512 540)"><g transform="rotate(-13) translate(-150 0)"><rect x="-215" y="-300" width="430" height="600" rx="46" fill="#2a030f" opacity=".35" transform="translate(14 22)"/><rect x="-215" y="-300" width="430" height="600" rx="46" fill="#241019"/><rect x="-191" y="-276" width="382" height="552" rx="30" fill="none" stroke="#ffc24b" stroke-width="8"/><path d="M-120-60L-146-190l86 60 60-100 60 100 86-60-26 130z" transform="translate(-92 -88) scale(.62)" fill="#ffc24b"/><path d="${P.S}" transform="translate(-172 40) scale(5)" fill="#ffc24b"/></g>
<g transform="rotate(11) translate(130 10)"><rect x="-215" y="-300" width="430" height="600" rx="46" fill="#2a030f" opacity=".4" transform="translate(14 22)"/><rect x="-215" y="-300" width="430" height="600" rx="46" fill="#fffaf1"/><path d="${P.H}" transform="translate(-160 -140) scale(10)" fill="#cf1f3a"/></g></g>`;
const svg = (w, h, inner) => `<body style="margin:0"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block"><defs><radialGradient id="g" cy=".35" r=".8"><stop stop-color="#b3204b"/><stop offset="1" stop-color="#5c0d25"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${inner}</svg>`;
(async () => {
  const b = await chromium.launch();
  const shot = async (w, h, html, file) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(html); await p.screenshot({ path: file }); await p.close(); };
  await shot(1024, 1024, svg(1024, 1024, art), path.join(out, 'icon-1024.png'));
  await shot(2732, 2732, svg(2732, 2732, `<g transform="translate(1016 1016) scale(.68)">${art}</g>`), path.join(out, 'splash-2732.png'));

  // 440x956 at 3x = 1320x2868, the 6.9-inch size App Store Connect takes.
  const id = (r, s) => 'A23456789TJQK'.indexOf(r) + 13 * 'SHDC'.indexOf(s), hand = t => t.split(' ').map(x => id(x[0], x[1]));
  const H = (t, bet, o = {}) => ({ cards: hand(t), bet, split: false, doubled: false, result: null, ...o });
  const G = o => ({ bank: 2400, shoe: Array.from({ length: 200 }, (_, i) => i + 52), dealer: [], hands: [], active: 0, insurance: 0, insurancePaid: 0, net: 0, ...o });
  const scenes = {
    '1-blackjack': [G({ phase: 'done', dealer: hand('9C 8D'), hands: [H('AS KH', 100, { result: 'blackjack' })], net: 150, bank: 2550 })],
    '2-hint': [G({ phase: 'play', dealer: hand('6H TC'), hands: [H('5D 6S', 100)] }), '#hint'],
    '3-split': [G({ phase: 'play', dealer: hand('5C KD'), active: 1, hands: [H('8S TH', 100, { split: true }), H('8D 3C', 100, { split: true }), H('8H 7S', 100, { split: true })] })],
    '4-bet': [G({ phase: 'bet' })],
    '5-stats': [G({ phase: 'bet' }), '#menuBtn'],
  };
  for (const [name, [game, tap]] of Object.entries(scenes)) {
    const p = await b.newPage({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const state = { game, bet: 100, stats: { rounds: 148, won: 64, blackjacks: 7, best: 3150, decisions: 212, right: 189 } };
    await p.addInitScript(s => localStorage.setItem('rishabh-blackjack-v1', s), JSON.stringify(state));
    await p.goto('file://' + path.join(root, 'www/index.html'));
    // Leave the room that the iPhone's status bar and home indicator take.
    await p.addStyleTag({ content: 'header{padding-top:66px!important}footer{padding-bottom:42px!important}' });
    await p.evaluate(() => dispatchEvent(new Event('resize')));
    if (tap) await p.tap(tap);
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(out, 'screenshots', name + '.png') });
    await p.close();
  }
  await b.close();
})();
