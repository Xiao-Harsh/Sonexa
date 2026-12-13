export const getSearchHistory = (): string[] => {
  try {
    const history = localStorage.getItem('sonexa_search_history');
    const entries = history ? JSON.parse(history) : [];
    return Array.isArray(entries) ? entries.filter(item => typeof item === 'string').slice(0, 5) : [];
  } catch (e) {
    console.error('Failed to read search history', e);
    return [];
  }
};

export const saveSearchQuery = (query: string) => {
  if (!query || !query.trim()) return;
  const trimmed = query.trim();
  try {
    const history = getSearchHistory();
    // Remove query if already exists to move it to the front
    const filtered = history.filter((q) => q.toLowerCase() !== trimmed.toLowerCase());
    const updated = [trimmed, ...filtered].slice(0, 5); // Store last 5 items
    localStorage.setItem('sonexa_search_history', JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save search history', e);
  }
};

export const clearSearchHistory = () => {
  try {
    localStorage.removeItem('sonexa_search_history');
  } catch (e) {
    console.error('Failed to clear search history', e);
  }
};

export function removeSearchQuery(query: string) {
  const entries = getSearchHistory().filter(item => item !== query);
  try {
    localStorage.setItem('sonexa_search_history', JSON.stringify(entries));
  } catch { /* Keep the in-memory list usable. */ }
  return entries;
}
