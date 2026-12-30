import { NextResponse, type NextRequest } from "next/server";
import { isLocale } from "@/i18n/config";
import { askAi } from "@/lib/ai-report/ai-service";
import { isPdf, pdfToText } from "@/lib/ai-report/pdf";
import { NOT_A_REPORT, summaryPrompt } from "@/lib/ai-report/prompts";
import { ANSWER_TIME_MS, fail, isFromOtherSite, visitorIp, withSession } from "@/lib/ai-report/request";
import { getReport, newSessionId, REPORT_COOKIE, reportId, saveReport, scheduleCleanup } from "@/lib/ai-report/store";
import { cleanReportText, looksLikeReport, parseSummary } from "@/lib/ai-report/text";
import { MAX_PDF_BYTES } from "@/lib/ai-report/types";
import { createDailyQuota } from "@/lib/rate-limit";

const MIN_TEXT_CHARS = 200;
const MAX_TEXT_CHARS = 300_000;

// 5 reports a day / IP (single server — see src/lib/rate-limit.ts)
const quota = createDailyQuota(5);

/** PDF snagging report → defects sorted by severity. See docs/ai-report.md. */
export async function POST(req: NextRequest) {
  if (isFromOtherSite(req.headers)) return fail("invalid");
  // Refused before the body is read into memory. 1 MB more than a file, for the rest of the form.
  if (Number(req.headers.get("content-length")) > MAX_PDF_BYTES + 1024 * 1024) return fail("too_large");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("no_file");
  }
  const deadline = Date.now() + ANSWER_TIME_MS;
  const file = form.get("report");
  const localeField = String(form.get("locale") ?? "");
  const locale = isLocale(localeField) ? localeField : "en";
  if (!(file instanceof File) || !file.size) return fail("no_file");
  if (file.size > MAX_PDF_BYTES) return fail("too_large");

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdf(bytes)) return fail("not_pdf");

  let text: string;
  try {
    text = cleanReportText(await pdfToText(bytes));
  } catch (e) {
    console.error("[ai-report] pdftotext did not start (is poppler-utils installed?)", e);
    return fail("busy");
  }
  if (text.length < MIN_TEXT_CHARS) return fail("no_text");
  if (text.length > MAX_TEXT_CHARS) return fail("too_long");
  if (!looksLikeReport(text)) return fail("not_a_report");

  const sessionId = req.cookies.get(REPORT_COOKIE)?.value || newSessionId();
  const documentId = reportId(text, locale);

  // The same PDF again: show the saved result, without a new AI request
  const saved = await getReport(sessionId, documentId);
  if (saved) {
    await saveReport(sessionId, documentId, saved);
    return withSession(NextResponse.json({ ok: true, documentId, sections: saved.sections }), sessionId);
  }

  const ip = visitorIp(req.headers);
  if (!quota.take(ip)) return fail("daily_reports");

  const ai = await askAi(summaryPrompt(text, locale), deadline);
  if (!ai.ok) {
    quota.giveBack(ip); // a failure on our side does not use up the visitor's limit
    return fail(ai.limitReached ? "ai_limit" : "busy");
  }
  if (ai.text.includes(NOT_A_REPORT)) return fail("not_a_report");

  const sections = parseSummary(ai.text);
  await saveReport(sessionId, documentId, { text, summary: ai.text, sections, history: [] });
  scheduleCleanup();
  return withSession(NextResponse.json({ ok: true, documentId, sections }), sessionId);
}
