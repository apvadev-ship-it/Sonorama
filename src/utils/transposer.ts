import {parseChordSymbol, pitchOf, shiftNote} from '../workstation/harmony';

export const ALL_KEYS = [
  'C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B',
  'Am', 'A#m', 'Bbm', 'Bm', 'Cm', 'C#m', 'Dbm', 'Dm', 'D#m', 'Ebm', 'Em', 'Fm', 'F#m', 'Gbm', 'Gm', 'G#m', 'Abm'
];

export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export const transposeSingleNote = shiftNote;

export function transposeChord(chord: string, semitones: number, preferFlats = false): string {
  const parsed = parseChordSymbol(chord);
  if (!parsed || semitones === 0) return chord;
  return shiftNote(parsed.root, semitones, preferFlats) + parsed.quality +
    (parsed.bass ? '/' + shiftNote(parsed.bass, semitones, preferFlats) : '');
}
export function getSemitoneDifference(fromKey: string, toKey: string): number {
  const fromClean = fromKey.replace(/m$/, '');
  const toClean = toKey.replace(/m$/, '');

  const fromIdx = pitchOf(fromClean);
  const toIdx = pitchOf(toClean);

  if (fromIdx === -1 || toIdx === -1) return 0;
  return (toIdx - fromIdx + 12) % 12;
}

/**
 * Parses and transposes text content where chords are in brackets e.g. [G] or [Am7] or [D/F#]
 * Section headers like [Verso 1], [Coro], [Puente], [Intro], [Outro] are preserved without transposing.
 */
const SECTION_KEYWORDS = [
  'verso', 'verse', 'coro', 'chorus', 'puente', 'bridge', 'intro', 'outro', 'final', 
  'pre-coro', 'pre-chorus', 'interludio', 'interlude', 'solo', 'estribillo', 'coda'
];

export function isSectionHeader(token: string): boolean {
  const lower = token.toLowerCase().trim();
  return SECTION_KEYWORDS.some(k => lower.includes(k));
}

export function isChord(token: string): boolean {
  if (!token) return false;
  if (isSectionHeader(token)) return false;
  return !!parseChordSymbol(token);
}

export function transposeContent(content: string, semitones: number, preferFlats = false): string {
  if (!content || semitones === 0) return content;

  // Replace bracketed tokens: [G], [Em7], [Verso 1]
  return content.replace(/\[([^\]]+)\]/g, (match, token) => {
    const trimmed = token.trim();
    if (isSectionHeader(trimmed)) {
      return `[${trimmed}]`;
    }
    if (isChord(trimmed)) {
      const transposed = transposeChord(trimmed, semitones, preferFlats);
      return `[${transposed}]`;
    }
    return match;
  });
}

export interface ParsedLine {
  type: 'section' | 'chords-and-lyrics' | 'empty';
  raw: string;
  sectionTitle?: string;
  segments?: Array<{
    chord?: string;
    text: string;
  }>;
}

/**
 * Parses bracketed chord format into structured segments for rendering above/with text
 */
export function parseSongContent(content: string): ParsedLine[] {
  if (!content) return [];
  const lines = content.split('\n');

  return lines.map((line): ParsedLine => {
    const trimmed = line.trim();
    if (!trimmed) {
      return { type: 'empty', raw: line };
    }

    // Check if line is solely a section header like [Coro] or [Verso 1]
    const sectionMatch = trimmed.match(/^\[([^\]]+)\]$/);
    if (sectionMatch && isSectionHeader(sectionMatch[1])) {
      return {
        type: 'section',
        raw: line,
        sectionTitle: sectionMatch[1]
      };
    }

    // Parse inline chords [G]Santo [C]Dios...
    const segments: Array<{ chord?: string; text: string }> = [];
    const regex = /\[([^\]]+)\]([^\[]*)/g;
    let match: RegExpExecArray | null;
    let lastIndex = 0;

    // Check if line starts with lyrics before first chord
    const firstBracket = line.indexOf('[');
    if (firstBracket > 0) {
      segments.push({
        text: line.substring(0, firstBracket)
      });
      lastIndex = firstBracket;
    } else if (firstBracket === -1) {
      // No chords on this line, just text
      return {
        type: 'chords-and-lyrics',
        raw: line,
        segments: [{ text: line }]
      };
    }

    regex.lastIndex = lastIndex;
    while ((match = regex.exec(line)) !== null) {
      const chordOrSection = match[1].trim();
      const lyricText = match[2] || '';

      if (isSectionHeader(chordOrSection)) {
        segments.push({
          text: `[${chordOrSection}] ${lyricText}`
        });
      } else {
        segments.push({
          chord: chordOrSection,
          text: lyricText
        });
      }
    }

    return {
      type: 'chords-and-lyrics',
      raw: line,
      segments
    };
  });
}

