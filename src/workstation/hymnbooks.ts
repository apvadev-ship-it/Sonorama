import { useEffect, useState } from "react";
import type { Score } from "./model";

export const hymnbookFiles = [
  "himnario-es.json",
  "himnario-1895.json",
  "worshipcommons-es.json",
] as const;
const cache = new Map<string, Promise<Score[]>>();

export function hymnbook(source: (typeof hymnbookFiles)[number]) {
  const cached = cache.get(source);
  if (cached) return cached;
  const loading = fetch("./catalogo/" + source)
    .then(async (response) => {
      if (!response.ok) throw Error("No se pudo cargar el cancionero.");
      return (await response.json()) as Score[];
    })
    .catch((error) => {
      cache.delete(source);
      throw error;
    });
  cache.set(source, loading);
  return loading;
}

export function useHymnbooks(enabled: boolean) {
  const [books, setBooks] = useState<Score[]>([]);
  const [loading, setLoading] = useState(true);
  const [partial, setPartial] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void Promise.allSettled(hymnbookFiles.map(hymnbook)).then((results) => {
      if (!active) return;
      setBooks(
        results.flatMap((result) =>
          result.status === "fulfilled" ? result.value : [],
        ),
      );
      setPartial(results.some((result) => result.status === "rejected"));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [enabled]);
  return { books, loading, partial };
}
