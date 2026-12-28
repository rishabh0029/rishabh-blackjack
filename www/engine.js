/* Blackjack rules. No DOM, so it runs in the app and in the Node tests.
   Six decks, dealer stands on all 17s, blackjack pays 3:2, double any two
   cards (also after a split), split to four hands, split aces get one card.
   State is plain JSON, so a round can be saved and resumed at any moment. */
(function (root) {
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const SUITS = ['S', 'H', 'D', 'C'];
  const DECKS = 6, MAX_HANDS = 4, RESHUFFLE_AT = 78;
  const START_BANK = 1000, MIN_BET = 10;

  // A card is an integer 0..311: unique in the shoe, so the UI can track it.
  const rank = c => RANKS[c % 13];
  const suit = c => SUITS[Math.floor((c % 52) / 13)];
  const value = c => Math.min(10, (c % 13) + 1); // ace = 1

  function secureRandom(n) {
    const buf = new Uint32Array(1), limit = Math.floor(2 ** 32 / n) * n;
    do { root.crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }

  function shuffle(rand) {
    const s = Array.from({ length: DECKS * 52 }, (_, i) => i);
    for (let i = s.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [s[i], s[j]] = [s[j], s[i]];
    }
    return s;
  }

  function score(cards) {
    let total = 0, ace = false;
    for (const c of cards) { total += value(c); if (value(c) === 1) ace = true; }
    const soft = ace && total <= 11;
    return { total: soft ? total + 10 : total, soft };
  }
  const isBlackjack = h => h.cards.length === 2 && !h.split && score(h.cards).total === 21;

  const newGame = () => ({
    phase: 'bet', bank: START_BANK, shoe: [], dealer: [], hands: [], active: 0,
    insurance: 0, insurancePaid: 0, net: 0, shuffled: false
  });

  const draw = (g, rand) => {
    if (!g.shoe.length) { // only reachable in an extreme round; never reuse cards on the table
      const used = new Set([...g.dealer, ...g.hands.flatMap(h => h.cards)]);
      g.shoe = shuffle(rand).filter(c => !used.has(c));
    }
    return g.shoe.pop();
  };

  function deal(g, bet, rand = secureRandom) {
    if (g.phase !== 'bet' && g.phase !== 'done') return false;
    if (!Number.isInteger(bet) || bet < MIN_BET || bet % MIN_BET || bet > g.bank) return false;
    g.shuffled = g.shoe.length < RESHUFFLE_AT;
    if (g.shuffled) g.shoe = shuffle(rand);
    g.bank -= bet;
    Object.assign(g, { dealer: [], hands: [], active: 0, insurance: 0, insurancePaid: 0, net: 0 });
    const p1 = draw(g, rand), d1 = draw(g, rand), p2 = draw(g, rand), d2 = draw(g, rand);
    g.dealer = [d1, d2]; // d1 is face up
    g.hands = [{ cards: [p1, p2], bet, split: false, doubled: false, result: null }];
    if (value(d1) === 1 && g.bank >= bet / 2) g.phase = 'insurance';
    else peek(g);
    return true;
  }

  function insure(g, take) {
    if (g.phase !== 'insurance') return false;
    if (take) { g.insurance = g.hands[0].bet / 2; g.bank -= g.insurance; }
    peek(g);
    return true;
  }

  // The dealer checks for blackjack before the player acts.
  function peek(g) {
    if (score(g.dealer).total === 21 || isBlackjack(g.hands[0])) settle(g);
    else g.phase = 'play';
  }

  function legal(g) {
    const none = { hit: false, stand: false, double: false, split: false };
    if (g.phase !== 'play') return none;
    const h = g.hands[g.active], two = h.cards.length === 2, funds = g.bank >= h.bet;
    return {
      hit: true, stand: true, double: two && funds,
      split: two && funds && g.hands.length < MAX_HANDS && value(h.cards[0]) === value(h.cards[1])
    };
  }

  function act(g, move, rand = secureRandom) {
    if (!legal(g)[move]) return false;
    const h = g.hands[g.active];
    if (move === 'hit') {
      h.cards.push(draw(g, rand));
      if (score(h.cards).total >= 21) next(g);
    } else if (move === 'stand') {
      next(g);
    } else if (move === 'double') {
      g.bank -= h.bet; h.bet *= 2; h.doubled = true;
      h.cards.push(draw(g, rand));
      next(g);
    } else {
      g.bank -= h.bet;
      const aces = value(h.cards[0]) === 1;
      const other = { cards: [h.cards.pop()], bet: h.bet, split: true, doubled: false, result: null };
      h.split = true;
      g.hands.splice(g.active + 1, 0, other);
      h.cards.push(draw(g, rand));
      other.cards.push(draw(g, rand));
      if (aces) { g.active += 1; next(g); }
      else if (score(h.cards).total === 21) next(g);
    }
    return true;
  }

  function next(g) {
    g.active++;
    while (g.active < g.hands.length && score(g.hands[g.active].cards).total === 21) g.active++;
    if (g.active < g.hands.length) return;
    if (g.hands.every(h => score(h.cards).total > 21)) settle(g);
    else g.phase = 'dealer';
  }

  // One dealer step at a time, so the UI can pace the draw.
  function dealerStep(g, rand = secureRandom) {
    if (g.phase !== 'dealer') return false;
    if (score(g.dealer).total < 17) g.dealer.push(draw(g, rand));
    if (score(g.dealer).total >= 17) settle(g);
    return true;
  }

  function settle(g) {
    const d = score(g.dealer).total, dealerBJ = g.dealer.length === 2 && d === 21;
    let staked = g.insurance, paid = 0;
    if (g.insurance && dealerBJ) { g.insurancePaid = g.insurance * 3; paid += g.insurancePaid; }
    for (const h of g.hands) {
      const p = score(h.cards).total, bj = isBlackjack(h);
      staked += h.bet;
      if (p > 21) h.result = 'bust';
      else if (bj && !dealerBJ) { h.result = 'blackjack'; paid += h.bet * 2.5; }
      else if (dealerBJ && !bj) h.result = 'lose';
      else if (d > 21 || p > d) { h.result = 'win'; paid += h.bet * 2; }
      else if (p === d) { h.result = 'push'; paid += h.bet; }
      else h.result = 'lose';
    }
    g.bank += paid;
    g.net = paid - staked;
    g.phase = 'done';
  }

  // Basic strategy for exactly these rules.
  function advise(g) {
    const can = legal(g);
    if (!can.hit) return null;
    const cards = g.hands[g.active].cards;
    const up = value(g.dealer[0]) === 1 ? 11 : value(g.dealer[0]);
    const { total, soft } = score(cards), between = (a, b) => up >= a && up <= b;
    if (can.split) {
      const v = value(cards[0]);
      if (v === 1 || v === 8 || (v === 9 && between(2, 9) && up !== 7) || (v === 7 && between(2, 7)) ||
        (v === 6 && between(2, 6)) || (v === 4 && between(5, 6)) || ((v === 2 || v === 3) && between(2, 7))) return 'split';
    }
    if (soft) {
      if (total >= 19) return 'stand';
      const from = total >= 17 ? 3 : total >= 15 ? 4 : 5;
      if (between(from, 6) && can.double) return 'double';
      return total === 18 && up <= 8 ? 'stand' : 'hit';
    }
    if (total >= 17) return 'stand';
    if (total >= 13) return between(2, 6) ? 'stand' : 'hit';
    if (total === 12) return between(4, 6) ? 'stand' : 'hit';
    if (can.double && ((total === 11 && up <= 10) || (total === 10 && up <= 9) || (total === 9 && between(3, 6)))) return 'double';
    return 'hit';
  }

  const api = { newGame, deal, insure, act, dealerStep, legal, advise, score, isBlackjack, rank, suit, value, MIN_BET, START_BANK };
  if (typeof module === 'object') module.exports = api; else root.Blackjack = api;
})(globalThis);
