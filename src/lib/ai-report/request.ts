import "server-only";
import { NextResponse } from "next/server";
import { clientIp } from "@/lib/rate-limit";
import { REPORT_COOKIE } from "./store";
import { CHAT_LIFETIME_MS, type ReportError } from "./types";

/** The web server gives up after 60 seconds, so an answer must be ready before that. */
export const ANSWER_TIME_MS = 55_000;

const statusFor: Partial<Record<ReportError, number>> = {
  invalid: 403, too_large: 413, daily_reports: 429, daily_questions: 429, report_questions: 429, expired: 410, ai_limit: 503, busy: 503,
};

export const fail = (error: ReportError) => NextResponse.json({ ok: false, error }, { status: statusFor[error] ?? 422 });

/** Browsers say where a request comes from: another site must not use up a visitor's limits. */
export const isFromOtherSite = (headers: Headers) => !["same-origin", null].includes(headers.get("sec-fetch-site"));

/** nginx sets x-real-ip itself; a visitor can fake the first x-forwarded-for entry, and each AI request costs money. */
export const visitorIp = (headers: Headers) => headers.get("x-real-ip")?.trim() || clientIp(headers);

/** Remembers the visitor's reports for one more hour. Not readable by scripts, sent only to this API. */
export function withSession<T extends NextResponse>(res: T, sessionId: string): T {
  res.cookies.set(REPORT_COOKIE, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/ai-report",
    maxAge: CHAT_LIFETIME_MS / 1000 + 300,
  });
  return res;
}
