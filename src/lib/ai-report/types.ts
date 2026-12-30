/** Shared by the API routes and the browser. Limits here must match docs/ai-report.md and the FAQ copy. */
export const MAX_PDF_BYTES = 30 * 1024 * 1024;
export const MIN_QUESTION_CHARS = 3;
export const MAX_QUESTION_CHARS = 220;
export const MAX_QUESTIONS_PER_REPORT = 10;
/** A chat can be reopened for one hour after its last message. */
export const CHAT_LIFETIME_MS = 60 * 60_000;

export type SummaryKey = "critical" | "moderate" | "minor" | "final";
export type SummarySection = { key: SummaryKey; count: number | null; items: string[] };

/** Every error the API can return. The visitor sees `dict.aiReport.errors[code]`. */
export const reportErrors = [
  "invalid", "no_file", "not_pdf", "too_large", "no_text", "too_long", "not_a_report", "daily_reports",
  "bad_question", "long_question", "expired", "report_questions", "daily_questions", "ai_limit", "busy",
] as const;
export type ReportError = (typeof reportErrors)[number];

export type AnalyzeResponse = { ok: true; documentId: string; sections: SummarySection[] } | { ok: false; error: ReportError };
/** `lines: null` = the question is not about the uploaded report. */
export type QuestionResponse = { ok: true; lines: string[] | null } | { ok: false; error: ReportError };
