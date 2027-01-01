// The cartoon characters people can pick as their avatar. Saved as 'c:<id>'. Their pictures are made by scripts/render3d/avatars.py.
export const PEOPLE = [
  { id: 'meera', name: 'Meera', what: 'dreamer' }, { id: 'arjun', name: 'Arjun', what: 'runner' }, { id: 'panda', name: 'Bamboo', what: 'panda' }, { id: 'ella', name: 'Ella', what: 'singer' },
  { id: 'kabir', name: 'Kabir', what: 'music producer' }, { id: 'cat', name: 'Ginger', what: 'cat' }, { id: 'sana', name: 'Sana', what: 'poet' }, { id: 'leo', name: 'Leo', what: 'gamer' },
  { id: 'bunny', name: 'Coco', what: 'bunny' }, { id: 'zoya', name: 'Zoya', what: 'designer' }, { id: 'jay', name: 'Jay', what: 'street dancer' }, { id: 'tiger', name: 'Sheru', what: 'tiger' },
  { id: 'claire', name: 'Claire', what: 'photographer' }, { id: 'imran', name: 'Imran', what: 'storyteller' }, { id: 'penguin', name: 'Chilly', what: 'penguin' }, { id: 'malik', name: 'Malik', what: 'guitarist' },
  { id: 'bear', name: 'Bhalu', what: 'bear' }, { id: 'robot', name: 'Bolt', what: 'robot' },
  { id: 'nova', name: 'Nova', what: 'captain', premium: true }, { id: 'rayan', name: 'Rayan', what: 'prince', premium: true },
];
export const PREMIUM_AVATARS = PEOPLE.filter((p) => p.premium).map((p) => `c:${p.id}`);
/** Characters from the first version, and who stands in for them now. */
export const OLD_AVATARS = { miko: 'cat', popo: 'panda', luna: 'bunny', rusty: 'tiger', bolt: 'robot', zib: 'penguin', dev: 'kabir', tara: 'ella', froggo: 'bear', draco: 'rayan' };
