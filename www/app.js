{
  const B = Blackjack, $ = id => document.getElementById(id), KEY = 'rishabh-blackjack-v1';
  const native = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const fmt = n => n.toLocaleString('en-US');
  const wait = ms => new Promise(r => setTimeout(r, calm.matches ? Math.min(ms, 250) : ms));

  const freshStats = () => ({ rounds: 0, won: 0, blackjacks: 0, best: B.START_BANK, decisions: 0, right: 0 });
  let data = { game: B.newGame(), bet: 50, stats: freshStats(), settings: { coach: true, sound: true, haptics: true } };
  let busy = false, tip = null, note = '';

  /* ---------- saving: iOS can clear web storage, so the app uses native Preferences ---------- */
  async function load() {
    let raw = null;
    try { raw = native?.Preferences ? (await native.Preferences.get({ key: KEY })).value : localStorage.getItem(KEY); } catch {}
    try {
      const s = JSON.parse(raw);
      if (s?.game?.phase) data = {
        game: { ...B.newGame(), ...s.game }, bet: s.bet,
        stats: { ...data.stats, ...s.stats }, settings: { ...data.settings, ...s.settings }
      };
    } catch {}
  }
  function save() {
    const value = JSON.stringify(data);
    try { native?.Preferences ? native.Preferences.set({ key: KEY, value }).catch(() => {}) : localStorage.setItem(KEY, value); } catch {}
  }

  /* ---------- sound and touch ---------- */
  let audio;
  function sound(kind) {
    if (!data.settings.sound) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state !== 'running') audio.resume();
      const t = audio.currentTime;
      if (kind === 'card') {
        const n = audio.sampleRate * .06 | 0, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
        const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
        f.type = 'bandpass'; f.frequency.value = 2400; g.gain.value = .35; src.buffer = buf;
        src.connect(f).connect(g).connect(audio.destination); src.start(t);
        return;
      }
      const notes = { chip: [1900], win: [660, 880, 1320], lose: [260, 200] }[kind];
      notes.forEach((hz, i) => {
        const o = audio.createOscillator(), g = audio.createGain(), at = t + i * .1;
        o.type = kind === 'lose' ? 'triangle' : 'sine'; o.frequency.value = hz;
        g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.12, at + .01);
        g.gain.exponentialRampToValueAtTime(.0001, at + (kind === 'chip' ? .06 : .25));
        o.connect(g).connect(audio.destination); o.start(at); o.stop(at + .3);
      });
    } catch {}
  }
  function buzz(style = 'LIGHT') { if (data.settings.haptics) native?.Haptics?.impact({ style })?.catch?.(() => {}); }

  /* ---------- cards ---------- */
  const PIP = {
    S: 'M16 2C12 9 3 13 3 20a6.5 6.5 0 0 0 11 4.5C14 27 13 29 11 30h10c-2-1-3-3-3-5.5A6.5 6.5 0 0 0 29 20C29 13 20 9 16 2z',
    H: 'M16 29C10 22 2 17 2 10a7 7 0 0 1 14-2 7 7 0 0 1 14 2c0 7-8 12-14 19z',
    D: 'M16 2c3 5 6 9 10 14-4 5-7 9-10 14-3-5-6-9-10-14C10 11 13 7 16 2z',
    C: 'M16 2a6.5 6.5 0 0 1 5.5 10A6.5 6.5 0 1 1 18 22.5c0 3 1 6 3 7.5H11c2-1.5 3-4.5 3-7.5A6.5 6.5 0 1 1 10.5 12 6.5 6.5 0 0 1 16 2z'
  };
  const SUIT = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' }, RANK = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
  const pip = (s, c) => `<svg class="${c}" viewBox="0 0 32 32" aria-hidden="true"><path d="${PIP[s]}"/></svg>`;
  const CROWN = '<svg class="crown" viewBox="0 0 40 22" aria-hidden="true"><path d="M4 20L1 5l10 7 9-11 9 11 10-7-3 15z"/></svg>';
  const els = new Map(); // card number -> element, so a card animates once and then stays put

  function cardEl(c, down, delay) {
    let el = els.get(c);
    const isNew = !el;
    if (isNew) {
      const r = B.rank(c), s = B.suit(c), face = 'JQK'.includes(r);
      el = document.createElement('div');
      el.setAttribute('role', 'img');
      el.className = `card${'HD'.includes(s) ? ' red' : ''}${face ? ' face' : ''}`;
      el.innerHTML = `<div class="c">${r}${pip(s, '')}</div>` +
        (face ? `<div class="panel">${CROWN}<b>${r}</b>${pip(s, 's')}</div>` : pip(s, 'big'));
      els.set(c, el);
    }
    const wasDown = el.classList.contains('down');
    el.classList.toggle('down', down);
    el.setAttribute('aria-label', down ? 'Face-down card' : `${RANK[B.rank(c)] || B.rank(c)} of ${SUIT[B.suit(c)]}`);
    if (!calm.matches && delay !== null) {
      if (isNew) el.animate([{ transform: 'translate(55vw,-45vh) rotate(50deg)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }],
        { duration: 340, delay, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
      else if (wasDown && !down) el.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
    }
    return el;
  }

  // Fan the cards so that any number fits the width.
  function lay(box, cards, w, delays, hole) {
    const width = box.clientWidth, n = cards.length;
    const step = n > 1 ? Math.min(w * (n === 2 ? 1.06 : .52), (width - w) / (n - 1)) : 0;
    const left = (width - w - step * (n - 1)) / 2;
    box.classList.toggle('empty', !n);
    box.replaceChildren(...cards.map((c, i) => {
      const el = cardEl(c, hole && i === 1, delays && delays[i]);
      el.style.left = `${left + step * i}px`;
      return el;
    }));
  }

  /* ---------- drawing the table ---------- */
  const total = cards => { const s = B.score(cards); return s.soft && s.total < 21 ? `${s.total - 10} or ${s.total}` : `${s.total}`; };
  const RESULT = { win: 'Win', lose: 'Lose', push: 'Push', bust: 'Bust', blackjack: 'Blackjack' };

  function render({ dealing = false, still = false } = {}) {
    const g = data.game, betting = g.phase === 'bet', hidden = ['insurance', 'play'].includes(g.phase) || dealing;
    const live = new Set([...g.dealer, ...g.hands.flatMap(h => h.cards)]);
    for (const c of els.keys()) if (!live.has(c)) els.delete(c);

    // While dealing or drawing, the stake is taken but a payout isn't shown early.
    const payout = g.phase === 'done' ? g.net + g.insurance + g.hands.reduce((a, h) => a + h.bet, 0) : 0;
    $('bank').textContent = fmt(betting ? g.bank - data.bet : dealing ? g.bank - payout : g.bank);

    const dBox = document.querySelector('#dealer .cards');
    dBox.style.setProperty('--w', `${cardWidth()}px`);
    lay(dBox, g.dealer, cardWidth(), still ? g.dealer.map(() => null) : dealing ? [170, 510] : g.dealer.map(() => 0), hidden);
    document.querySelector('#dealer .tag').innerHTML = g.dealer.length && !dealing ? `Dealer <i>${hidden ? total([g.dealer[0]]).replace('1 or ', '') : B.score(g.dealer).total}</i>` : '';

    const seats = $('player'), many = g.hands.length > 1;
    seats.className = many ? 'many' : '';
    const hands = betting ? [{ cards: [], bet: data.bet }] : g.hands;
    seats.innerHTML = hands.map((h, i) => {
      const on = g.phase === 'play' && i === g.active;
      const label = h.result && !dealing ? RESULT[h.result] : '';
      const pts = h.cards.length && !dealing ? `<i>${h.result || !on ? B.score(h.cards).total : total(h.cards)}${label && many ? ` ${label}` : ''}</i>` : '';
      return `<div class="seat${on && many ? ' on' : ''}${many && g.phase === 'play' && !on ? ' off' : ''}"><div class="cards"></div><div class="tag">${pts}<em>${h.bet ? `Bet ${fmt(h.bet)}` : ''}</em></div></div>`;
    }).join('');
    const w = many ? Math.min(cardWidth(), seats.clientWidth / hands.length * .62) : cardWidth();
    seats.style.setProperty('--w', `${w}px`);
    seats.querySelectorAll('.cards').forEach((box, i) => {
      const cs = hands[i].cards;
      lay(box, cs, w, still ? cs.map(() => null) : dealing ? [0, 340] : cs.map((_, k) => many && cs.length === 2 && k ? i * 120 : 0), false);
    });
    message(dealing);
    controls(dealing);
  }
  const cardWidth = () => Math.max(54, Math.min(112, innerHeight * .115 - (innerHeight < 620 ? 8 : 0)));

  function message(dealing) {
    const g = data.game, el = $('msg');
    let main = '', sub = '';
    if (dealing) main = '';
    else if (g.phase === 'bet') {
      main = data.bet ? 'Ready when you are' : 'Place your bet';
      sub = g.bank < B.MIN_BET ? '' : 'Tap chips to raise your bet';
    } else if (g.phase === 'insurance') { main = 'Insurance?'; sub = `Costs ${fmt(g.hands[0].bet / 2)}. Pays 2 to 1 if the dealer has blackjack.`; }
    else if (g.phase === 'play') { main = g.hands.length > 1 ? `Hand ${g.active + 1} of ${g.hands.length}` : 'Your move'; sub = note; }
    else if (g.phase === 'dealer') { main = 'Dealer’s turn'; sub = note; }
    else {
      const r = g.hands[0].result, one = g.hands.length === 1;
      const dealerBJ = g.dealer.length === 2 && B.score(g.dealer).total === 21;
      const head = one && r === 'blackjack' ? 'Blackjack!' : one && r === 'bust' ? 'Bust' : dealerBJ && r === 'lose' ? 'Dealer has blackjack' :
        one && r === 'push' ? 'Push' : g.net > 0 ? (B.score(g.dealer).total > 21 ? 'Dealer busts' : 'You win') : g.net < 0 ? 'Dealer wins' : 'Even';
      main = head.replace('!', g.net ? '' : '!') + (g.net ? `, ${g.net > 0 ? '+' : '−'}${fmt(Math.abs(g.net))}` : '');
      sub = note || (g.insurancePaid ? `Insurance paid ${fmt(g.insurancePaid)}` : '');
    }
    el.className = g.phase === 'done' && !dealing && g.net > 0 ? 'win' : '';
    el.innerHTML = main + (sub ? `<small>${sub}</small>` : '');
  }

  const btn = (id, text, cls = '', on = true) => `<button id="${id}" class="btn ${cls}"${on && !busy ? '' : ' disabled'}>${text}</button>`;
  function controls() {
    const g = data.game, can = B.legal(g);
    let html;
    if (g.phase === 'bet' && g.bank < B.MIN_BET) {
      html = btn('refill', `Get ${fmt(B.START_BANK)} free chips`, 'gold');
    } else if (g.phase === 'bet') {
      html = `<div class="chips">${[[10, '#2b5fae'], [50, '#c4471b'], [100, '#1d1a26'], [500, '#6a3fa0']].map(([v, c]) =>
        `<button id="chip-${v}" class="chip" style="--c:${c}" aria-label="Add ${v} to bet"${data.bet + v <= g.bank && !busy ? '' : ' disabled'}>${v}</button>`).join('')}</div>
        <div class="wide">${btn('clear', 'Clear', '', data.bet > 0)}${btn('deal', 'Deal', 'gold', data.bet >= B.MIN_BET)}${btn('allin', 'All in', '', data.bet < g.bank)}</div>`;
    } else if (g.phase === 'insurance') {
      html = `<div class="moves">${btn('ins-no', 'No thanks', 'main')}${btn('ins-yes', 'Insure')}</div>`;
    } else if (g.phase === 'done' && !busy) {
      const again = g.bank >= data.bet && data.bet >= B.MIN_BET;
      html = `<div class="moves">${btn('change', g.bank < B.MIN_BET ? 'Continue' : 'Change bet', again ? '' : 'gold')}${btn('again', `Deal ${fmt(data.bet)}`, 'gold', again)}</div>`;
    } else {
      const m = (k, t, c = '') => btn(`m-${k}`, t, c + (tip === k ? ' tip' : ''), can[k]);
      html = `<div class="moves">${m('double', 'Double')}${m('split', 'Split')}${m('hit', 'Hit', 'main')}${m('stand', 'Stand', 'main')}</div>
        <button id="hint" class="link"${can.hit && !busy ? '' : ' disabled style="visibility:hidden"'}>Show best move</button>`;
    }
    const focus = document.activeElement?.id;
    $('controls').innerHTML = html;
    if (focus) $(focus)?.focus({ preventScroll: true });
  }

  /* ---------- playing ---------- */
  function record() {
    const g = data.game, s = data.stats;
    s.rounds++;
    if (g.net > 0) s.won++;
    s.blackjacks += g.hands.filter(h => h.result === 'blackjack').length;
    s.best = Math.max(s.best, g.bank);
  }
  async function settleUp() {
    const g = data.game;
    while (g.phase === 'dealer') {
      busy = true; render(); await wait(650);
      const before = g.dealer.length;
      B.dealerStep(g);
      if (g.phase === 'done') record();
      save(); // the result is stored before it is shown
      if (g.dealer.length > before) {
        sound('card');
        if (g.phase === 'done') { showDraw(g); await wait(550); }
      }
    }
    busy = false; render();
    if (g.phase === 'done') { if (g.net) sound(g.net > 0 ? 'win' : 'lose'); buzz(g.net > 0 ? 'HEAVY' : 'MEDIUM'); }
  }
  // Show the last dealer card land before the result appears.
  function showDraw(g) { const p = g.phase; g.phase = 'dealer'; const pay = g.net + g.insurance + g.hands.reduce((a, h) => a + h.bet, 0); g.bank -= pay; render(); g.bank += pay; g.phase = p; }

  async function start(bet) {
    const g = data.game;
    if (busy || !B.deal(g, bet)) return;
    busy = true; tip = null; note = '';
    if (g.phase === 'done') record();
    save();
    els.clear();
    render({ dealing: true });
    for (let i = 0; i < 4; i++) { sound('card'); buzz(); await wait(170); }
    await wait(340);
    note = g.shuffled && g.phase === 'play' && data.stats.rounds ? 'Fresh shoe, just shuffled' : '';
    settleUp();
  }

  function move(m) {
    const g = data.game;
    if (busy || !B.legal(g)[m]) return;
    const best = B.advise(g);
    data.stats.decisions++;
    if (m === best) data.stats.right++;
    note = data.settings.coach && m !== best ? `Coach: ${best} was the better move` : '';
    tip = null;
    B.act(g, m);
    if (g.phase === 'done') record();
    save(); buzz();
    if (m !== 'stand') sound('card');
    settleUp();
  }

  function setBet(v) { data.bet = Math.max(0, Math.min(v, data.game.bank - data.game.bank % B.MIN_BET)); sound('chip'); buzz(); save(); render(); }
  function toBet() {
    data.game.phase = 'bet';
    Object.assign(data.game, { hands: [], dealer: [], net: 0 });
    note = ''; if (data.bet > data.game.bank) data.bet = 0;
    save(); render();
  }

  $('controls').addEventListener('click', e => {
    const id = e.target.closest('button')?.id, g = data.game;
    if (!id || busy) return;
    if (id.startsWith('chip-')) setBet(data.bet + +id.slice(5));
    else if (id.startsWith('m-')) move(id.slice(2));
    else if (id === 'clear') setBet(0);
    else if (id === 'allin') setBet(g.bank);
    else if (id === 'deal' || id === 'again') start(data.bet);
    else if (id === 'change') toBet();
    else if (id === 'hint') { tip = B.advise(g); note = `Best move: ${tip}`; render(); }
    else if (id === 'refill') { g.bank = B.START_BANK; data.bet = 50; sound('win'); save(); render(); }
    else if (id.startsWith('ins-')) { B.insure(g, id === 'ins-yes'); if (g.phase === 'done') record(); save(); settleUp(); }
  });
  addEventListener('keydown', e => {
    if ($('menu').open || e.metaKey || e.ctrlKey || e.altKey) return;
    const id = { h: 'm-hit', s: 'm-stand', d: 'm-double', p: 'm-split' }[e.key.toLowerCase()];
    if (id) $(id)?.click();
  });

  /* ---------- menu ---------- */
  function menu() {
    const s = data.stats, pct = (a, b) => b ? `${Math.round(a / b * 100)}%` : '–';
    $('stats').innerHTML = [['Rounds', fmt(s.rounds)], ['Won', pct(s.won, s.rounds)], ['Blackjacks', fmt(s.blackjacks)],
      ['Most chips', fmt(s.best)], ['Best-move rate', pct(s.right, s.decisions)]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    for (const k of ['coach', 'sound', 'haptics']) $(`set-${k}`).checked = data.settings[k];
    $('hapticRow').hidden = !native; $('hapticRow').style.display = native ? '' : 'none';
    unsure();
  }
  const unsure = () => { $('reset').className = 'quiet'; $('reset').textContent = 'Reset chips and stats'; };
  $('menuBtn').onclick = () => { if (!busy) { menu(); $('menu').showModal(); $('menu').scrollTop = 0; } };
  $('closeMenu').onclick = () => $('menu').close();
  $('menu').addEventListener('click', e => { if (e.target === $('menu') && e.clientY < $('menu').getBoundingClientRect().top) $('menu').close(); });
  for (const k of ['coach', 'sound', 'haptics']) $(`set-${k}`).onchange = e => { data.settings[k] = e.target.checked; save(); };
  $('reset').onclick = () => {
    if (!$('reset').classList.contains('sure')) { $('reset').className = 'quiet sure'; $('reset').textContent = 'Tap again to erase everything'; return; }
    data.game = B.newGame(); data.stats = freshStats(); data.bet = 50; note = ''; tip = null;
    save(); $('menu').close(); render();
  };

  addEventListener('resize', () => { if (!busy) render({ still: true }); });
  load().then(() => { render({ still: true }); if (data.game.phase === 'dealer') settleUp(); });
}
