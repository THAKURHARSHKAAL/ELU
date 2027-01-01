// Everything people can wear or use. Change names and prices here; the app reads them from the server.
// plans: how long it lasts (days, 0 = for good) and the price in diamonds. No plans = it can't be bought on its own.
const short = (week, month) => [{ days: 7, price: week }, { days: 30, price: month }];
const any = (week, month, keep) => [...short(week, month), { days: 0, price: keep }];

export const STORE = [
  { id: 'vip30', kind: 'vip', level: 1, name: 'VIP 1', plans: [{ days: 30, price: 600 }, { days: 90, price: 1700 }] },
  { id: 'vip2', kind: 'vip', level: 2, name: 'VIP 2', plans: [{ days: 30, price: 1500 }, { days: 90, price: 4200 }] },
  { id: 'vip3', kind: 'vip', level: 3, name: 'VIP 3', plans: [{ days: 30, price: 4000 }, { days: 90, price: 11000 }] },
  { id: 'vip4', kind: 'vip', level: 4, name: 'VIP 4', plans: [{ days: 30, price: 8000 }, { days: 90, price: 22000 }] },
  { id: 'vip5', kind: 'vip', level: 5, name: 'VIP 5', plans: [{ days: 30, price: 15000 }, { days: 90, price: 42000 }] },
  { id: 'verified30', kind: 'verified', name: 'Verified badge', plans: [{ days: 30, price: 900 }] },

  { id: 'frame-mint', kind: 'frame', name: 'Mint ring', plans: [{ days: 0, price: 80 }] },
  { id: 'frame-sunset', kind: 'frame', name: 'Sunset ring', plans: [{ days: 0, price: 150 }] },
  { id: 'frame-gold', kind: 'frame', name: 'Gold ring', plans: [{ days: 0, price: 400 }] },
  { id: 'frame-aurora', kind: 'frame', name: 'Aurora ring', plans: [{ days: 0, price: 900 }] },
  { id: 'frame-petal', kind: 'frame', name: 'Petal garden', plans: any(60, 200, 500) },
  { id: 'frame-wave', kind: 'frame', name: 'Deep wave', plans: any(60, 200, 500) },
  { id: 'frame-ember', kind: 'frame', name: 'Ember', plans: any(90, 300, 750) },
  { id: 'frame-star', kind: 'frame', name: 'Starlight', plans: any(120, 400, 1000) },
  { id: 'frame-vip1', kind: 'frame', name: 'Silver crest', vip: 1 },
  { id: 'frame-vip2', kind: 'frame', name: 'Royal crest', vip: 2 },
  { id: 'frame-vip3', kind: 'frame', name: 'Nova crest', vip: 3 },
  { id: 'frame-pass', kind: 'frame', name: 'Season ring', pass: true },

  { id: 'entry-comet', kind: 'entry', name: 'Comet trail', line: 'arrives on a comet', plans: short(90, 300) },
  { id: 'entry-petals', kind: 'entry', name: 'Petal rain', line: 'walks in with the petals', plans: short(90, 300) },
  { id: 'entry-popo', kind: 'entry', name: 'Street parade', line: 'joins the parade', plans: short(120, 400) },
  { id: 'entry-draco', kind: 'entry', name: 'Red carpet', line: 'walks the red carpet', plans: short(200, 700) },
  { id: 'entry-regal', kind: 'entry', name: 'Royal march', line: 'is here. Make way', vip: 2 },
  { id: 'entry-nova', kind: 'entry', name: 'Captain’s arrival', line: 'lands with Captain Nova', vip: 3 },
  { id: 'entry-disco', kind: 'entry', name: 'Dance floor', line: 'starts the party', pass: true },

  { id: 'bubble-candy', kind: 'bubble', name: 'Candy', plans: short(40, 120) },
  { id: 'bubble-ocean', kind: 'bubble', name: 'Lagoon', plans: short(40, 120) },
  { id: 'bubble-leaf', kind: 'bubble', name: 'Garden', plans: short(40, 120) },
  { id: 'bubble-neon', kind: 'bubble', name: 'Neon', plans: short(60, 180) },
  { id: 'bubble-gold', kind: 'bubble', name: 'Gold leaf', vip: 2 },
  { id: 'bubble-star', kind: 'bubble', name: 'Night sky', pass: true },

  { id: 'theme-aurora', kind: 'theme', name: 'Aurora', plans: short(100, 350), vip: 3 },
  { id: 'theme-galaxy', kind: 'theme', name: 'Galaxy', plans: short(100, 350), vip: 3 },
  { id: 'theme-sakura', kind: 'theme', name: 'Blossom', plans: short(100, 350), vip: 3 },

  { id: 'wall-lake', kind: 'wall', name: 'Mountain lake', plans: any(60, 200, 600) },
  { id: 'wall-desert', kind: 'wall', name: 'Desert sunset', plans: any(60, 200, 600) },
  { id: 'wall-rose', kind: 'wall', name: 'Sweet hearts', plans: any(80, 280, 800) },
  { id: 'wall-stage', kind: 'wall', name: 'Neon stage', plans: any(100, 350, 1000) },
  { id: 'wall-galaxy', kind: 'wall', name: 'Deep space', plans: any(100, 350, 1000), vip: 2 },
  { id: 'wall-palace', kind: 'wall', name: 'Moonlight palace', plans: any(150, 500, 1500), vip: 3 },

  { id: 'seat-sofa', kind: 'seat', name: 'Mint sofa', plans: any(50, 160, 480) },
  { id: 'seat-bloom', kind: 'seat', name: 'Flower chair', plans: any(80, 260, 780) },
  { id: 'seat-heart', kind: 'seat', name: 'Love seat', plans: any(80, 260, 780) },
  { id: 'seat-neon', kind: 'seat', name: 'Gamer chair', plans: any(100, 320, 960) },
  { id: 'seat-crystal', kind: 'seat', name: 'Crystal seat', plans: any(120, 400, 1200), vip: 2 },
  { id: 'seat-throne', kind: 'seat', name: 'Royal throne', plans: any(150, 500, 1500), vip: 3 },
];

// ---- Things with two colours and an ornament, like the ones the team adds in the admin panel. ----
const look = (a, b, orn, icon) => ({ a, b, ...(orn && { orn }), ...(icon && { icon }) });
STORE.push(
  { id: 'frame-vip4', kind: 'frame', name: 'Ruby crest', vip: 4, look: look('#ff5a6e', '#8a1030', 'wings') },
  { id: 'frame-vip5', kind: 'frame', name: 'Diamond crest', vip: 5, look: look('#8be9ff', '#5b4bff', 'royal') },
  { id: 'entry-vip4', kind: 'entry', name: 'Ruby arrival', line: 'arrives in ruby light', vip: 4, look: look('#a3122f', '#ff7b6b', '', '🦁') },
  { id: 'entry-vip5', kind: 'entry', name: 'Diamond arrival', line: 'arrives like a star', vip: 5, look: look('#2b1f9e', '#35c6ff', '', '🐉') },
  { id: 'bubble-vip4', kind: 'bubble', name: 'Ruby', vip: 4, look: look('#c2183f', '#ff7a6b') },
  { id: 'bubble-vip5', kind: 'bubble', name: 'Diamond', vip: 5, look: look('#4a3df0', '#37c9ff') },
  { id: 'frame-heart', kind: 'frame', name: 'Sweetheart', plans: any(90, 300, 750), look: look('#ff8fb8', '#e8327f', 'hearts') },
  { id: 'frame-angel', kind: 'frame', name: 'Angel wings', plans: any(150, 500, 1250), look: look('#ffffff', '#9cc9ff', 'wings') },

  { id: 'ring-mint', kind: 'ring', name: 'Mint wave', plans: short(40, 130), look: look('#62e6cf', '#1f9fe0') },
  { id: 'ring-love', kind: 'ring', name: 'Love beat', plans: short(50, 160), look: look('#ff9cc4', '#e8327f') },
  { id: 'ring-sun', kind: 'ring', name: 'Sunshine', plans: short(50, 160), look: look('#ffe27a', '#ff8a1f') },
  { id: 'ring-storm', kind: 'ring', name: 'Purple storm', plans: short(80, 260), look: look('#c6a6ff', '#5a35d6') },

  { id: 'page-sky', kind: 'page', name: 'Clear sky', plans: any(60, 200, 500), look: look('#9be3ff', '#3a8fe6', '', '☁️') },
  { id: 'page-love', kind: 'page', name: 'Falling hearts', plans: any(80, 260, 650), look: look('#ffc2da', '#e8609c', '', '💗') },
  { id: 'page-night', kind: 'page', name: 'Starry night', plans: any(80, 260, 650), look: look('#1c2358', '#7a4fe0', '', '✨') },
  { id: 'page-gold', kind: 'page', name: 'Golden hour', plans: any(120, 400, 1000), look: look('#ffe08a', '#e08a1f', '', '👑'), vip: 3 },

  { id: 'card-rose', kind: 'card', name: 'Rose promise', plans: any(80, 260, 650), look: look('#ff8fa8', '#b3123f', '', '🌹') },
  { id: 'card-moon', kind: 'card', name: 'Moonlight', plans: any(80, 260, 650), look: look('#5661d8', '#1b1f55', '', '🌙') },
  { id: 'card-swan', kind: 'card', name: 'Two swans', plans: any(120, 400, 1000), look: look('#a5efe0', '#3fa9e0', '', '🦢') },

  { id: 'box-mint', kind: 'box', name: 'Mint box', plans: short(40, 130), look: look('#20b8a4', '#8ef2df') },
  { id: 'box-royal', kind: 'box', name: 'Royal box', plans: short(60, 200), look: look('#5a35d6', '#ffd24a') },
  { id: 'box-night', kind: 'box', name: 'Midnight box', plans: short(60, 200), look: look('#1d2547', '#62e6cf') },

  { id: 'emoji-zoo', kind: 'emoji', name: 'ELU friends', plans: any(60, 200, 500) },
  { id: 'emoji-mood', kind: 'emoji', name: 'Big moods', plans: any(40, 130, 320), vip: 3 },

  { id: 'set-petal', kind: 'set', name: 'Petal set', items: ['frame-petal', 'entry-petals', 'bubble-candy'], plans: short(150, 500) },
  { id: 'set-comet', kind: 'set', name: 'Comet set', items: ['frame-star', 'entry-comet', 'bubble-neon'], plans: short(210, 700) },
  { id: 'set-love', kind: 'set', name: 'Love set', items: ['frame-heart', 'ring-love', 'page-love', 'card-rose'], plans: short(240, 780) },

  // Name plates, from levels and memberships only.
  { id: 'plate-heart', kind: 'plate', name: 'Kind heart', wealth: 5, look: look('#ff8fb8', '#e8327f', '', '💝') },
  { id: 'plate-idol', kind: 'plate', name: 'Room idol', charm: 5, look: look('#a08cf0', '#5a35d6', '', '🎤') },
  { id: 'plate-vip', kind: 'plate', name: 'VIP guest', vip: 1, look: look('#f3c65a', '#a8710c', '', '👑') },
  { id: 'plate-svip', kind: 'plate', name: 'SVIP legend', svip: 1, look: look('#1b1f55', '#d1427f', '', '💎') },
  { id: 'plate-giver', kind: 'plate', name: 'Great giver', wealth: 25, look: look('#ff9a3c', '#c2183f', '', '🔥') },
  { id: 'plate-star', kind: 'plate', name: 'Superstar', charm: 25, look: look('#37c9ff', '#4a3df0', '', '🌟') },
);
// What the week's three best couples wear for seven days, and what the love journey brings. Never sold.
const LOVE = [['#ffe08a', '#e8327f', 'royal', '👑'], ['#dfeaf5', '#c25aa8', 'wings', '💞'], ['#ffc9a0', '#b8447c', 'laurel', '🌷']];
LOVE.forEach(([a, b, orn, icon], i) => { const n = i + 1, name = ['First love', 'Second love', 'Third love'][i]; STORE.push(
  { id: `frame-cp${n}`, kind: 'frame', name: `${name} frame`, cp: n, look: look(a, b, orn) }, { id: `entry-cp${n}`, kind: 'entry', name: `${name} entry`, line: 'walks in, in love', cp: n, look: look(b, a, '', icon) },
  { id: `plate-cp${n}`, kind: 'plate', name: `${name} plate`, cp: n, look: look(b, a, '', icon) }, { id: `card-cp${n}`, kind: 'card', name: `${name} card`, cp: n, look: look(a, b, '', icon) },
  ...(n < 3 ? [{ id: `ring-cp${n}`, kind: 'ring', name: `${name} mic ring`, cp: n, look: look(a, b) }] : []), ...(n === 1 ? [{ id: 'page-cp1', kind: 'page', name: `${name} page`, cp: 1, look: look(a, b, '', icon) }] : [])); });
STORE.push({ id: 'frame-castle', kind: 'frame', name: 'Love castle frame', cp: 9, look: look('#ffb3d6', '#8f3fd0', 'royal') });
/** Short numbers people can have as their ELU ID. */
for (const [price, list] of [[300, ['20261', '51015', '70809', '24680', '13579', '98989']], [600, ['12321', '45654', '78987', '10101', '50505', '90909']], [1500, ['11122', '33344', '55566', '77788', '12345', '67890']], [5000, ['11111', '55555', '77777', '99999']]]) for (const n of list) STORE.push({ id: `id-${n}`, kind: 'id', name: n, plans: [{ days: 30, price }, { days: 90, price: Math.round(price * 2.7) }] });
/** SVIP: every level has its own frame, entry and bubble; higher ones add a mic ring and a profile page. */
const S = [['#d6e3ee', '#7f96a8', 'laurel', '🦌'], ['#7ff0d6', '#1f7fe0', 'laurel', '🐬'], ['#ffd66b', '#c26a10', 'wings', '🦅'], ['#ff8a6b', '#b3123f', 'wings', '🦁'], ['#c6a6ff', '#5a35d6', 'royal', '🐲'], ['#ffe9a0', '#e8327f', 'royal', '🦄']];
S.forEach(([a, b, orn, icon], i) => { const n = i + 1; STORE.push(
  { id: `frame-svip${n}`, kind: 'frame', name: `SVIP ${n} frame`, svip: n, look: look(a, b, orn) }, { id: `entry-svip${n}`, kind: 'entry', name: `SVIP ${n} entry`, line: 'is here. Make way', svip: n, look: look(b, a, '', icon) }, { id: `bubble-svip${n}`, kind: 'bubble', name: `SVIP ${n} bubble`, svip: n, look: look(b, a) },
  ...(n > 1 ? [{ id: `ring-svip${n}`, kind: 'ring', name: `SVIP ${n} mic ring`, svip: n, look: look(a, b) }] : []), ...(n > 2 ? [{ id: `page-svip${n}`, kind: 'page', name: `SVIP ${n} page`, svip: n, look: look(a, b, '', icon) }] : [])); });
/** What each ten levels bring. Wealth grows with gifts you send, Charm with gifts you get. */
const STEPS = [[10, 'bubble'], [20, 'frame', 'laurel'], [30, 'entry'], [40, 'ring'], [50, 'frame', 'stars'], [60, 'page'], [70, 'frame', 'wings'], [80, 'entry'], [90, 'frame', 'royal']];
const TONE = { wealth: ['Wealth', ['#ffe08a', '#d98a12'], ['#8ef2df', '#178f9c'], ['#ff9a6b', '#b3123f'], '🦅'], charm: ['Charm', ['#ffc2da', '#e0528f'], ['#d9c8ff', '#6a4ddb'], ['#9be3ff', '#3353d6'], '🦋'] };
for (const [way, [word, ...t]] of Object.entries(TONE)) for (const [n, kind, orn] of STEPS) { const [a, b] = t[n < 40 ? 0 : n < 70 ? 1 : 2]; STORE.push({ id: `${kind}-${way[0]}${n}`, kind, name: `${word} ${n} ${{ bubble: 'bubble', frame: 'frame', entry: 'entry', ring: 'mic ring', page: 'page' }[kind]}`, ...(kind === 'entry' && { line: 'is here. Make way' }), [way]: n, look: look(a, b, orn, ['entry', 'page'].includes(kind) && t[3]) }); }

export const itemOf = (id) => STORE.find((x) => x.id === id);
export const PREMIUM_THEMES = STORE.filter((x) => x.kind === 'theme').map((x) => x.id.slice(6));

// ---- ELU Pass: one season each calendar month. Points come only from taking part, never from spending. ----
export const PASS = {
  price: 500, levels: 20, perLevel: 60,
  tasks: [
    { id: 'daily', name: 'Claim your daily coins', points: 20, times: 1 },
    { id: 'room', name: 'Join someone’s room', points: 10, times: 1 },
    { id: 'seat', name: 'Take a seat in a room', points: 10, times: 1 },
    { id: 'talk', name: 'Chat in a room', points: 5, times: 3 },
    { id: 'game', name: 'Finish a game', points: 15, times: 2 },
    { id: 'moment', name: 'Post a moment', points: 10, times: 1 },
  ],
  // Coins are free only, so the paid side never has them.
  free: { 1: { coins: 50 }, 3: { coins: 80 }, 5: { item: 'bubble-leaf', days: 7 }, 7: { coins: 100 }, 9: { coins: 120 }, 11: { item: 'frame-wave', days: 7 }, 13: { coins: 150 }, 15: { coins: 180 }, 17: { item: 'entry-petals', days: 7 }, 20: { coins: 300 } },
  plus: { 1: { item: 'bubble-star', days: 30 }, 4: { item: 'frame-petal', days: 30 }, 7: { item: 'entry-comet', days: 30 }, 10: { item: 'entry-disco', days: 30 }, 13: { item: 'theme-galaxy', days: 30 }, 16: { item: 'frame-star', days: 30 }, 20: { item: 'frame-pass', days: 0 } },
};

// ---- Couples. points = diamonds the two gave each other. Coins are the free kind. Nothing here is left to chance. ----
export const CP = {
  // The love journey: each of the two collects these once for every step they reach together.
  steps: [
    { at: 1000, coins: 500, item: 'card-rose', days: 7 }, { at: 5000, coins: 1500, item: 'ring-love', days: 15 }, { at: 20000, coins: 4000, item: 'page-love', days: 30 },
    { at: 60000, coins: 8000, item: 'entry-cp3', days: 30 }, { at: 150000, coins: 15000, item: 'frame-castle', days: 0 },
  ],
  // The best three couples of a week. Both get everything, by themselves, when the week ends.
  days: 7,
  week: [
    { coins: 18000, vip: 3, items: ['frame-cp1', 'entry-cp1', 'plate-cp1', 'card-cp1', 'ring-cp1', 'page-cp1'] },
    { coins: 10000, vip: 2, items: ['frame-cp2', 'entry-cp2', 'plate-cp2', 'card-cp2', 'ring-cp2'] },
    { coins: 4000, vip: 1, items: ['frame-cp3', 'entry-cp3', 'plate-cp3', 'card-cp3'] },
  ],
};
