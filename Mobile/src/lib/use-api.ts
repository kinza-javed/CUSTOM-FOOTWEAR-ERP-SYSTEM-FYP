import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { api, errorText } from "./api";

interface Result<T> { path: string; data?: T; error: string | null }

/**
 * Fetch `path` whenever the screen gains focus; `reload()` refetches on demand.
 * Results are keyed by path, so a slow response for an old search never
 * overwrites the newer one.
 */
export function useApi<T>(path: string | null) {
  const [result, setResult] = useState<Result<T> | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      const data = await api.get<T>(path);
      setResult({ path, data, error: null });
    } catch (e) {
      setResult((prev) => ({ path, data: prev?.path === path ? prev.data : undefined, error: errorText(e) }));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const current = result?.path === path ? result : null;
  return { data: current?.data, error: current?.error ?? null, loading, reload: load };
}
