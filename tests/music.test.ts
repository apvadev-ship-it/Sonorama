import { test, expect } from "bun:test";
import {
  getSemitoneDifference,
  transposeChord,
  transposeContent,
} from "../src/utils/transposer";
import {
  displayChord,
  parseChordSymbol,
  pitchOf,
} from "../src/workstation/harmony";
import { publicSlides, readChart, writeChart } from "../src/workstation/chart";
import { matches, seed, validDesk } from "../src/workstation/model";
for (const [input, output] of Object.entries({
  C: "D",
  G: "A",
  E: "F#",
  Bb: "C",
  Am: "Bm",
  "C/E": "D/F#",
  "F#m7": "G#m7",
  "Do/Mi": "Re/Fa#",
  "B♭maj9/D": "Cmaj9/E",
  "C6/9/E": "D6/9/F#",
  Ebsus4: "Fsus4",
  Cdim7: "Ddim7",
  Gaug: "Aaug",
  "F7(b9)": "G7(b9)",
})) {
  test(input + " sube dos semitonos", () =>
    expect(transposeChord(input, 2)).toBe(output),
  );
}
test("rotaciones cromáticas, alteraciones y enarmonías", () => {
  for (const root of ["C", "Db", "F#", "B", "Si", "Sol", "Cb", "E#"])
    for (let i = -24; i <= 24; i++)
      expect(pitchOf(transposeChord(root, i))).toBe(
        (pitchOf(root) + i + 36) % 12,
      );
  expect(getSemitoneDifference("Bbm", "Cm")).toBe(2);
});
test("palabras y secciones intactas", () => {
  expect(parseChordSymbol("Canto")).toBeNull();
  expect(transposeContent("[Coro]\n[Am]Canto", 2)).toBe("[Coro]\n[Bm]Canto");
});
test("grados mayores y menores, cejilla y bajo", () => {
  expect(displayChord("C/E", 2, "D", "Nashville")).toBe("1/3");
  expect(displayChord("Am7", 0, "C", "Romana")).toBe("vi7");
  expect(displayChord("C", 0, "Am", "Romana")).toBe("III");
  expect(displayChord("D", -2, "C", "Latina")).toBe("Do");
});
test("lectura, escritura y proyección filtran notas privadas", () => {
  const chart = readChart(
    "{title: Ejemplo}\n{comment: entrada privada}\n{soc}\n[G]Una [C]voz\n{eoc}",
  );
  expect(readChart(writeChart(chart.sections)).sections).toEqual(
    chart.sections,
  );
  expect(publicSlides(chart.sections)).toEqual([
    { section: "Coro", lines: ["Una voz"] },
  ]);
  expect(chart.comments).toEqual(["entrada privada"]);
  expect(() => readChart("[G")).toThrow();
  expect(() => readChart("[ZZ]hola")).toThrow();
});
test("demostración aislada y snapshots válidos", () => {
  expect(seed(false).songs).toHaveLength(0);
  const d = seed(true);
  expect(validDesk(d)).toBe(true);
  const snapshot = structuredClone(d.services[0].entries[0]);
  d.songs[0] = { ...d.songs[0], key: "Bb" };
  expect(d.services[0].entries[0]).toEqual(snapshot);
  expect(validDesk({ ...d, services: [{}] })).toBe(false);
});
test("búsqueda local tolera errores de una letra", () => {
  for (const q of ["albba", "alva", "abla", "alba"])
    expect(matches("luz del alba", "luz del alba", q)).toBe(true);
  expect(matches("luz del alba", "luz del alba", "zzzz")).toBe(false);
});

import { midiTrigger } from "../src/workstation/midi";
test("MIDI ignora liberaciones, filtra CC bajos y conserva canal", () => {
  expect(midiTrigger(Uint8Array.of(0x91, 60, 127))).toBe("145.60");
  expect(midiTrigger(Uint8Array.of(0x91, 60, 0))).toBeNull();
  expect(midiTrigger(Uint8Array.of(0x81, 60, 127))).toBeNull();
  expect(midiTrigger(Uint8Array.of(0xb2, 11, 63))).toBeNull();
  expect(midiTrigger(Uint8Array.of(0xb2, 11, 64))).toBe("178.11");
  expect(midiTrigger(Uint8Array.of(0xc0, 4))).toBe("192.4");
});
