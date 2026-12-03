// Versioned, validated snapshot. Storage failures must never prevent online use.
export const CACHE_KEY = 'boca:last-valid:v1';
export function validSnapshot(d, s) {
  return !!d && !!s && d.schemaVersion === 1 &&
    ['API-Football', 'ESPN (API no oficial)'].includes(d.source) &&
    [5,451].includes(d.teamId) && Number.isInteger(d.season) &&
    Number.isFinite(Date.parse(d.updatedAt)) &&
    Array.isArray(d.fixtures) && d.fixtures.length > 0 &&
    d.fixtures.every(f => f && typeof f.home === 'string' && typeof f.away === 'string' && typeof f.date === 'string') &&
    Array.isArray(d.competitions) && d.competitions.every(c => c && Array.isArray(c.tables)) &&
    typeof s.ok === 'boolean';
}
export function validChampion(c) {
  return !!c && typeof c.id === 'string' && typeof c.competition === 'string' && typeof c.confirmed === 'boolean';
}
export function readSnapshot(storage) {
  try {
    const value = JSON.parse(storage.getItem(CACHE_KEY) || 'null');
    return value && validSnapshot(value.data, value.status) ? value : null;
  } catch { return null; }
}
export function saveSnapshot(storage, value) {
  if (!validSnapshot(value.data, value.status)) return false;
  try {
    const previous = readSnapshot(storage);
    if (previous && Date.parse(previous.data.updatedAt) > Date.parse(value.data.updatedAt)) return false;
    storage.setItem(CACHE_KEY, JSON.stringify(value));
    return true;
  } catch { return false; }
}
