// Emojis that jump over a seat, and sounds people play for the room. The app and the server share these lists.
export const EMOJIS = [
  ['mimi', '/crew/mimi.webp', 'sway'], ['sunny', '/crew/sunny.webp', 'jump'], ['zed', '/crew/zed.webp', 'sway'],
  ['laugh', '😂', 'shake'], ['love', '😍', 'beat'], ['kiss', '😘', 'beat'], ['cool', '😎', 'sway'], ['wow', '😮', 'grow'], ['cry', '😭', 'shake'], ['angry', '😡', 'shake'], ['shy', '☺️', 'sway'], ['sleepy', '😴', 'sway'],
  ['think', '🤔', 'sway'], ['party', '🥳', 'jump'], ['clap', '👏', 'beat'], ['wave', '👋', 'sway'], ['namaste', '🙏', 'grow'], ['strong', '💪', 'grow'], ['heart', '❤️', 'beat'], ['fire', '🔥', 'jump'], ['rose', '🌹', 'grow'], ['bye', '🫡', 'grow'],
  ['dice', '🎲', 'spin', ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅']], ['hand', '✊', 'shake', ['✊', '✋', '✌️']], ['coin', '🪙', 'spin', ['👑', '🌸']], ['number', '🔢', 'grow', Array.from({ length: 10 }, (_, i) => String(i))],
].map(([id, pic, move, results]) => ({ id, pic, move, results }));
export const SOUNDS = [['clapping', 'Applause', '👏'], ['cheer', 'Cheer', '🎉'], ['laughing', 'Laughing', '😂'], ['drum', 'Drum roll', '🥁'], ['boo', 'Boo', '👎'], ['whistle', 'Whistle', '😙'], ['wowed', 'Surprise', '😲'], ['shy', 'Awkward', '🦗'], ['horn', 'Party horn', '📯'], ['dhol', 'Dhol', '🪘']].map(([id, name, icon]) => ({ id, name, icon }));
