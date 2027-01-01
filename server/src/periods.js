// Days, weeks and months as people in India see them. Weeks start on Monday.
const IST = 5.5 * 36e5, DAY = 864e5;
export const WEEK = 7 * DAY;
export const dayStart = (now = Date.now()) => Math.floor((now + IST) / DAY) * DAY - IST;
export const weekStart = (now = Date.now()) => { const d = dayStart(now); return d - ((new Date(d + IST).getUTCDay() + 6) % 7) * DAY; };
export const monthStart = (now = Date.now()) => { const d = new Date(now + IST); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST; };
const nextMonth = (now) => monthStart(monthStart(now) + 32 * DAY);
/** When the running day, week or month began and when it ends. */
export const span = (period, now = Date.now()) => period === 'day' ? [dayStart(now), dayStart(now) + DAY] : period === 'month' ? [monthStart(now), nextMonth(now)] : [weekStart(now), weekStart(now) + WEEK];
