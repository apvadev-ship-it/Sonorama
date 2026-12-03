import React, { useState } from "react";
import { Dialog } from "./dialog";
import {
  mondayFirst,
  newService,
  nextWeekday,
  weekdays,
  type Desk,
  type Service,
} from "./model";

const periods = [
  { name: "Mañana", initial: "10:00", start: "00:00", end: "11:59" },
  { name: "Tarde", initial: "18:00", start: "12:00", end: "23:59" },
];
export const suggestedServices = [
  { day: 4, period: 1, time: "19:00" },
  { day: 6, period: 1, time: "18:00" },
  { day: 0, period: 0, time: "10:00" },
];

function scheduleSlots(services: Service[]) {
  return mondayFirst.flatMap((day) =>
    periods.map(({ start, end, initial }, period) => {
      const existing = services
        .filter(
          (item) =>
            item.culto?.weekday === day &&
            item.time >= start &&
            item.time <= end,
        )
        .sort((a, b) => a.time.localeCompare(b.time));
      return {
        day,
        period,
        active: existing.length > 0,
        entries: existing.length
          ? existing.map(({ id, time }) => ({ id, time }))
          : [{ id: "", time: initial }],
      };
    }),
  );
}

export function WeeklySchedule({
  desk,
  save,
  close,
  useSuggestion = false,
}: {
  desk: Desk;
  save: (services: Service[]) => Promise<void>;
  close: () => void;
  useSuggestion?: boolean;
}) {
  const [revision] = useState(desk.rev);
  const [slots, setSlots] = useState(() =>
    scheduleSlots(desk.services).map((slot) => {
      const suggested =
        useSuggestion &&
        suggestedServices.find(
          (item) => item.day === slot.day && item.period === slot.period,
        );
      return suggested && !slot.active
        ? { ...slot, active: true, entries: [{ id: "", time: suggested.time }] }
        : slot;
    }),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const original = new Map(desk.services.map((item) => [item.id, item]));

  async function submit() {
    if (revision !== desk.rev) {
      setError(
        "El horario cambió en otro dispositivo. Vuelve a abrirlo para ver la versión actual.",
      );
      return;
    }
    const updates = new Map<string, Service>();
    const added: Service[] = [];
    for (const { day, period, active, entries } of slots) {
      for (const { id, time } of entries) {
        const service = original.get(id);
        if (service) {
          updates.set(
            id,
            active
              ? { ...service, time }
              : {
                  ...service,
                  date: nextWeekday(day),
                  published: false,
                  culto: { ...service.culto, weekday: undefined },
                },
          );
        } else if (active) {
          added.push({
            ...newService(
              `Culto del ${weekdays[day].toLowerCase()} · ${periods[period].name}`,
              nextWeekday(day),
            ),
            time,
            culto: { weekday: day },
          });
        }
      }
    }
    setError("");
    setPending(true);
    try {
      await save([
        ...desk.services.map((item) => updates.get(item.id) ?? item),
        ...added,
      ]);
      close();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  const stoppingExisting = slots.some(
    (slot) => !slot.active && slot.entries.some((entry) => entry.id),
  );
  return (
    <Dialog
      title="Configurar horarios"
      close={() => {
        if (!pending) close();
      }}
      wide
    >
      <form
        className="weeklySchedule"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">Día</th>
              <th scope="col">Mañana</th>
              <th scope="col">Tarde</th>
            </tr>
          </thead>
          <tbody>
            {mondayFirst.map((day, row) => (
              <tr key={day}>
                <th scope="row">{weekdays[day]}</th>
                {slots.slice(row * 2, row * 2 + 2).map((slot, column) => {
                  const index = row * 2 + column;
                  const { name, start, end } = periods[column];
                  const label = `${weekdays[day]} · ${name.toLowerCase()}`;
                  return (
                    <td
                      key={column}
                      className={slot.active ? "scheduledSlot" : ""}
                    >
                      <label className="slotToggle">
                        <input
                          type="checkbox"
                          checked={slot.active}
                          aria-label={label}
                          disabled={pending}
                          onChange={(event) => {
                            const active = event.target.checked;
                            setSlots((current) =>
                              current.map((item, i) =>
                                i === index ? { ...item, active } : item,
                              ),
                            );
                          }}
                        />
                        {slot.active ? "Activo" : "Activar"}
                      </label>
                      {slot.active &&
                        slot.entries.map((entry, hour) => (
                          <label className="slotTime" key={entry.id || "nuevo"}>
                            {slot.entries.length > 1 && (
                              <span>{original.get(entry.id)?.name}</span>
                            )}
                            <input
                              type="time"
                              required
                              min={start}
                              max={end}
                              disabled={pending}
                              value={entry.time}
                              aria-label={`Hora del ${label}${slot.entries.length > 1 ? ` ${hour + 1}` : ""}`}
                              onChange={(event) => {
                                const time = event.target.value;
                                setSlots((current) =>
                                  current.map((item, i) =>
                                    i === index
                                      ? {
                                          ...item,
                                          entries: item.entries.map(
                                            (entry, n) =>
                                              n === hour
                                                ? { ...entry, time }
                                                : entry,
                                          ),
                                        }
                                      : item,
                                  ),
                                );
                              }}
                            />
                          </label>
                        ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {error && <p role="alert">{error}</p>}
        {stoppingExisting && (
          <p role="status">
            Los turnos desmarcados quedarán como borradores de una sola fecha,
            con su repertorio y equipo.
          </p>
        )}
        <div className="row weeklyScheduleActions">
          <button type="button" disabled={pending} onClick={close}>
            Cancelar
          </button>
          <button className="primary" disabled={pending}>
            {pending ? "Guardando…" : "Guardar horarios"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
