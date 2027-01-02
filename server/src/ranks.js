// Levels that come from taking part (gifts sent and received) and from coins bought. Pure numbers, no database.
/** 100 coins for level 2, 400 for level 3, 900 for level 4 and so on, up to 100. */
export const levelOf = (coins) => Math.min(100, 1 + Math.floor(Math.sqrt(Math.max(0, coins) / 100)));
export const levelAt = (level) => 100 * (level - 1) ** 2;
/** SVIP comes from all the coins someone ever bought. It stays for good; only a refund takes it back. */
export const SVIP = [1000, 5000, 15000, 40000, 100000, 250000];
export const svipOf = (coins) => SVIP.filter((x) => coins >= x).length;
/** A family's level, from every coin its members gifted since they joined. Each level has room for 20 more people. */
export const familyLevel = (coins) => Math.min(10, 1 + Math.floor(Math.sqrt(Math.max(0, coins) / 2000)));
export const familyRoom = (level) => 80 + 20 * level;
