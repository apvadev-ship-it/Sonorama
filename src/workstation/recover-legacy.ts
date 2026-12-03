import { readChart } from "./chart";
import { parseCultoTime } from "./culto-bridge";
import {
  fold,
  newService,
  nextSunday,
  nextWeekday,
  songCategory,
  uid,
  weekdays,
  type Desk,
  type Entry,
  type Score,
} from "./model";

type RecordValue = Record<string, unknown>;
const object = (v: unknown): v is RecordValue =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const safe = (v: unknown) => str(v).slice(0, 300);

export function restoreLegacy(desk: Desk, input: unknown) {
  if (!object(input))
    throw Error(
      "Selecciona un archivo con la biblioteca y los cultos anteriores.",
    );
  const catalog = Array.isArray(input.songs) ? input.songs : [];
  const services = object(input.cultos) ? Object.entries(input.cultos) : [];
  const source = new Map(desk.songs.map((s) => [s.id, s]));
  const restored = {
    ...desk,
    songs: [...desk.songs],
    services: [...desk.services],
    members: [...desk.members],
  };
  let skipped = 0,
    missing = 0;
  for (const row of catalog) {
    if (
      !object(row) ||
      !str(row.id) ||
      !str(row.title) ||
      typeof row.content !== "string"
    ) {
      skipped++;
      continue;
    }
    const id = str(row.id);
    if (source.has(id)) continue;
    try {
      const chart = readChart(row.content);
      const key = str(row.key),
        meter = str(row.timeSignature);
      const song: Score = {
        id,
        title: str(row.title),
        artist: str(row.artist),
        category: songCategory(str(row.category)),
        key: /^[A-G][b#]?m?$/.test(key) ? key : "C",
        meter: /^\d{1,2}\/(2|4|8|16)$/.test(meter) ? meter : "4/4",
        bpm: Math.max(30, Math.min(300, parseInt(str(row.tempo)) || 84)),
        sections: chart.sections,
        notes: str(row.notes),
        source: "Biblioteca anterior",
        rights: "Procedencia por verificar",
        version: 1,
      };
      source.set(id, song);
      restored.songs.push(song);
    } catch {
      skipped++;
    }
  }
  for (const [slot, row] of services) {
    if (!object(row) || !str(row.title)) {
      skipped++;
      continue;
    }
    const id = str(row.id) || "legacy-" + slot;
    if (restored.services.some((s) => s.id === id)) continue;
    const title = str(row.title);
    const dayWords = fold(str(row.day) || slot + " " + title).split(/[^a-z]+/);
    const weekday = weekdays.findIndex((day) => dayWords.includes(fold(day)));
    const exactDate = str(row.date),
      dated =
        /^\d{4}-\d{2}-\d{2}$/.test(exactDate) &&
        !Number.isNaN(Date.parse(exactDate));
    const service = newService(
      title,
      dated ? exactDate : weekday >= 0 ? nextWeekday(weekday) : nextSunday(),
    );
    let time = service.time;
    try {
      time = parseCultoTime(str(row.time));
    } catch {}
    const songIds = Array.isArray(row.songIds) ? row.songIds : [];
    const entries = songIds.flatMap((oldId): Entry[] => {
      const score = source.get(str(oldId));
      if (!score) {
        missing++;
        return [];
      }
      return [{ id: uid(), score, key: score.key, practiced: false }];
    });
    const team: typeof service.team = [];
    for (const slot of Array.isArray(row.roster) ? row.roster : []) {
      if (!object(slot) || !str(slot.memberName)) continue;
      const name = safe(slot.memberName);
      const memberId = str(slot.memberUid);
      let member = restored.members.find(
        (m) => (memberId && m.id === memberId) || fold(m.name) === fold(name),
      );
      if (!member) {
        member = {
          id: memberId || uid(),
          name,
          instrument: safe(slot.instrument) || safe(slot.role) || "Músico",
        };
        restored.members.push(member);
      }
      if (!team.some((a) => a.memberId === member.id))
        team.push({
          memberId: member.id,
          status:
            slot.status === "confirmed"
              ? "Confirmado"
              : slot.status === "declined"
                ? "No disponible"
                : "Pendiente",
        });
    }
    restored.services.push({
      ...service,
      id,
      time,
      entries,
      team,
      notes: str(row.notes),
      culto: {
        badge: safe(row.badge),
        subtitle: safe(row.subtitle),
        leader: safe(row.worshipLeader),
        musicians: safe(row.musicians),
        rehearsalLabel: safe(row.rehearsalDateTime),
        weekday: !dated && weekday >= 0 ? weekday : undefined,
        activeIndex:
          typeof row.activeSongIndex === "number" &&
          Number.isInteger(row.activeSongIndex) &&
          row.activeSongIndex >= 0
            ? Math.min(row.activeSongIndex, Math.max(0, entries.length - 1))
            : 0,
      },
    });
  }
  return {
    desk: restored,
    songs: restored.songs.length - desk.songs.length,
    cultos: restored.services.length - desk.services.length,
    skipped,
    missing,
  };
}
