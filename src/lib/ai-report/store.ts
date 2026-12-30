import "server-only";
import crypto from "crypto";
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from "fs/promises";
import path from "path";
import { CHAT_LIFETIME_MS, type SummarySection } from "./types";

/**
 * The text of each visitor's reports, kept on the server for the length of a chat and then deleted.
 * Files, not memory: route handlers don't share memory, and a deploy must not end open chats.
 * The PDF itself is never stored, and nothing here goes to MySQL. The folder is next to the uploads
 * folder, never inside it (uploads are public).
 */
export type StoredReport = {
  text: string;
  /** The AI's own words, sent back to it with each question */
  summary: string;
  sections: SummarySection[];
  history: Array<{ question: string; answer: string; lines: string[] | null }>;
};
type Session = Record<string, StoredReport>;

export const REPORT_COOKIE = "pi_report";
const MAX_REPORTS = 3;
/** A little longer than the chat, so the last question of the hour still works */
const LIFETIME_MS = CHAT_LIFETIME_MS + 5 * 60_000;

const folder = () => path.resolve(process.env.AI_REPORT_DIR || "./storage/ai-reports");
const isId = (id: string | undefined): id is string => /^[a-f0-9]{64}$/.test(id ?? "");
/** The cookie value itself is not on disk, so the file names cannot be used to open a chat. */
const fileFor = (id: string) => path.join(folder(), `${crypto.createHash("sha256").update(id).digest("hex")}.json`);

export const newSessionId = () => crypto.randomBytes(32).toString("hex");
/** Same text and language = same id, so the same PDF continues its chat. */
export const reportId = (text: string, locale: string) => crypto.createHash("sha256").update(`${locale}|${text}`).digest("hex").slice(0, 32);

async function readSession(id: string | undefined): Promise<Session> {
  if (!isId(id)) return {};
  try {
    const file = fileFor(id);
    if (Date.now() - (await stat(file)).mtimeMs > LIFETIME_MS) return {};
    return JSON.parse(await readFile(file, "utf8")) as Session;
  } catch {
    return {}; // no session yet
  }
}

async function writeSession(id: string, session: Session) {
  await mkdir(folder(), { recursive: true, mode: 0o700 });
  const file = fileFor(id);
  const temp = `${file}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  await writeFile(temp, JSON.stringify(session), { mode: 0o600 });
  await rename(temp, file);
}

export async function getReport(sessionId: string | undefined, documentId: string): Promise<StoredReport | null> {
  const session = await readSession(sessionId);
  return Object.hasOwn(session, documentId) ? session[documentId] : null;
}

/** Saves a report as the newest one and keeps the last few. Also restarts the hour. */
export async function saveReport(sessionId: string, documentId: string, report: StoredReport) {
  const session = await readSession(sessionId);
  delete session[documentId];
  const kept = [...Object.entries(session), [documentId, report] as const].slice(-MAX_REPORTS);
  await writeSession(sessionId, Object.fromEntries(kept));
}

/** Deletes report files whose hour is over. */
export async function deleteExpiredReports(now = Date.now()) {
  const names = await readdir(folder()).catch(() => []);
  await Promise.all(
    names.map(async (name) => {
      const file = path.join(folder(), name);
      try {
        if (now - (await stat(file)).mtimeMs > LIFETIME_MS) await unlink(file);
      } catch {} // already gone
    }),
  );
}

/** Cleans up now and again after this visitor's hour, so a report does not wait for the next visitor to be deleted. */
export function scheduleCleanup() {
  void deleteExpiredReports();
  setTimeout(() => void deleteExpiredReports(), LIFETIME_MS + 60_000).unref();
}
