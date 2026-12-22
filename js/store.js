// What the traveller adds on this device. Kept apart from the trip document, so a new version of the trip never erases it.
export const key = (tripId) => `trip-state:${tripId}`;
const EMPTY = { checks: {}, notes: {}, people: null, expenses: [], edits: { items: {}, places: [] } };

export function loadState(tripId) {
  try { return { ...structuredClone(EMPTY), ...JSON.parse(localStorage.getItem(key(tripId))) }; }
  catch { return structuredClone(EMPTY); }
}

// false when the browser refused to save (storage full or blocked)
export function saveState(tripId, state) {
  try { localStorage.setItem(key(tripId), JSON.stringify(state)); return true; }
  catch { return false; }
}

export function readCache(name) {
  try { return JSON.parse(localStorage.getItem(`cache:${name}`)); } catch { return null; }
}
export function writeCache(name, value) {
  try { localStorage.setItem(`cache:${name}`, JSON.stringify(value)); } catch { /* the app works without the cache */ }
}
