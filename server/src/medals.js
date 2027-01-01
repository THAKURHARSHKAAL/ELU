// The medals people can earn. Shared by the server and the app.
const steps = (tab, stat, name, how, icon, needs) => needs.map((need, i) => ({ id: `${stat}${i + 1}`, tab, stat, need, tier: i + 1, name, how, icon }));
export const BADGES = [
  ...steps('me', 'friends', 'Friendly', 'Friends', 'users', [1, 10, 50]), ...steps('me', 'fans', 'Loved', 'Followers', 'heart', [5, 50, 500]), ...steps('me', 'wealth', 'Generous', 'Wealth level', 'gift', [5, 20, 50]), ...steps('me', 'charm', 'Charming', 'Charm level', 'sparkles', [5, 20, 50]),
  ...steps('me', 'wins', 'Winner', 'Games won', 'trophy', [1, 20, 200]), ...steps('me', 'posts', 'Storyteller', 'Moments posted', 'pen', [1, 20, 100]), ...steps('me', 'days', 'Always here', 'Daily coins claimed', 'calendar', [3, 30, 100]), ...steps('me', 'invited', 'Bringer of friends', 'Friends invited', 'userplus', [1, 5, 20]),
  ...steps('me', 'cp', 'In love', 'Days with your CP', 'hearts', [1]), ...steps('me', 'vip', 'VIP member', 'VIP level', 'crown', [1]), ...steps('me', 'svip', 'SVIP member', 'SVIP level', 'gem', [1]), ...steps('me', 'verified', 'Verified', 'Verified badge', 'check', [1]),
  ...steps('room', 'members', 'Room builder', 'Members in your rooms', 'house', [5, 50, 500]), ...steps('room', 'roomgifts', 'Golden room', 'Diamonds gifted in your rooms', 'gem', [1000, 20000, 200000]), ...steps('room', 'guests', 'Good host', 'Guests in your rooms', 'mic', [10, 100, 1000]), ...steps('room', 'parties', 'Party maker', 'Fans of your events', 'party', [1, 20, 200]),
];
