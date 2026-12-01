import { useCallback, useEffect, useState } from 'react';
import { HISTORY_LIMIT, KEYS, readJSON, sanitizeHistory, writeJSON } from '../lib/storage';
import type { HistoryEntry } from '../lib/types';

export function useHistory() {
  const [history, setHistory] = useState<HistoryEntry[]>(() => sanitizeHistory(readJSON(KEYS.history)));

  useEffect(() => writeJSON(KEYS.history, history), [history]);

  const add = useCallback(
    (entry: HistoryEntry) => setHistory((h) => [entry, ...h.filter((e) => e.id !== entry.id)].slice(0, HISTORY_LIMIT)),
    [],
  );
  const remove = useCallback((id: string) => setHistory((h) => h.filter((e) => e.id !== id)), []);
  const clear = useCallback(() => setHistory([]), []);

  return { history, add, remove, clear };
}
