import { parseChordSymbol } from "./harmony";
export type Token = { chord?: string; text: string };
export type Section = { name: string; lines: Token[][] };
export type Chart = {
  sections: Section[];
  title: string;
  artist: string;
  key: string;
  tempo?: number;
  meter?: string;
  comments: string[];
};
const starts: Record<string, string> = {
  soc: "Coro",
  start_of_chorus: "Coro",
  sov: "Verso",
  start_of_verse: "Verso",
  sob: "Puente",
  start_of_bridge: "Puente",
};
export function readChart(raw: string): Chart {
  const chart: Chart = {
    sections: [],
    title: "",
    artist: "",
    key: "",
    comments: [],
  };
  let section: Section | undefined;
  const create = (name: string) => {
    section = { name, lines: [] };
    chart.sections.push(section);
  };
  for (const [index, line] of raw.replace(/\r/g, "").split("\n").entries()) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const directive = /^\{([^:}]+)(?::\s*([^}]*))?\}$/.exec(trimmed);
    if (directive) {
      const [, tag, value = ""] = directive;
      if (starts[tag]) create(value || starts[tag]);
      else if (
        [
          "eoc",
          "eov",
          "eob",
          "end_of_chorus",
          "end_of_verse",
          "end_of_bridge",
        ].includes(tag)
      )
        section = undefined;
      else if (tag === "title" || tag === "t") chart.title = value;
      else if (tag === "artist" || tag === "subtitle") chart.artist = value;
      else if (tag === "key") chart.key = value;
      else if (tag === "tempo") {
        const tempo = Number(value);
        if (Number.isInteger(tempo) && tempo >= 30 && tempo <= 300)
          chart.tempo = tempo;
      } else if (tag === "time") {
        if (/^\d{1,2}\/(2|4|8|16)$/.test(value)) chart.meter = value;
      } else if (tag === "comment" || tag === "c") chart.comments.push(value);
      else
        throw Error(
          "Directiva sin soporte en la línea " + (index + 1) + ": " + tag,
        );
      continue;
    }
    if (trimmed.startsWith("#")) {
      chart.comments.push(trimmed.slice(1).trim());
      continue;
    }
    const heading = /^\[([^\]]+)\]$/.exec(trimmed);
    if (heading && !parseChordSymbol(heading[1])) {
      create(heading[1]);
      continue;
    }
    if (!section) create("Verso");
    const tokens: Token[] = [];
    let end = 0;
    for (const match of line.matchAll(/\[([^\[\]]+)\]/g)) {
      const before = line.slice(end, match.index);
      if (before) {
        if (tokens.length) tokens[tokens.length - 1].text = before;
        else tokens.push({ text: before });
      }
      if (!parseChordSymbol(match[1]))
        throw Error(
          "Revisa el acorde de la línea " + (index + 1) + ": " + match[1],
        );
      tokens.push({ chord: match[1], text: "" });
      end = match.index! + match[0].length;
    }
    if (tokens.length) tokens[tokens.length - 1].text += line.slice(end);
    else tokens.push({ text: line });
    if (tokens.some((t) => /[\[\]{}]/.test(t.text)))
      throw Error(
        "Revisa los corchetes o llaves de la línea " + (index + 1) + ".",
      );
    section!.lines.push(tokens);
  }
  chart.sections = chart.sections.filter((s) => s.lines.length);
  return chart;
}
export function writeChart(sections: Section[]) {
  return sections
    .map(
      (s) =>
        "{start_of_verse: " +
        s.name +
        "}\n" +
        s.lines
          .map((l) =>
            l
              .map((t) => (t.chord ? "[" + t.chord + "]" : "") + t.text)
              .join(""),
          )
          .join("\n") +
        "\n{end_of_verse}",
    )
    .join("\n\n");
}
export function publicSlides(sections: Section[], limit = 3) {
  return sections.flatMap((s) => {
    const lyrics = s.lines
      .map((line) =>
        line
          .map((t) => t.text)
          .join("")
          .trim(),
      )
      .filter(Boolean);
    return lyrics
      .filter((_, i) => i % limit === 0)
      .map((_, i) => ({
        section: s.name,
        lines: lyrics.slice(i * limit, (i + 1) * limit),
      }));
  });
}
