import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { askAi } from "@/lib/ai-report/ai-service";
import { OUTSIDE_REPORT, questionPrompt } from "@/lib/ai-report/prompts";
import { ANSWER_TIME_MS, fail, isFromOtherSite, visitorIp, withSession } from "@/lib/ai-report/request";
import { getReport, REPORT_COOKIE, saveReport, type StoredReport } from "@/lib/ai-report/store";
import { normalizeQuestion, pickReportParts, toLines } from "@/lib/ai-report/text";
import { MAX_QUESTION_CHARS, MAX_QUESTIONS_PER_REPORT, MIN_QUESTION_CHARS } from "@/lib/ai-report/types";
import { createDailyQuota } from "@/lib/rate-limit";

const schema = z.object({ question: z.string().trim(), documentId: z.string().regex(/^[a-f0-9]{32}$/) });

// 30 questions a day / IP
const quota = createDailyQuota(30);

/** Only the matching parts of a long report are sent, not the whole report. */
function partsFor(report: StoredReport, question: string): string {
  if (report.text.length <= 6000) return report.text;
  const last = report.history.at(-1);
  // "And in the bedroom?" may only make sense with the question before it
  return pickReportParts(report.text, question) || (last ? pickReportParts(report.text, last.question) : "") || report.text.slice(0, 1500);
}

/** One question about the visitor's own report. See docs/ai-report.md. */
export async function POST(req: NextRequest) {
  if (isFromOtherSite(req.headers)) return fail("invalid");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_question");
  const { question, documentId } = parsed.data;
  if (question.length < MIN_QUESTION_CHARS || !/\p{L}/u.test(question)) return fail("bad_question");
  if (question.length > MAX_QUESTION_CHARS) return fail("long_question");

  const sessionId = req.cookies.get(REPORT_COOKIE)?.value;
  const report = await getReport(sessionId, documentId);
  if (!sessionId || !report) return fail("expired");

  // The same question again: use the saved answer, without a new AI request
  const repeated = report.history.find((h) => normalizeQuestion(h.question) === normalizeQuestion(question));
  if (repeated) {
    await saveReport(sessionId, documentId, report);
    return withSession(NextResponse.json({ ok: true, lines: repeated.lines }), sessionId);
  }

  if (report.history.length >= MAX_QUESTIONS_PER_REPORT) return fail("report_questions");
  const ip = visitorIp(req.headers);
  if (!quota.take(ip)) return fail("daily_questions");

  const prompt = questionPrompt({ summary: report.summary, reportParts: partsFor(report, question), history: report.history.slice(-2), question });
  const ai = await askAi(prompt, Date.now() + ANSWER_TIME_MS);
  if (!ai.ok) {
    quota.giveBack(ip);
    return fail(ai.limitReached ? "ai_limit" : "busy");
  }

  const lines = ai.text.includes(OUTSIDE_REPORT) ? null : toLines(ai.text);
  report.history.push({ question, answer: ai.text, lines });
  await saveReport(sessionId, documentId, report);
  return withSession(NextResponse.json({ ok: true, lines }), sessionId);
}
