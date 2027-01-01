// The little picture on a room without a photo.
const PIC = { '☕': '/gifts/chai', '🎵': '/art/i_note', '🎮': '/art/nav_game', '🎤': '/art/i_mic', '💬': '/art/nav_chats', '🌙': '/art/i_moon', '🔥': '/art/i_flame', '🌈': '/art/i_rainbow', '🏏': '/art/i_cricket', '⚽': '/art/i_football', '📚': '/art/i_books', '🎬': '/art/i_clapper' };
export const RoomIcon = ({ e }) => (PIC[e] ? <img className="r-ic" src={`${PIC[e]}.webp`} alt="" draggable="false" /> : e);
