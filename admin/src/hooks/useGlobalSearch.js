import { useCallback, useEffect, useRef, useState } from 'react';
import { loadSearchSources, searchGlobal } from '../utils/globalSearch';

const DEBOUNCE_MS = 300;

export function useGlobalSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const sourcesRef = useRef(null);
  const timerRef = useRef(null);

  const refreshSources = useCallback(async () => {
    sourcesRef.current = await loadSearchSources();
    return sourcesRef.current;
  }, []);

  useEffect(() => {
    refreshSources().catch(() => {
      sourcesRef.current = { students: [], teachers: [], courses: [] };
    });
  }, [refreshSources]);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    let active = true;
    const trimmed = query.trim();
    if (!trimmed) {
      Promise.resolve().then(() => {
        if (!active) return;
        setResults([]);
        setLoading(false);
      });
      return () => { active = false; };
    }

    Promise.resolve().then(() => {
      if (active) setLoading(true);
    });
    timerRef.current = setTimeout(async () => {
      try {
        const sources = sourcesRef.current || await refreshSources();
        const found = searchGlobal(trimmed, sources);
        if (active) setResults(found);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      active = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [query, refreshSources]);

  return {
    query,
    setQuery,
    results,
    loading,
    refreshSources,
  };
}
