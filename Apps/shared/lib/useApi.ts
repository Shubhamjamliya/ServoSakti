import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/** GET `path` and keep { data, loading, error }. Pass a falsy path to skip. `reload()` refetches. */
export function useApi<T = any>(path: string | null | false | undefined) {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string }>({ data: null, loading: !!path, error: '' });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    api<T>(path)
      .then((data) => live && setState({ data, loading: false, error: '' }))
      .catch((e) => live && setState({ data: null, loading: false, error: e.message }));
    return () => { live = false; };
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
