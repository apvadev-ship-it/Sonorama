import { useCallback, useEffect, useRef, useState } from "react";
import { churchApi, ChurchError, type Selection } from "./church-client";
import { canEdit, type ChurchView } from "./church-model";
import { cacheChurch, readChurchCache, deleteChurchCache } from "./storage";
import type { Desk, Service, Entry } from "./model";

export function useChurchWorkspace(selection: Selection) {
  const [view, setView] = useState<ChurchView>();
  const current = useRef<ChurchView>(undefined);
  const [state, setState] = useState<
    "loading" | "online" | "offline" | "ended"
  >("loading");
  const [error, setError] = useState("");
  const [retry, retryLoad] = useState(0);
  const generation = useRef(0);
  const cacheUntil = useRef(0);
  const { id, userId } = selection;

  const apply = useCallback(
    (updated: ChurchView) => {
      current.current = updated;
      setView(updated);
      setState("online");
      setError("");
      if (cacheUntil.current > Date.now())
        void cacheChurch(selection, updated, cacheUntil.current).catch(
          () => {},
        );
    },
    [id, userId],
  );

  useEffect(() => {
    let disposed = false,
      events: EventSource | undefined,
      busy = false,
      waiting = false;
    function end(reason: string) {
      events?.close();
      generation.current++;
      current.current = undefined;
      setView(undefined);
      setState("ended");
      setError(reason);
      cacheUntil.current = 0;
      void deleteChurchCache(selection).catch(() => {});
    }
    async function reload() {
      if (busy) {
        waiting = true;
        return;
      }
      busy = true;
      const ticket = generation.current;
      try {
        const account = await churchApi.account();
        if (disposed || ticket !== generation.current) return;
        if (account?.user.id !== userId) {
          end("Vuelve a iniciar sesión para abrir esta iglesia.");
          return;
        }
        if (!account.churches.some((c) => c.id === id)) {
          end("Tu acceso a esta iglesia terminó.");
          return;
        }
        const value = await churchApi.view(id);
        if (disposed || ticket !== generation.current) return;
        apply(value);
        if (!events || events.readyState === EventSource.CLOSED) {
          events = churchApi.events(id);
          events.addEventListener("refresh", reload);
          events.addEventListener("access-end", () =>
            end("Tu acceso a esta iglesia o tu sesión terminó."),
          );
          events.onerror = () => void reload();
        }
      } catch (e) {
        if (disposed || ticket !== generation.current) return;
        if (
          e instanceof ChurchError &&
          (e.status === 401 || e.status === 404 || e.status === 403)
        ) {
          end(e.message);
          return;
        }
        const cached = await readChurchCache(selection).catch(() => undefined);
        if (disposed || ticket !== generation.current) return;
        const recent = current.current;
        if (recent || cached) {
          const copy = recent || cached!.view;
          setView({ ...copy, desk: copy.offlineDesk, live: null });
          setState("offline");
          setError("");
        } else {
          setState("offline");
          setError(
            "Sin conexión. Abre tu espacio local o vuelve a intentar cuando haya red.",
          );
        }
      } finally {
        busy = false;
        if (waiting && !disposed) {
          waiting = false;
          void reload();
        }
      }
    }
    void readChurchCache(selection)
      .then((c) => {
        if (!disposed && c) cacheUntil.current = c.expires;
      })
      .catch(() => {});
    void reload();
    const restore = () => void reload();
    function focus() {
      if (document.visibilityState === "visible") restore();
    }
    window.addEventListener("online", restore);
    window.addEventListener("offline", restore);
    document.addEventListener("visibilitychange", focus);
    // A proxy can interrupt the event channel. Refresh periodically even when EventSource is reconnecting.
    const heartbeat = setInterval(() => {
      if (!events || events.readyState !== EventSource.OPEN) restore();
    }, 6500);
    return () => {
      disposed = true;
      generation.current++;
      clearInterval(heartbeat);
      events?.close();
      window.removeEventListener("online", restore);
      window.removeEventListener("offline", restore);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [id, userId, retry, apply]);

  async function change(request: () => Promise<ChurchView>) {
    if (state !== "online") throw Error("Conéctate para guardar este cambio.");
    const ticket = ++generation.current;
    const updated = await request();
    if (ticket === generation.current) apply(updated);
  }
  async function save(next: Desk) {
    if (state !== "online" || !view || !canEdit(view.church.role))
      throw Error("Conéctate con permisos de edición antes de guardar.");
    await change(() => churchApi.save(id, next));
  }
  async function mark(service: Service, entry: Entry) {
    await change(() =>
      churchApi.practice(id, service.id, entry.id, !entry.practiced),
    );
  }
  async function enableOffline() {
    if (state !== "online" || !current.current)
      throw Error("Conéctate antes de guardar una copia de la iglesia.");
    const expires = Date.now() + 48 * 60 * 60 * 1000;
    await cacheChurch(selection, current.current, expires);
    cacheUntil.current = expires;
  }
  const clearOffline = async () => {
    cacheUntil.current = 0;
    await deleteChurchCache(selection);
  };
  return {
    view,
    state,
    error,
    save,
    mark,
    enableOffline,
    clearOffline,
    retry: () => retryLoad((n) => n + 1),
    attendance: (serviceId: string, status: "Confirmado" | "No disponible") =>
      change(() => churchApi.attendance(id, serviceId, status)),
    cue: (serviceId: string, entryId: string, fragment: number) =>
      change(() => churchApi.cue(id, serviceId, entryId, fragment)),
    endLive: () => change(() => churchApi.endLive(id)),
  };
}
