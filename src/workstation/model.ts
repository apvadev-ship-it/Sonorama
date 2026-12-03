import { readChart, type Section } from "./chart";
import { MAJOR_KEYS } from "../utils/transposer";
export type Score = {
  id: string;
  title: string;
  artist: string;
  key: string;
  bpm: number;
  meter: string;
  sections: Section[];
  notes: string;
  rights: string;
  source: string;
  category?: string;
  textOnly?: boolean;
  meterSuggested?: boolean;
  version: number;
};
export const songCategories = [
  "Coros",
  "Alabanza",
  "Adoración",
  "Himnos",
  "Jóvenes",
] as const;
export function songCategory(value: string) {
  const normalized = fold(value);
  return (
    songCategories.find((category) => fold(category) === normalized) ??
    (normalized === "coro"
      ? "Coros"
      : normalized === "himno"
        ? "Himnos"
        : undefined)
  );
}
export function isChorus(song: Score) {
  return song.category
    ? ["Coros", "Alabanza", "Jóvenes"].includes(song.category)
    : song.sections.some((section) =>
        /^(coro|estribillo|chorus)\b/.test(fold(section.name)),
      );
}
export type Entry = {
  id: string;
  score: Score;
  key: string;
  practiced: boolean;
};
export type Member = { id: string; name: string; instrument: string };
export type Assignment = {
  memberId: string;
  status: "Pendiente" | "Confirmado" | "No disponible";
};
export type CultoDetails = {
  subtitle?: string;
  badge?: string;
  leader?: string;
  musicians?: string;
  rehearsalLabel?: string;
  weekday?: number;
  activeIndex?: number;
};
export type Service = {
  id: string;
  name: string;
  date: string;
  time: string;
  rehearsal: string;
  published: boolean;
  entries: Entry[];
  team: Assignment[];
  notes: string;
  culto?: CultoDetails;
};
export type Desk = {
  schema: 1;
  rev: number;
  songs: Score[];
  services: Service[];
  members: Member[];
  role: string;
  instrument: string;
};
export const keys = MAJOR_KEYS.flatMap((k) => [k, k + "m"]);
export const uid = () => crypto.randomUUID();
export function dateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function nextSunday(now = new Date()) {
  const day = new Date(now);
  day.setDate(day.getDate() + ((7 - day.getDay()) % 7));
  return dateKey(day);
}
export const weekdays = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
export const mondayFirst = [1, 2, 3, 4, 5, 6, 0];
export function weeklyOrder(services: Service[]) {
  const day = (service: Service) =>
    service.culto?.weekday ?? new Date(service.date + "T12:00:00").getDay();
  const rank = (service: Service) => (day(service) + 6) % 7;
  return [...services].sort(
    (a, b) =>
      rank(a) - rank(b) || (a.date + a.time).localeCompare(b.date + b.time),
  );
}
export function nextWeekday(weekday: number, now = new Date()) {
  const day = new Date(now);
  day.setDate(day.getDate() + ((7 + weekday - day.getDay()) % 7));
  return dateKey(day);
}
export function effectiveService(service: Service, now = new Date()): Service {
  return service.culto?.weekday === undefined
    ? service
    : { ...service, date: nextWeekday(service.culto.weekday, now) };
}
export function newService(name: string, date: string): Service {
  return {
    id: uid(),
    name,
    date,
    time: "10:00",
    rehearsal: "",
    published: false,
    entries: [],
    team: [],
    notes: "",
  };
}
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const songSearchConnectors = new Set(["de", "del", "por", "by"]);
export function songSearchWords(query: string) {
  const words = fold(query).match(/[a-z0-9]+/g) ?? [];
  const keywords = words.filter((word) => !songSearchConnectors.has(word));
  return keywords.length ? keywords : words;
}
export function songIndex(s: Score) {
  return fold(
    [
      s.title,
      s.artist,
      s.category,
      s.key,
      s.bpm,
      s.meter,
      ...s.sections.flatMap((section) =>
        section.lines.map((line) => line.map((t) => t.text).join("")),
      ),
    ].join(" "),
  );
}
export function matches(index: string, title: string, query: string) {
  const q = fold(query);
  if (index.includes(q)) return true;
  if (q.length < 4 || q.includes(" ")) return false;
  // A single insertion, deletion, substitution or adjacent swap in a title word.
  return title.split(/\s+/).some((word) => {
    if (Math.abs(word.length - q.length) > 1) return false;
    let i = 0;
    while (i < Math.min(word.length, q.length) && word[i] === q[i]) i++;
    if (word.length === q.length)
      return (
        word.slice(i + 1) === q.slice(i + 1) ||
        (word[i] === q[i + 1] &&
          word[i + 1] === q[i] &&
          word.slice(i + 2) === q.slice(i + 2))
      );
    return word.length > q.length
      ? word.slice(i + 1) === q.slice(i)
      : word.slice(i) === q.slice(i + 1);
  });
}
export function seed(demo: boolean): Desk {
  const desk: Desk = {
    schema: 1,
    rev: 0,
    role: "Músico",
    instrument: "Guitarra",
    songs: [],
    services: [],
    members: [],
  };
  if (!demo) return desk;
  const pieces = [
    [
      "Luz del alba",
      "D",
      "84",
      "4/4",
      "[Verso 1]\n[D]Abre la ventana, [G]entra el sol,\n[Bm]canta la mañana [A]al Creador.\n[Coro]\n[G]Luz del alba, [D]voz de paz,\n[Em]hoy caminamos [A]en tu [D]amor.",
    ],
    [
      "Una mesa abierta",
      "G",
      "96",
      "4/4",
      "[Verso 1]\n[G]Cada mano [C]trae su pan,\n[Em]cada voz un [D]nuevo cantar.\n[Coro]\n[C]En tu mesa [G]hay lugar,\n[Am]nadie queda [D]atrás.",
    ],
    [
      "En la quietud",
      "Em",
      "68",
      "6/8",
      "[Verso 1]\n[Em]Cuando el ruido [C]cesa al fin,\n[G]queda un canto [D]junto a mí.\n[Coro]\n[C]En la quietud [Em]oiré\n[Am]pasos de paz [B7]otra vez.",
    ],
    [
      "Pasos de esperanza",
      "C",
      "108",
      "4/4",
      "[Verso 1]\n[C]Por la senda [F]al clarear,\n[Am]va la iglesia [G]a caminar.\n[Coro]\n[F]Juntos damos [C]un paso más,\n[Dm]sembramos vida [G]al andar.",
    ],
  ];
  desk.songs = pieces.map(([title, key, bpm, meter, raw]) => ({
    id: uid(),
    title,
    artist: "Sonorama",
    key,
    bpm: Number(bpm),
    meter,
    sections: readChart(raw).sections,
    notes: "",
    rights: "Ejercicio original de demostración",
    source: "Sonorama",
    version: 1,
  }));
  const service = newService("Culto del domingo", nextSunday());
  const rehearsal = new Date(service.date + "T12:00:00");
  rehearsal.setDate(rehearsal.getDate() - 1);
  service.rehearsal = dateKey(rehearsal) + "T17:00";
  service.entries = desk.songs.map((s) => ({
    id: uid(),
    score: s,
    key: s.key,
    practiced: false,
  }));
  service.published = true;
  desk.services = [service];
  return desk;
}

export const schedulePreviewServiceId = "preview-thursday";

export function seedSchedulePreview(): Desk {
  const desk = seed(true);
  desk.services.push(
    newService("Martes de Oración y Doctrina", nextWeekday(2)),
    {
      ...newService("Jueves de Estudio Bíblico", nextWeekday(4)),
      id: schedulePreviewServiceId,
    },
    { ...newService("Sábado de Alabanza", nextWeekday(6)), time: "18:00" },
  );
  return desk;
}
const obj = (o: unknown): o is Record<string, any> =>
  !!o && typeof o === "object" && !Array.isArray(o);
const str = (x: unknown) => typeof x === "string";
const validArray = (x: any, fn: (v: any) => boolean) =>
  Array.isArray(x) && x.every(fn);
const validKey = (x: unknown) =>
  typeof x === "string" && /^(?:[A-G][b#]?m?)$/.test(x);
function validCultoDetails(details: unknown) {
  if (details === undefined) return true;
  if (!obj(details)) return false;
  const {
    subtitle,
    badge,
    leader,
    musicians,
    rehearsalLabel,
    weekday,
    activeIndex,
  } = details;
  return (
    [subtitle, badge, leader, musicians, rehearsalLabel].every(
      (v) => v === undefined || (typeof v === "string" && v.length <= 300),
    ) &&
    (weekday === undefined ||
      (Number.isInteger(weekday) && weekday >= 0 && weekday <= 6)) &&
    (activeIndex === undefined ||
      (Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < 5000))
  );
}
function score(s: any): boolean {
  return (
    obj(s) &&
    [s.id, s.title, s.artist, s.meter, s.notes, s.rights, s.source].every(
      str,
    ) &&
    !!s.id &&
    !!s.title.trim() &&
    (s.category === undefined || songCategories.includes(s.category)) &&
    (s.textOnly === undefined || typeof s.textOnly === "boolean") &&
    (s.meterSuggested === undefined || typeof s.meterSuggested === "boolean") &&
    validKey(s.key) &&
    /^\d{1,2}\/(2|4|8|16)$/.test(s.meter) &&
    Number.isInteger(s.bpm) &&
    s.bpm >= 30 &&
    s.bpm <= 300 &&
    Number.isInteger(s.version) &&
    validArray(
      s.sections,
      (h) =>
        obj(h) &&
        str(h.name) &&
        validArray(h.lines, (l) =>
          validArray(
            l,
            (t) =>
              obj(t) && str(t.text) && (t.chord === undefined || str(t.chord)),
          ),
        ),
    )
  );
}
export function validDesk(x: unknown): x is Desk {
  if (
    !obj(x) ||
    x.schema !== 1 ||
    !Number.isInteger(x.rev) ||
    !str(x.role) ||
    !str(x.instrument) ||
    !validArray(x.songs, score) ||
    !validArray(
      x.members,
      (m) => obj(m) && [m.id, m.name, m.instrument].every(str),
    )
  )
    return false;
  if (
    !validArray(
      x.services,
      (s) =>
        obj(s) &&
        [s.id, s.name, s.date, s.time, s.rehearsal, s.notes].every(str) &&
        !!s.name.trim() &&
        /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
        !Number.isNaN(Date.parse(s.date + "T12:00:00")) &&
        typeof s.published === "boolean" &&
        validCultoDetails(s.culto) &&
        validArray(
          s.entries,
          (e) =>
            obj(e) &&
            str(e.id) &&
            score(e.score) &&
            validKey(e.key) &&
            typeof e.practiced === "boolean",
        ) &&
        validArray(
          s.team,
          (a) =>
            obj(a) &&
            x.members.some((m) => m.id === a.memberId) &&
            ["Pendiente", "Confirmado", "No disponible"].includes(a.status),
        ),
    )
  )
    return false;
  return [
    x.songs,
    x.members,
    x.services,
    ...x.services.map((s) => s.entries),
  ].every((list) => new Set(list.map((i) => i.id)).size === list.length);
}
