import all from 'all-the-cities';

const regions = new Intl.DisplayNames(['en'], { type: 'region' });
export const countryName = (code) => { try { return regions.of(code); } catch { return code; } };
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const cities = all
  .filter((c) => c.featureCode !== 'PPLX' && c.population >= 1000)
  .sort((a, b) => b.population - a.population)
  .map((c) => ({
    id: c.cityId, name: c.name, country: c.country, population: c.population,
    lat: c.loc.coordinates[1], lon: c.loc.coordinates[0], key: plain(c.name),
  }));
const byId = new Map(cities.map((c) => [c.id, c]));

const view = (c) => ({ id: c.id, name: c.name, country: c.country, countryName: countryName(c.country) });
export const cityById = (id) => byId.get(Number(id));

export function searchCities(q, limit = 8) {
  const key = plain(String(q).trim());
  if (key.length < 2) return [];
  const out = [];
  for (const c of cities) { // biggest first
    if (c.key.startsWith(key)) out.push(view(c));
    if (out.length === limit) break;
  }
  return out;
}

export function nearestCity(lat, lon) {
  let best, bestKm = Infinity;
  for (const c of cities) {
    if (c.population < 15000) break;
    const d = distanceKm(lat, lon, c.lat, c.lon);
    if (d < bestKm) { best = c; bestKm = d; }
  }
  return view(best);
}

const rad = (d) => (d * Math.PI) / 180;
export function distanceKm(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some((v) => v == null)) return null;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}
export function bearing(lat1, lon1, lat2, lon2) {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2))
    - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
