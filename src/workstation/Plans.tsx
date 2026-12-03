import React, { useState } from "react";
import {
  Plus,
  ChevronDown,
  ChevronUp,
  Trash2,
  Copy,
  BookOpen,
  Check,
  Download,
  CalendarDays,
} from "lucide-react";
import { Dialog } from "./dialog";
import {
  keys,
  newService,
  nextSunday,
  nextWeekday,
  weekdays,
  uid,
  type Desk,
  type Service,
  type Entry,
} from "./model";
import { download } from "./storage";
export const dateLabel = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
const clock = new Intl.DateTimeFormat("es-CO", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
export function timeLabel(value: string | Date) {
  const time =
    typeof value === "string" ? new Date("2000-01-01T" + value) : value;
  if (Number.isNaN(time.getTime()))
    return typeof value === "string" ? value : "";
  return clock.format(time);
}
export function PlanForm({
  service,
  desk,
  close,
  save,
  shared = false,
}: {
  service?: Service;
  desk: Desk;
  close: () => void;
  save: (s: Service) => Promise<void>;
  shared?: boolean;
}) {
  const [draft, set] = useState<Service>(() =>
      service ? structuredClone(service) : newService("", nextSunday()),
    ),
    [selected, choose] = useState(desk.songs[0]?.id || ""),
    [error, setError] = useState("");
  const change = (k: keyof Service, v: any) => set({ ...draft, [k]: v });
  function move(from: number, to: number) {
    const items = draft.entries.slice();
    items.splice(to, 0, items.splice(from, 1)[0]);
    change("entries", items);
  }
  return (
    <Dialog title={service ? "Editar culto" : "Nuevo culto"} close={close} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await save({ ...draft, name: draft.name.trim() });
            close();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <label>
          Nombre del culto
          <input
            required
            autoFocus
            maxLength={150}
            value={draft.name}
            onChange={(e) => change("name", e.target.value)}
          />
        </label>
        <div className="row">
          <label>
            Fecha
            <input
              required
              type="date"
              disabled={draft.culto?.weekday !== undefined}
              value={draft.date}
              onChange={(e) => change("date", e.target.value)}
            />
          </label>
          <label>
            Hora
            <input
              required
              type="time"
              value={draft.time}
              onChange={(e) => change("time", e.target.value)}
            />
          </label>
          <label>
            Ensayo
            <input
              type="datetime-local"
              value={draft.rehearsal}
              onChange={(e) => change("rehearsal", e.target.value)}
            />
          </label>
        </div>
        <details>
          <summary>Horario y datos del culto</summary>
          <div className="row">
            <label>
              Repetir cada semana
              <select
                value={draft.culto?.weekday ?? ""}
                onChange={(e) => {
                  const weekday =
                    e.target.value === "" ? undefined : Number(e.target.value);
                  set({
                    ...draft,
                    date:
                      weekday === undefined ? draft.date : nextWeekday(weekday),
                    culto: { ...draft.culto, weekday },
                  });
                }}
              >
                <option value="">Culto de una sola fecha</option>
                {weekdays.map((day, i) => (
                  <option value={i} key={day}>
                    Cada {day.toLowerCase()}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Categoría
              <input
                maxLength={300}
                value={draft.culto?.badge || ""}
                onChange={(e) =>
                  change("culto", { ...draft.culto, badge: e.target.value })
                }
              />
            </label>
            <label>
              Lema o subtítulo
              <input
                maxLength={300}
                value={draft.culto?.subtitle || ""}
                onChange={(e) =>
                  change("culto", { ...draft.culto, subtitle: e.target.value })
                }
              />
            </label>
            <label>
              Líder de alabanza
              <input
                maxLength={300}
                value={draft.culto?.leader || ""}
                onChange={(e) =>
                  change("culto", { ...draft.culto, leader: e.target.value })
                }
              />
            </label>
            <label>
              Instrumentos o equipo
              <input
                maxLength={300}
                value={draft.culto?.musicians || ""}
                onChange={(e) =>
                  change("culto", { ...draft.culto, musicians: e.target.value })
                }
              />
            </label>
          </div>
        </details>
        <h3>Orden del repertorio</h3>
        <div className="row">
          <label>
            Canción de la biblioteca
            <select value={selected} onChange={(e) => choose(e.target.value)}>
              {desk.songs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!selected}
            onClick={() => {
              const score = desk.songs.find((s) => s.id === selected);
              if (score)
                change("entries", [
                  ...draft.entries,
                  { id: uid(), score, key: score.key, practiced: false },
                ]);
            }}
          >
            <Plus />
            Añadir canción
          </button>
        </div>
        {draft.entries.map((entry, i) => {
          const update = desk.songs.find(
            (s) => s.id === entry.score.id && s.version > entry.score.version,
          );
          return (
            <div
              className="orderRow"
              draggable
              onDragStart={(e) =>
                e.dataTransfer.setData("text/plain", entry.id)
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const from = draft.entries.findIndex(
                  (x) => x.id === e.dataTransfer.getData("text/plain"),
                );
                if (from >= 0) move(from, i);
              }}
              key={entry.id}
            >
              <b>
                {i + 1}. {entry.score.title}
              </b>
              <select
                aria-label={"Tonalidad de " + entry.score.title}
                value={entry.key}
                onChange={(e) =>
                  change(
                    "entries",
                    draft.entries.map((t, j) =>
                      j === i
                        ? { ...t, key: e.target.value, practiced: false }
                        : t,
                    ),
                  )
                }
              >
                {Array.from(new Set([...keys, entry.key])).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Subir canción"
                disabled={i === 0}
                onClick={() => move(i, i - 1)}
              >
                <ChevronUp />
              </button>
              <button
                type="button"
                aria-label="Bajar canción"
                disabled={i === draft.entries.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ChevronDown />
              </button>
              <button
                type="button"
                aria-label="Quitar canción del culto"
                onClick={() =>
                  change(
                    "entries",
                    draft.entries.filter((t) => t.id !== entry.id),
                  )
                }
              >
                <Trash2 />
              </button>
              {update && (
                <button
                  className="arrangementUpdate"
                  type="button"
                  onClick={() =>
                    change(
                      "entries",
                      draft.entries.map((t) =>
                        t.id === entry.id
                          ? { ...t, score: update, practiced: false }
                          : t,
                      ),
                    )
                  }
                >
                  Usar arreglo v{update.version}
                </button>
              )}
            </div>
          );
        })}
        <h3>Músicos asignados</h3>
        {desk.members.length === 0 ? (
          <p>Añade integrantes desde Mi equipo para asignarlos.</p>
        ) : (
          desk.members.map((m) => {
            const a = draft.team.find((x) => x.memberId === m.id);
            return (
              <div key={m.id} className="row">
                <label>
                  <input
                    type="checkbox"
                    checked={!!a}
                    onChange={() =>
                      change(
                        "team",
                        a
                          ? draft.team.filter((t) => t !== a)
                          : [
                              ...draft.team,
                              { memberId: m.id, status: "Pendiente" },
                            ],
                      )
                    }
                  />{" "}
                  {m.name} · {m.instrument}
                </label>
                {a && (
                  <select
                    aria-label={"Confirmación de " + m.name}
                    value={a.status}
                    onChange={(e) =>
                      change(
                        "team",
                        draft.team.map((t) =>
                          t === a ? { ...t, status: e.target.value } : t,
                        ),
                      )
                    }
                  >
                    {["Pendiente", "Confirmado", "No disponible"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                )}
              </div>
            );
          })
        )}
        <label>
          Notas del director
          <textarea
            value={draft.notes}
            onChange={(e) => change("notes", e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={draft.published}
            onChange={(e) => change("published", e.target.checked)}
          />{" "}
          {shared
            ? "Publicado para los miembros de la iglesia"
            : "Publicado en este espacio local"}
        </label>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button className="primary">Guardar culto</button>
        </footer>
      </form>
    </Dialog>
  );
}
export function SongsTable({
  entries,
  open,
  practice,
}: {
  entries: Entry[];
  open: (e: Entry) => void;
  practice?: (e: Entry) => void;
}) {
  return (
    <div className="tracks">
      <div className="track headings">
        <span>#</span>
        <span>Canción</span>
        <span>Tono</span>
        <span>BPM</span>
        <span></span>
      </div>
      {entries.map((e, i) => (
        <div className="track" key={e.id}>
          <span className="num">{String(i + 1).padStart(2, "0")}</span>
          <button className="trackTitle" onClick={() => open(e)}>
            <strong>{e.score.title}</strong>
            <small>
              {e.score.artist || "Autor sin registrar"} · {e.score.meter}
            </small>
          </button>
          <span className="key">{e.key}</span>
          <span className="tempo">{e.score.bpm}</span>
          {practice ? (
            <button
              className={"icon " + (e.practiced ? "selected" : "")}
              aria-label={
                (e.practiced
                  ? "Quitar marca de práctica de "
                  : "Marcar practicada ") + e.score.title
              }
              onClick={() => practice(e)}
            >
              <Check />
            </button>
          ) : (
            <button
              aria-label={"Abrir " + e.score.title}
              className="icon"
              onClick={() => open(e)}
            >
              <BookOpen />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
export function exportOrder(s: Service) {
  download(
    s.name + ".txt",
    [
      s.name,
      dateLabel(s.date) + " · " + s.time,
      "",
      ...s.entries.map(
        (e, i) =>
          i +
          1 +
          ". " +
          e.score.title +
          " · " +
          e.key +
          " · " +
          e.score.bpm +
          " BPM",
      ),
    ].join("\n"),
  );
}
