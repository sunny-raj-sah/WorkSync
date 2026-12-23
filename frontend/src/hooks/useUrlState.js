import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Reads/writes filter state from the URL so it survives refresh and can be shared. */
export function useUrlState(defaults) {
  const [params, setParams] = useSearchParams();
  const values = useMemo(() => {
    const out = {};
    for (const k of Object.keys(defaults)) out[k] = params.get(k) ?? defaults[k];
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const set = useCallback((patch) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v === '' || v == null || v === defaults[k]) next.delete(k); else next.set(k, v);
      }
      return next;
    }, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setParams]);
  return [values, set];
}
