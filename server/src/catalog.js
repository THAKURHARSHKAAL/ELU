// Everything people can wear or use. Change names and prices here; the app reads them from the server.
// plans: how long it lasts (days, 0 = for good) and the price in diamonds. No plans = it can't be bought on its own.
const short = (week, month) => [{ days: 7, price: week }, { days: 30, price: month }];
const any = (week, month, keep) => [...short(week, month), { days: 0, price: keep }];

export const STORE = [
  { id: 'vip30', kind: 'vip', level: 1, name: 'VIP 1', plans: [{ days: 30, price: 600 }, { days: 90, price: 1700 }] },
  { id: 'vip2', kind: 'vip', level: 2, name: 'VIP 2', plans: [{ days: 30, price: 1500 }, { days: 90, price: 4200 }] },
  { id: 'vip3', kind: 'vip', level: 3, name: 'VIP 3', plans: [{ days: 30, price: 4000 }, { days: 90, price: 11000 }] },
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
