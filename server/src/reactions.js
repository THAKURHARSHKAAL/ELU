// Emojis that jump over a seat, and sounds people play for the room. The app and the server share these lists.
export const EMOJIS = [
  ['mimi', '/crew/mimi.webp', 'sway'], ['sunny', '/crew/sunny.webp', 'jump'], ['zed', '/crew/zed.webp', 'sway'],
  ['laugh', '😂', 'shake'], ['love', '😍', 'beat'], ['kiss', '😘', 'beat'], ['cool', '😎', 'sway'], ['wow', '😮', 'grow'], ['cry', '😭', 'shake'], ['angry', '😡', 'shake'], ['shy', '☺️', 'sway'], ['sleepy', '😴', 'sway'],
  ['think', '🤔', 'sway'], ['party', '🥳', 'jump'], ['clap', '👏', 'beat'], ['wave', '👋', 'sway'], ['namaste', '🙏', 'grow'], ['strong', '💪', 'grow'], ['heart', '❤️', 'beat'], ['fire', '🔥', 'jump'], ['rose', '🌹', 'grow'], ['bye', '🫡', 'grow'],
  ['dice', '🎲', 'spin', ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅']], ['hand', '✊', 'shake', ['✊', '✋', '✌️']], ['coin', '🪙', 'spin', ['👑', '🌸']], ['number', '🔢', 'grow', Array.from({ length: 10 }, (_, i) => String(i))],
].map(([id, pic, move, results]) => ({ id, pic, move, results }));
// Packs from the store. Everyone sees them; only people who have the pack can send them.
for (const [id, pic, move] of [['panda', '/c/panda.webp', 'sway'], ['cat', '/c/cat.webp', 'jump'], ['bear', '/c/bear.webp', 'beat'], ['bunny', '/c/bunny.webp', 'jump'], ['tiger', '/c/tiger.webp', 'shake'], ['penguin', '/c/penguin.webp', 'sway'], ['robot', '/c/robot.webp', 'grow']]) EMOJIS.push({ id, pic, move, pack: 'emoji-zoo' });
for (const [id, pic, move] of [['rofl', '🤣', 'shake'], ['plead', '🥺', 'grow'], ['mindblown', '🤯', 'grow'], ['freeze', '🥶', 'shake'], ['silly', '🤪', 'sway'], ['angel', '😇', 'jump'], ['ghost', '👻', 'jump'], ['money', '🤑', 'beat']]) EMOJIS.push({ id, pic, move, pack: 'emoji-mood' });
export const SOUNDS = [['clapping', 'Applause', '👏'], ['cheer', 'Cheer', '🎉'], ['laughing', 'Laughing', '😂'], ['drum', 'Drum roll', '🥁'], ['boo', 'Boo', '👎'], ['whistle', 'Whistle', '😙'], ['wowed', 'Surprise', '😲'], ['shy', 'Awkward', '🦗'], ['horn', 'Party horn', '📯'], ['dhol', 'Dhol', '🪘']].map(([id, name, icon]) => ({ id, name, icon }));
