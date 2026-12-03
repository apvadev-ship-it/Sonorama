const alphabet = ["C", "D", "E", "F", "G", "A", "B"];
const latin = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"];
const pitch = [0, 2, 4, 5, 7, 9, 11];
const sharps = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];
const flats = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const notePattern = "(?:Sol|Do|Re|Mi|Fa|La|Si|[A-G])[#b♯♭]{0,2}";
const pattern = new RegExp(
  "^(" +
    notePattern +
    ")((?:(?:maj|min|dim|aug|sus|add|omit|no|alt|m|M|Δ|°|ø|º|[0-9+#b♯♭(),-])|/9)*)(?:/(" +
    notePattern +
    "))?$",
);
export function parseChordSymbol(value: string) {
  const match = pattern.exec(value.trim());
  return match
    ? { root: match[1], quality: match[2], bass: match[3] || "" }
    : null;
}
export const mod12 = (n: number) => ((n % 12) + 12) % 12;
export function pitchOf(note: string) {
  const m = /^(Sol|Do|Re|Mi|Fa|La|Si|[A-G])([#b♯♭]{0,2})$/.exec(note);
  if (!m) return -1;
  const letter = Math.max(alphabet.indexOf(m[1]), latin.indexOf(m[1]));
  return mod12(
    pitch[letter] +
      [...m[2]].reduce(
        (v, accidental) => v + ("#♯".includes(accidental) ? 1 : -1),
        0,
      ),
  );
}
export function shiftNote(note: string, steps: number, flat = false) {
  const index = pitchOf(note);
  if (index < 0) return note;
  const result = (flat ? flats : sharps)[mod12(index + steps)];
  return note[1] && /[a-z]/.test(note[1]) && !/^[A-G]b/.test(note)
    ? latin[alphabet.indexOf(result[0])] + result.slice(1)
    : result;
}
export type Notation = "Americana" | "Latina" | "Nashville" | "Romana";
export function displayChord(
  symbol: string,
  delta: number,
  key: string,
  notation: Notation = "Americana",
  flat = false,
) {
  const chord = parseChordSymbol(symbol);
  if (!chord) return symbol;
  const minor = /m$/.test(key);
  const tonic = pitchOf(key.replace(/m$/, ""));
  const degrees = minor ? [0, 2, 3, 5, 7, 8, 10] : pitch;
  function format(note: string, bass = false) {
    const index = mod12(pitchOf(note) + delta);
    const absolute = (flat ? flats : sharps)[index];
    if (notation === "Americana") return absolute;
    if (notation === "Latina")
      return latin[alphabet.indexOf(absolute[0])] + absolute.slice(1);
    const interval = mod12(index - tonic);
    let degree = degrees.indexOf(interval);
    let accidental = "";
    if (degree === -1) {
      degree = degrees.indexOf(mod12(interval + 1));
      accidental = "♭";
    }
    let number =
      notation === "Nashville"
        ? String(degree + 1)
        : ["I", "II", "III", "IV", "V", "VI", "VII"][degree];
    if (
      notation === "Romana" &&
      !bass &&
      /^(m(?!aj)|min|dim|°|ø)/.test(chord.quality)
    )
      number = number.toLowerCase();
    return accidental + number;
  }
  const quality =
    notation === "Romana"
      ? chord.quality.replace(/^(min|m(?!aj))/, "")
      : chord.quality;
  return (
    format(chord.root) +
    quality +
    (chord.bass ? "/" + format(chord.bass, true) : "")
  );
}
