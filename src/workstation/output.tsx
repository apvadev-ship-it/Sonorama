import React, { useEffect, useRef, useState } from "react";
import {
  projectionDefaults,
  projectionState,
  projectionStyle,
  type Frame,
  type ProjectionState,
  type ProjectionStyle,
} from "./projection-model";
export type { Frame } from "./projection-model";
const storageKey = "sonorama.projection.style";
const api = "/api/church/projection";
const retryMessage = "La salida web perdió la conexión. Reintentando…";
const serverMessage =
  "Esta vista previa no tiene el servidor de proyección. Abre la edición web de Sonorama con su servidor para crear el enlace de OBS.";
type Room = { id: string; writer: string; reader: string };

export function useOutput(church?: string) {
  const win = useRef<Window | null>(null);
  const room = useRef<Room>(null);
  const queue = useRef(Promise.resolve());
  const revision = useRef(0);
  const retry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [active, setActive] = useState(false);
  const [blank, setBlank] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [, setFrame] = useState<Frame>();
  const [style, setStyle] = useState(() => {
    try {
      return projectionStyle(
        JSON.parse(localStorage.getItem(storageKey) || "null"),
      );
    } catch {
      return projectionDefaults;
    }
  });
  const current = useRef<ProjectionState>({
    frame: { lines: [] },
    blank: false,
    style,
  });
  function clearRoom() {
    const channel = room.current;
    room.current = null;
    clearTimeout(retry.current);
    setLink("");
    setActive(Boolean(win.current && !win.current.closed));
    return channel;
  }
  function send() {
    const state = current.current;
    win.current?.postMessage(
      { kind: "sonorama.output", state },
      location.origin,
    );
    const channel = room.current;
    clearTimeout(retry.current);
    if (channel) {
      const next = ++revision.current;
      queue.current = queue.current.then(async () => {
        if (room.current !== channel || next !== revision.current) return;
        try {
          const res = await fetch(api + "/" + channel.id, {
            method: "PUT",
            signal: AbortSignal.timeout(6000),
            headers: {
              Authorization: "Bearer " + channel.writer,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(state),
          });
          if (room.current !== channel) return;
          if ([401, 403, 404, 405].includes(res.status)) {
            clearRoom();
            const details = await res.json().catch(() => null);
            if (room.current) return;
            setError(
              res.status === 401 || res.status === 403
                ? details?.error ||
                    "Tu sesión ya no puede controlar la salida web."
                : "El enlace anterior se cerró. Crea un enlace nuevo para OBS y pantallas.",
            );
            return;
          }
          if (
            res.status >= 400 &&
            res.status < 500 &&
            res.status !== 408 &&
            res.status !== 429
          ) {
            const details = await res.json().catch(() => null);
            if (room.current === channel)
              setError(
                details?.error ||
                  "Revisa el contenido antes de volver a proyectarlo.",
              );
            return;
          }
          if (res.status !== 204) throw Error();
          setError((message) => (message === retryMessage ? "" : message));
        } catch {
          if (room.current !== channel || next !== revision.current) return;
          setError(retryMessage);
          retry.current = setTimeout(send, 1500);
        }
      });
    }
  }
  function close() {
    win.current?.close();
    win.current = null;
    const channel = clearRoom();
    if (channel)
      void fetch(api + "/" + channel.id, {
        method: "DELETE",
        headers: { Authorization: "Bearer " + channel.writer },
        keepalive: true,
      }).catch(() => {});
    setError("");
  }
  useEffect(() => {
    const ready = (e: MessageEvent) => {
      if (
        e.origin === location.origin &&
        e.source === win.current &&
        e.data?.kind === "sonorama.ready"
      )
        send();
    };
    window.addEventListener("message", ready);
    const timer = setInterval(() => {
      if (win.current?.closed) {
        win.current = null;
        setActive(Boolean(room.current));
      }
    }, 600);
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("message", ready);
      window.removeEventListener("pagehide", close);
      clearInterval(timer);
      close();
    };
  }, []);
  function saveStyle(next: ProjectionStyle) {
    const selected = projectionStyle(next);
    current.current = { ...current.current, style: selected };
    setStyle(selected);
    try {
      localStorage.setItem(storageKey, JSON.stringify(selected));
    } catch {}
  }
  function configure(next: ProjectionStyle) {
    saveStyle(next);
    send();
  }
  async function connect() {
    try {
      if (room.current) return;
      const res = await fetch(api, {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ church }),
      });
      const payload = await res.json().catch(() => null);
      if (res.status === 404 || res.status === 405 || (res.ok && !payload))
        throw Error(serverMessage);
      if (!res.ok)
        throw Error(
          payload?.error ||
            "El servidor no pudo abrir la salida web. Intenta de nuevo.",
        );
      if (
        res.status !== 201 ||
        ![payload?.id, payload?.reader, payload?.writer].every(
          (token) => typeof token === "string" && /^[\w-]{32}$/.test(token),
        )
      )
        throw Error(serverMessage);
      const channel: Room = payload;
      room.current = channel;
      const url = new URL(location.pathname, location.origin);
      url.search = "salida=obs";
      url.hash = new URLSearchParams({
        canal: channel.id,
        clave: channel.reader,
      }).toString();
      setLink(url.href);
      setActive(true);
      setError("");
      send();
    } catch (e) {
      setError(
        e instanceof TypeError || (e as Error).name === "TimeoutError"
          ? "No se pudo conectar con el servidor de proyección. Comprueba que Sonorama esté abierto y vuelve a intentar."
          : (e as Error).message,
      );
    }
  }
  function openScreen() {
    if (!win.current || win.current.closed)
      win.current = window.open(
        "?salida=publico",
        "sonorama_congregacion",
        "popup,width=980,height=680",
      );
    if (!win.current) {
      setError("Permite abrir la ventana de proyección.");
      return;
    }
    setActive(true);
    setError("");
    send();
  }
  function show(frame: Frame, nextStyle?: ProjectionStyle) {
    const wasOpen = Boolean(
      room.current || (win.current && !win.current.closed),
    );
    if (nextStyle) saveStyle(nextStyle);
    current.current = {
      ...current.current,
      frame,
      blank: wasOpen && current.current.blank,
    };
    setBlank(current.current.blank);
    setFrame(frame);
    if (!wasOpen) openScreen();
    else send();
  }
  function prepareScreen() {
    if (room.current || (win.current && !win.current.closed)) return;
    const frame: Frame = { lines: [] };
    current.current = { ...current.current, frame, blank: false };
    setBlank(false);
    setFrame(frame);
    openScreen();
  }
  function blackout() {
    current.current = { ...current.current, blank: !current.current.blank };
    setBlank(current.current.blank);
    send();
  }
  return {
    show,
    openScreen,
    prepareScreen,
    close,
    blackout,
    active,
    blank,
    error,
    link,
    connect,
    style,
    configure,
    snapshot: () => current.current,
  };
}
const empty = () => projectionState(null);
export function ProjectionSurface({
  state,
  transparent = false,
  guides = false,
}: {
  state: ProjectionState;
  transparent?: boolean;
  guides?: boolean;
}) {
  const { frame, style, blank } = state;
  const content = useRef<HTMLDivElement>(null);
  const text = frame.lines.join("\n");
  useEffect(() => {
    if (
      blank ||
      style.transition === "none" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const element = content.current;
    if (!element?.animate) return;
    const transform =
      style.transition === "rise"
        ? "translateY(4%)"
        : style.transition === "zoom"
          ? "scale(.96)"
          : undefined;
    const animation = element.animate(
      [
        { opacity: 0, transform },
        { opacity: 1, transform: "none" },
      ],
      { duration: style.transitionMs, easing: "ease-out" },
    );
    return () => animation.cancel();
  }, [
    blank,
    text,
    frame.reference,
    frame.image,
    style.transition,
    style.transitionMs,
  ]);
  return (
    <div
      className={"projectionSurface position-" + style.position}
      style={{
        backgroundColor: transparent
          ? "transparent"
          : blank
            ? "#000"
            : style.background,
        backgroundImage:
          !transparent && !blank && style.image
            ? 'url("' + style.image + '")'
            : undefined,
        color: style.color,
        fontFamily: '"' + style.font + '", Arial, sans-serif',
        fontWeight: style.weight,
        lineHeight: style.lineHeight,
        textAlign: style.align as React.CSSProperties["textAlign"],
        padding: style.margin + "cqw",
        WebkitTextStroke: style.stroke / 19.2 + "cqw " + style.outline,
        textShadow: style.shadowBlur
          ? "0 2px " + style.shadowBlur / 19.2 + "cqw " + style.shadow
          : undefined,
        fontSize: style.size / 19.2 + "cqw",
      }}
    >
      {!blank && (
        <div
          ref={content}
          className={frame.image ? "projectionMedia" : "projectionText"}
        >
          {frame.image ? (
            <img
              className="projectionSlide"
              src={frame.image}
              alt=""
              style={{ objectFit: frame.imageFit ?? "contain" }}
            />
          ) : (
            <>
              {frame.lines.map((line, i) => (
                <div key={i}>{line}</div>
              ))}
              {frame.reference && <small>{frame.reference}</small>}
            </>
          )}
        </div>
      )}
      {guides && <div className="projectionGuides" aria-hidden="true" />}
    </div>
  );
}
export function Audience() {
  const [state, set] = useState(empty);
  const [fragment, setFragment] = useState(() => location.hash);
  const mode = new URLSearchParams(location.search).get("salida");
  const hash = new URLSearchParams(fragment.slice(1));
  const channel = hash.get("canal"),
    key = hash.get("clave");
  useEffect(() => {
    const update = () => {
      set(empty());
      setFragment(location.hash);
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    if (
      channel &&
      key &&
      /^[\w-]{32}$/.test(channel) &&
      /^[\w-]{32}$/.test(key)
    ) {
      let revision = "",
        active = true,
        timer: ReturnType<typeof setTimeout>,
        last = Date.now();
      const controller = new AbortController();
      async function poll() {
        try {
          const response = await fetch(
            api + "/" + channel + "?since=" + revision,
            {
              headers: { Authorization: "Bearer " + key },
              cache: "no-store",
              signal: controller.signal,
            },
          );
          if (response.status === 404) {
            if (active) set(empty());
            return;
          }
          if (!response.ok) throw Error();
          last = Date.now();
          if (response.status === 200) {
            const data = await response.json();
            revision = String(data.revision);
            if (active) set(projectionState(data.state));
          }
        } catch {
          if (active && Date.now() - last > 5000) {
            revision = "";
            set(empty());
          }
        }
        if (active) timer = setTimeout(poll, 400);
      }
      void poll();
      return () => {
        active = false;
        controller.abort();
        clearTimeout(timer);
      };
    }
    function listen(e: MessageEvent) {
      if (
        e.origin === location.origin &&
        e.source === window.opener &&
        e.data?.kind === "sonorama.output"
      )
        set(projectionState(e.data.state ?? { frame: e.data.frame }));
    }
    window.addEventListener("message", listen);
    window.opener?.postMessage({ kind: "sonorama.ready" }, location.origin);
    const timer = setInterval(() => {
      if (!window.opener || window.opener.closed) set(empty());
    }, 1500);
    return () => {
      window.removeEventListener("message", listen);
      clearInterval(timer);
    };
  }, [channel, key]);
  return (
    <main
      className={
        "audience projectionAudience" + (mode === "obs" ? " alpha" : "")
      }
      onDoubleClick={() =>
        document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen?.()
      }
    >
      <ProjectionSurface state={state} transparent={mode === "obs"} />
    </main>
  );
}
