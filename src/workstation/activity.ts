import { useEffect, useState } from "react";

type Activity = { favorites: string[]; recent: string[] };
const ids = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item) => typeof item === "string").slice(0, 100)
    : [];
export function useActivity(space: string) {
  const key = "sonorama.activity." + space;
  const [data, update] = useState<Activity>(() => {
    try {
      const o = JSON.parse(localStorage.getItem(key) ?? "{}");
      return { favorites: ids(o.favorites), recent: ids(o.recent) };
    } catch {
      return { favorites: [], recent: [] };
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {}
  }, [data, key]);
  return {
    ...data,
    visit: (id: string) =>
      update((value) => ({
        ...value,
        recent: [id, ...value.recent.filter((other) => other !== id)].slice(
          0,
          50,
        ),
      })),
    toggle: (id: string) =>
      update((value) => ({
        ...value,
        favorites: value.favorites.includes(id)
          ? value.favorites.filter((i) => i !== id)
          : [id, ...value.favorites].slice(0, 100),
      })),
    clear: () => update((value) => ({ ...value, recent: [] })),
  };
}
