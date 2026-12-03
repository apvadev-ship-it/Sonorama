import { expect, test } from "bun:test";
import {
  classicService,
  displayTime,
  fromClassicSchedule,
  mergeClassicService,
  parseCultoTime,
} from "../src/workstation/culto-bridge";
import { effectiveService, seed, validDesk } from "../src/workstation/model";
import { restoreLegacy } from "../src/workstation/recover-legacy";

test("horarios originales con AM, PM y medianoche", () => {
  for (const [original, normalized] of [
    ["7:30 PM", "19:30"],
    ["12:00 AM", "00:00"],
    ["12:00 PM", "12:00"],
    ["07:10", "07:10"],
    ["9:15 p. m.", "21:15"],
  ]) {
    expect(parseCultoTime(original)).toBe(normalized);
    expect(parseCultoTime(displayTime(normalized))).toBe(normalized);
  }
  expect(() => parseCultoTime("29:66")).toThrow();
});
test("plantillas recurrentes conservan el día y los cultos fechados conservan su fecha", () => {
  const date = new Date(2030, 0, 8, 12);
  const modern = seed(true).services[0];
  const original = classicService(modern, []);
  const weekly = fromClassicSchedule(
    {
      ...original,
      id: "domingo-original",
      day: "domingo_noche",
      time: "7:00 PM",
      badge: "Adoración",
    },
    undefined,
    new Map(),
  );
  expect(weekly.culto?.weekday).toBe(0);
  expect(effectiveService(weekly, date).date).toBe("2030-01-13");
  expect(effectiveService(modern, date).date).toBe(modern.date);
  expect(weekly.published).toBe(false);
});
test("cultos conservan revisiones, orden activo, publicación y asignaciones al editarlos", () => {
  const initial = seed(true),
    service = initial.services[0];
  service.entries[0].key = "F#";
  const reorder = mergeClassicService(
    service,
    {
      songIds: [service.entries[1].id, service.entries[0].id],
      worshipLeader: "Ana",
      time: "8:30 PM",
    },
    new Map(),
  );
  expect(reorder.entries[1]).toEqual(service.entries[0]);
  expect(reorder.culto?.activeIndex).toBe(1);
  expect(reorder.culto?.leader).toBe("Ana");
  expect(reorder.published).toBe(true);
  expect(validDesk({ ...initial, services: [reorder] })).toBe(true);
});
test("la recuperación local conserva horarios, canciones, turnos y seguridad de los originales", () => {
  const payload = {
    songs: [
      { id: "s", title: "Canción propia", content: "[D]Letra", key: "D" },
    ],
    cultos: {
      martes: {
        id: "culto-martes",
        title: "Culto anterior",
        time: "7:00 PM",
        songIds: ["s", "ausente"],
        rehearsalDateTime: "Martes 6:30 PM",
        roster: [
          {
            memberName: "Pablo",
            memberUid: "p",
            instrument: "Guitarra",
            status: "confirmed",
          },
        ],
      },
    },
  };
  const restored = restoreLegacy(seed(false), payload);
  const culto = restored.desk.services[0];
  expect(restored.missing).toBe(1);
  expect(culto.entries[0].score.title).toBe("Canción propia");
  expect(culto.time).toBe("19:00");
  expect(culto.team[0]).toEqual({ memberId: "p", status: "Confirmado" });
  expect(culto.culto?.rehearsalLabel).toBe("Martes 6:30 PM");
  expect(culto.published).toBe(false);
  expect(restoreLegacy(restored.desk, payload).cultos).toBe(0);
});
