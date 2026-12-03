import type { CultoService, Song } from "../types";
import { writeChart } from "./chart";
import {
  fold,
  newService,
  nextSunday,
  nextWeekday,
  uid,
  weekdays,
  type Desk,
  type Entry,
  type Score,
  type Service,
} from "./model";

export function displayTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return value;
  return (
    ((hours + 11) % 12) +
    1 +
    ":" +
    String(minutes).padStart(2, "0") +
    (hours < 12 ? " AM" : " PM")
  );
}
export function parseCultoTime(value: string) {
  const parts = /^(\d{1,2}):(\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)?$/i.exec(
    value.trim(),
  );
  if (!parts)
    throw Error(
      "Escribe el horario con horas y minutos. Por ejemplo, 19:30 o 7:30 PM.",
    );
  let hour = Number(parts[1]);
  const minute = Number(parts[2]);
  const half = parts[3]?.toLowerCase()[0];
  if (minute > 59 || hour > 23 || (half && (hour < 1 || hour > 12)))
    throw Error("El horario del culto no es válido.");
  if (half) hour = (hour % 12) + (half === "p" ? 12 : 0);
  return String(hour).padStart(2, "0") + ":" + parts[2];
}
export const detectWeekday = (name: string) => {
  const candidate = fold(name).replace(/_/g, " ");
  const day = weekdays.findIndex((day) =>
    candidate.split(/[\s-]+/).includes(fold(day)),
  );
  return day === -1 ? undefined : day;
};
export function legacySong(score: Score, id = score.id, key = score.key): Song {
  return {
    id,
    title: score.title,
    artist: score.artist,
    key,
    tempo: score.bpm + " BPM",
    timeSignature: score.meter,
    category: "Alabanza",
    content: writeChart(score.sections),
    tags: [],
    createdAt: "",
    updatedAt: "",
  };
}
export function classicService(
  service: Service,
  members: Desk["members"],
  activeEntry?: string,
): CultoService {
  const { culto } = service,
    position = activeEntry
      ? service.entries.findIndex((entry) => entry.id === activeEntry)
      : -1;
  const date = new Date(service.date + "T12:00:00").toLocaleDateString(
    "es-CO",
    { weekday: "long", day: "numeric", month: "short" },
  );
  return {
    id: service.id,
    day: service.id,
    weeklyDay: culto?.weekday,
    title: service.name,
    time: displayTime(service.time),
    date,
    subtitle: culto?.subtitle || "",
    badge: culto?.badge,
    notes: service.notes,
    worshipLeader: culto?.leader,
    musicians: culto?.musicians,
    rehearsalDateTime: service.rehearsal
      ? new Date(service.rehearsal).toLocaleString("es-CO", {
          weekday: "long",
          hour: "numeric",
          minute: "2-digit",
        })
      : culto?.rehearsalLabel,
    songIds: service.entries.map((entry) => entry.id),
    activeSongIndex:
      position >= 0
        ? position
        : Math.min(
            culto?.activeIndex || 0,
            Math.max(0, service.entries.length - 1),
          ),
    updatedAt: "",
    publication: service.published ? "Publicado" : "Borrador",
    roster: service.team.flatMap((item) => {
      const member = members.find((m) => m.id === item.memberId);
      return member
        ? [
            {
              id: member.id,
              memberUid: member.id,
              cultoDay: service.id,
              memberName: member.name,
              role: member.instrument,
              status:
                item.status === "Confirmado"
                  ? ("confirmed" as const)
                  : item.status === "No disponible"
                    ? ("declined" as const)
                    : ("pending" as const),
            },
          ]
        : [];
    }),
  };
}
export function mergeClassicService(
  service: Service,
  changes: Partial<CultoService>,
  songs: Map<string, Score>,
): Service {
  const pending = changes.songIds;
  let entries = service.entries;
  if (pending) {
    const known = new Map(entries.map((e) => [e.id, e]));
    entries = pending.flatMap((id): Entry[] => {
      const existing = known.get(id);
      if (existing) return [existing];
      const score = songs.get(id);
      return score
        ? [{ id: uid(), score, key: score.key, practiced: false }]
        : [];
    });
  }
  const name = (changes.title ?? service.name).trim();
  if (!name) throw Error("Escribe un nombre para el culto.");
  const culto = { ...service.culto };
  if (changes.subtitle !== undefined) culto.subtitle = changes.subtitle.trim();
  if (changes.badge !== undefined) culto.badge = changes.badge.trim();
  if (changes.worshipLeader !== undefined)
    culto.leader = changes.worshipLeader.trim();
  if (changes.musicians !== undefined)
    culto.musicians = changes.musicians.trim();
  const previousActive = service.entries[service.culto?.activeIndex ?? 0];
  const moved = entries.findIndex((e) => e.id === previousActive?.id);
  culto.activeIndex = Math.min(
    Math.max(0, changes.activeSongIndex ?? moved),
    Math.max(0, entries.length - 1),
  );
  return {
    ...service,
    name,
    culto,
    entries,
    time:
      changes.time === undefined ? service.time : parseCultoTime(changes.time),
    notes: changes.notes ?? service.notes,
  };
}
export function fromClassicSchedule(
  item: CultoService,
  current: Service | undefined,
  songs: Map<string, Score>,
): Service {
  if (current) {
    const merged = mergeClassicService(
      current,
      {
        title: item.title,
        time: item.time,
        badge: item.badge,
        subtitle: item.subtitle,
      },
      songs,
    );
    if (item.weeklyDay === current.culto?.weekday) return merged;
    return {
      ...merged,
      date:
        item.weeklyDay === undefined
          ? merged.date
          : nextWeekday(item.weeklyDay),
      culto: { ...merged.culto, weekday: item.weeklyDay },
    };
  }
  const chosen =
    item.weeklyDay ?? detectWeekday(item.day) ?? detectWeekday(item.title);
  const empty = {
    ...newService(
      item.title,
      chosen === undefined ? nextSunday() : nextWeekday(chosen),
    ),
    id: item.id,
    culto: { weekday: chosen },
  };
  return mergeClassicService(
    empty,
    {
      title: item.title,
      time: item.time,
      badge: item.badge,
      subtitle: item.subtitle,
    },
    songs,
  );
}
