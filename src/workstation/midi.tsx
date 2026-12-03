import React, { useEffect, useRef, useState } from "react";
export type PedalAction = "next" | "prev" | "down" | "up";
const actions: Record<PedalAction, string> = {
  next: "Siguiente canción",
  prev: "Canción anterior",
  down: "Página siguiente",
  up: "Página anterior",
};
export function midiTrigger(data: Uint8Array): string | null {
  const [status, key, value] = data,
    kind = status & 240;
  if (
    (kind === 144 && value > 0) ||
    (kind === 176 && value >= 64) ||
    kind === 192
  )
    return [status, key].join(".");
  return null;
}
let enabledAccess: MIDIAccess | undefined;
export function MidiPanel({
  onAction,
}: {
  onAction: (a: PedalAction) => void;
}) {
  const [access, setAccess] = useState<MIDIAccess>(enabledAccess),
    [message, setMessage] = useState(""),
    [selected, setSelected] = useState<PedalAction>("next"),
    [learning, setLearning] = useState(false),
    [ports, setPorts] = useState<string[]>([]);
  const map = useRef<Record<string, PedalAction>>({}),
    latest = useRef(onAction),
    learn = useRef<PedalAction | null>(null);
  latest.current = onAction;
  useEffect(() => {
    try {
      map.current = JSON.parse(localStorage.getItem("sonorama.pedals") || "{}");
    } catch {}
  }, []);
  useEffect(() => {
    if (!access) return;
    let connected: MIDIInput[] = [];
    const held = new Set<string>();
    const event = (e: MIDIMessageEvent) => {
      if (!e.data) return;
      const port = e.target as MIDIInput,
        data = e.data,
        kind = data[0] & 240;
      const id = port.id + ":" + (midiTrigger(data) || "");
      if (
        kind === 128 ||
        (kind === 144 && data[2] === 0) ||
        (kind === 176 && data[2] < 64)
      ) {
        held.delete(
          port.id +
            ":" +
            [kind === 128 ? data[0] + 16 : data[0], data[1]].join("."),
        );
        return;
      }
      if (!midiTrigger(data) || (kind !== 192 && held.has(id))) return;
      if (kind !== 192) held.add(id);
      if (learn.current) {
        map.current[id] = learn.current;
        setMessage("Asignado a " + actions[learn.current] + ".");
        learn.current = null;
        setLearning(false);
        try {
          localStorage.setItem("sonorama.pedals", JSON.stringify(map.current));
        } catch {
          setMessage("Asignación activa solo en esta sesión.");
        }
      } else {
        setMessage((port.name || "MIDI") + " · " + Array.from(data).join(" "));
        if (map.current[id]) latest.current(map.current[id]);
      }
    };
    function connect() {
      connected.forEach((p) => p.removeEventListener("midimessage", event));
      connected = Array.from(access!.inputs.values()).filter(
        (p) => p.state === "connected",
      );
      connected.forEach((p) => p.addEventListener("midimessage", event));
      setPorts(connected.map((p) => p.name || "Entrada MIDI"));
      held.clear();
    }
    connect();
    access.addEventListener("statechange", connect);
    return () => {
      access.removeEventListener("statechange", connect);
      connected.forEach((p) => p.removeEventListener("midimessage", event));
    };
  }, [access]);
  if (!navigator.requestMIDIAccess)
    return (
      <p>
        Este navegador admite navegación de página mediante teclado o pedal de
        teclado.
      </p>
    );
  return (
    <div className="tool">
      <h3>Pedal y controlador MIDI</h3>
      {!access ? (
        <button
          onClick={async () => {
            try {
              enabledAccess = await navigator.requestMIDIAccess({
                sysex: false,
              });
              setAccess(enabledAccess);
            } catch {
              setMessage(
                "Permite el acceso MIDI y comprueba la conexión del dispositivo.",
              );
            }
          }}
        >
          Conectar controlador MIDI
        </button>
      ) : (
        <>
          <p>
            {ports.join(", ") || "Conecta una entrada MIDI al dispositivo."}
          </p>
          <div className="row">
            <label>
              Acción
              <select
                value={selected}
                onChange={(e) => setSelected(e.target.value as PedalAction)}
              >
                {Object.entries(actions).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={!ports.length}
              onClick={() => {
                learn.current = learning ? null : selected;
                setLearning(!learning);
              }}
            >
              {learning ? "Cancelar asignación" : "Aprender botón"}
            </button>
          </div>
          {learning && <p>Pulsa el botón físico que quieres asignar.</p>}
        </>
      )}
      {message && <small role="status">{message}</small>}
    </div>
  );
}
