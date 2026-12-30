import type { SummaryKey, SummarySection } from "./types";

/** Tidies the PDF text to save tokens, and takes out emails and UAE phone numbers before it goes to the AI service. */
export function cleanReportText(raw: string): string {
  return raw
    .replace(/\f/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/(?:\+|\b00)971[\d \-]{7,12}\d|\b05\d[ \-]?\d{3}[ \-]?\d{4}\b/g, "[phone]");
}

const REPORT_WORDS = /snag|defect|inspect|handover|crack|leak|paint|tile|door|window|plumb|electric|ceiling|wall|kitchen|bathroom|bedroom|balcony|villa|apartment/gi;

/** False for clearly unrelated PDFs, so they never cost an AI request. Arabic reports go straight to the AI check. */
export function looksLikeReport(text: string): boolean {
  const found = new Set((text.match(REPORT_WORDS) ?? []).map((w) => w.toLowerCase()));
  return found.size >= 3 || /\p{Script=Arabic}/u.test(text);
}

/** Same question typed again, ignoring capitals, spaces and punctuation. */
export function normalizeQuestion(question: string): string {
  return question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const STOP_WORDS = new Set(
  "the and are any all can you for was were has have does did this that there what which where when why how who many much please tell show explain about with from report defect defects issue issues problem problems found marked".split(" "),
);

/** Reports are usually in English: Arabic word stems → what to look for in the report. */
const ARABIC_TERMS: Array<[stem: string, english: string[]]> = [
  ["تسر", ["leak", "water"]], ["رطوب", ["moist", "damp"]], ["ماء", ["water"]], ["مياه", ["water"]],
  ["مطبخ", ["kitchen"]], ["حمام", ["bath", "toilet", "shower"]], ["غرف", ["room"]], ["نوم", ["bedroom"]],
  ["صال", ["living"]], ["شرف", ["balcony"]], ["بلكون", ["balcony"]], ["سقف", ["ceiling", "roof"]], ["سطح", ["roof"]],
  ["جدار", ["wall"]], ["حائط", ["wall"]], ["أرضي", ["floor"]], ["ارضي", ["floor"]], ["بلاط", ["tile"]],
  ["باب", ["door"]], ["أبواب", ["door"]], ["ابواب", ["door"]], ["نافذ", ["window"]], ["نوافذ", ["window"]], ["شباك", ["window"]],
  ["كهرب", ["electric", "socket", "light"]], ["إضاء", ["light"]], ["سباك", ["plumb", "drain"]], ["صرف", ["drain"]],
  ["تكييف", ["hvac", "air", "ac"]], ["مكيف", ["hvac", "air", "ac"]], ["دهان", ["paint"]], ["طلاء", ["paint"]],
  ["شق", ["crack"]], ["تشقق", ["crack"]], ["خزان", ["cabinet", "wardrobe", "tank"]], ["زجاج", ["glass"]], ["حديق", ["garden", "landscape"]],
];

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** `\b` only knows Latin letters in JavaScript. */
const WORD_START = "(?<![\\p{L}\\p{N}_])";
const WORD_END = "(?![\\p{L}\\p{N}_])";

/** Search patterns for a question. The first 4 letters, so "leakage" also finds "leak" and "leaking". */
function questionPatterns(question: string): Map<string, RegExp> {
  const patterns = new Map<string, RegExp>();
  const add = (word: string) => {
    const whole = /^\d+$/.test(word) || word.length === 2;
    const source = whole ? WORD_START + escapeRegExp(word) + WORD_END : WORD_START + escapeRegExp(word.slice(0, 4));
    patterns.set(source, new RegExp(source, "iu"));
  };
  for (const word of normalizeQuestion(question).split(" ")) {
    if (/^\d+$/.test(word)) add(word);
    else if (word.length >= 3 && !STOP_WORDS.has(word)) add(word);
    for (const [stem, english] of ARABIC_TERMS) if (word.includes(stem)) english.forEach(add);
  }
  return patterns;
}

/**
 * Picks the parts of the report that share words with the question, so a question does not
 * send the whole report again. Returns "" when nothing matches.
 */
export function pickReportParts(reportText: string, question: string): string {
  const parts = [""];
  for (const line of reportText.split("\n")) {
    if (parts[parts.length - 1].length > 700) parts.push("");
    parts[parts.length - 1] += `${line}\n`;
  }

  const scores = new Map<number, number>();
  for (const pattern of questionPatterns(question).values()) {
    const matches = parts.flatMap((part, i) => (pattern.test(part) ? [i] : []));
    // A word found in few parts says more than one found everywhere.
    for (const i of matches) scores.set(i, (scores.get(i) ?? 0) + Math.log(1 + parts.length / matches.length));
  }

  const best = [...scores].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([i]) => i);
  return best.sort((a, b) => a - b).map((i) => parts[i]).join("...\n").trim();
}

/** AI text → plain lines, without Markdown marks, bullets or numbering. React escapes them on screen. */
export function toLines(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .split("\n")
    .map((line) => line.trim().replace(/^#{1,6}\s*/, "").replace(/^[-*•]+\s*/, "").replace(/^\d+\.\s+/, ""))
    .filter(Boolean);
}

const HEADINGS: Array<[SummaryKey, RegExp]> = [
  ["critical", /^critical \/ failed defects\b/i],
  ["moderate", /^moderate defects\b/i],
  ["minor", /^minor defects\b/i],
  ["final", /^final summary\b/i],
];

/** Reads the fixed structure asked for in `summaryPrompt()`. Text in any other shape is shown as the final summary. */
export function parseSummary(text: string): SummarySection[] {
  const lines = toLines(text);
  const sections: SummarySection[] = [];
  for (const line of lines) {
    const heading = HEADINGS.find(([key, pattern]) => pattern.test(line) && !sections.some((s) => s.key === key));
    // A heading is "Name (Count: n):" or "Name:", so an item that starts with the same words is not one.
    const rest = heading ? line.replace(heading[1], "").match(/^\s*(?:\(\s*count\s*:\s*(\d*)[^)]*\))?\s*:\s*(.*)$/i) : null;
    if (heading && rest) sections.push({ key: heading[0], count: rest[1] ? Number(rest[1]) : null, items: rest[2] ? [rest[2]] : [] });
    else sections.at(-1)?.items.push(line);
  }
  const filled = sections.filter((s) => s.items.length);
  return filled.length ? filled : [{ key: "final", count: null, items: lines }];
}
