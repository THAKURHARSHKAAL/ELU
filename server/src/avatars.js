// The people you can pick as your avatar. Saved as 'c:<id>'. Pictures and 3D models are made by scripts/people.
export const PEOPLE = [
  { id: 'meera', name: 'Meera', what: 'designer', g: 'f' }, { id: 'arjun', name: 'Arjun', what: 'runner', g: 'm' },
  { id: 'sana', name: 'Sana', what: 'poet', g: 'f' }, { id: 'kabir', name: 'Kabir', what: 'music producer', g: 'm' },
  { id: 'zoya', name: 'Zoya', what: 'founder', g: 'f' }, { id: 'imran', name: 'Imran', what: 'storyteller', g: 'm' },
  { id: 'claire', name: 'Claire', what: 'photographer', g: 'f' }, { id: 'jay', name: 'Jay', what: 'street dancer', g: 'm' },
  { id: 'ella', name: 'Ella', what: 'singer', g: 'f' }, { id: 'malik', name: 'Malik', what: 'guitarist', g: 'm' },
  { id: 'leo', name: 'Leo', what: 'gamer', g: 'm' },
  { id: 'nova', name: 'Nova', what: 'captain', g: 'f', premium: true }, { id: 'rayan', name: 'Rayan', what: 'show host', g: 'm', premium: true },
];
export const PREMIUM_AVATARS = PEOPLE.filter((p) => p.premium).map((p) => `c:${p.id}`);
/** Who each cartoon character became. Nova stayed Nova. */
export const OLD_AVATARS = { miko: 'meera', popo: 'arjun', luna: 'claire', rusty: 'leo', bolt: 'jay', zib: 'malik', dev: 'kabir', tara: 'ella', froggo: 'imran', draco: 'rayan' };
