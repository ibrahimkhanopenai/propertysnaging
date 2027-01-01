"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { MAX_PDF_BYTES, MAX_QUESTION_CHARS, type AnalyzeResponse, type QuestionResponse } from "@/lib/ai-report/types";
import { cn } from "@/lib/utils";
import { AnswerLines, ReportSummary } from "./ReportSummary";
import { loadChat, saveChat, type ChatMessage, type ReportChat } from "./savedChat";

type T = Dictionary["aiReport"];
type ErrorKey = keyof T["errors"];

/** An answer from the API, or "network" when there is no connection or an error page came back instead. */
async function send<R extends AnalyzeResponse | QuestionResponse>(path: string, init: RequestInit): Promise<R | { ok: false; error: ErrorKey }> {
  try {
    return (await (await fetch(path, { method: "POST", ...init })).json()) as R;
  } catch {
    return { ok: false, error: "network" };
  }
}

/**
 * Upload box, defect summary and chat about the report (docs/ai-report.md).
 * `compact` (homepage slide): the summary and chat replace the upload form, in a fixed height.
 * Otherwise (analyzer page) they open below it.
 */
export function ReportAnalyzer({ t, locale, waHref, compact = false }: { t: Pick<T, "box" | "errors">; locale: Locale; waHref: string; compact?: boolean }) {
  const b = t.box;
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [chat, setChat] = useState<ReportChat | null>(null);
  /** Compact only: the upload form is open while a chat waits behind it */
  const [adding, setAdding] = useState(false);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState<ChatMessage | null>(null);
  const [chatError, setChatError] = useState<ErrorKey | null>(null);

  const fileInput = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const questionInput = useRef<HTMLInputElement>(null);
  /** The report on screen now: an answer that arrives after a new report must not land in its chat */
  const openReport = useRef<string | null>(null);

  function openChat(next: ReportChat) {
    openReport.current = next.documentId;
    setChat(next);
  }

  // After the first render, so the server and browser HTML match
  useEffect(() => {
    const saved = loadChat();
    if (saved) openChat(saved);
  }, []);

  const chatOpen = chat !== null && !adding;
  const messageCount = (chat?.messages.length ?? 0) + (pending ? 1 : 0);
  useEffect(() => {
    const el = scroller.current;
    // In the compact box the summary is the start of the chat, so a new report opens there
    if (el) el.scrollTop = messageCount ? el.scrollHeight : 0;
  }, [chatOpen, chat?.documentId, messageCount, chatError]);

  async function onUpload(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    const problem: ErrorKey | null = !file ? "no_file" : !/\.pdf$/i.test(file.name) ? "not_pdf" : file.size > MAX_PDF_BYTES ? "too_large" : null;
    setError(problem);
    if (problem || !file) return;

    // The current chat stays until the new report is ready, so a failed upload loses nothing
    setLoading(true);
    const body = new FormData();
    body.append("report", file);
    body.append("locale", locale);
    const res = await send<AnalyzeResponse>("/api/ai-report/analyze/", { body });
    setLoading(false);
    if (!res.ok) return setError(res.error);

    // The same PDF gets the same id, so its chat goes on. A new PDF starts a new chat.
    const messages = chat?.documentId === res.documentId ? chat.messages : [];
    const next: ReportChat = { documentId: res.documentId, fileName: file.name, sections: res.sections, messages };
    saveChat(next);
    if (!messages.length) {
      setPending(null);
      setChatError(null);
    }
    openChat(next);
    setAdding(false);
    setFile(null);
    if (fileInput.current) fileInput.current.value = "";
    requestAnimationFrame(() => {
      if (compact) scroller.current?.focus({ preventScroll: true });
      else panel.current?.scrollIntoView({ block: "start" });
    });
  }

  async function onAsk(e: React.FormEvent) {
    e.preventDefault();
    const text = question.trim();
    if (!text || !chat || pending) return;
    const asked: ChatMessage = { from: "visitor", text, time: Date.now() };
    setChatError(null);
    setPending(asked);
    setQuestion("");

    const res = await send<QuestionResponse>("/api/ai-report/question/", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: text, documentId: chat.documentId }),
    });
    if (openReport.current !== chat.documentId) return;
    setPending(null);
    if (!res.ok) {
      // Put the question back into the box so it can be sent again
      setQuestion((typed) => typed || text);
      setChatError(res.error);
      return;
    }
    const next: ReportChat = { ...chat, messages: [...chat.messages, asked, { from: "report", lines: res.lines, time: Date.now() }] };
    saveChat(next);
    setChat(next);
  }

  function startNewReport() {
    setAdding(true);
    setError(null);
    requestAnimationFrame(() => fileInput.current?.focus({ preventScroll: true }));
  }

  function backToChat() {
    setAdding(false);
    requestAnimationFrame(() => questionInput.current?.focus({ preventScroll: true }));
  }

  const inUse = loading || chat !== null || file !== null;
  const summary = chat ? <ReportSummary t={b} sections={chat.sections} waHref={waHref} /> : null;

  return (
    // Session recordings (Clarity) must not show the visitor's report or chat
    <div data-report-box="" data-in-use={inUse ? "" : undefined} data-clarity-mask="true" className="flex w-full flex-col gap-5">
      {compact && chatOpen ? null : (
        <div className="overflow-hidden rounded-[24px] border border-line bg-white shadow-[0_24px_60px_rgba(10,10,10,0.12)]">
          <p className="bg-ink px-5 py-4 text-center font-display text-lg font-bold leading-snug text-white text-balance md:text-xl">
            {b.bannerTop}
            <span className="block text-[clamp(1.8rem,3vw,2.3rem)] font-extrabold leading-tight tracking-[-0.02em] text-brand-light">{b.bannerMain}</span>
          </p>
          <div className="flex flex-col gap-3.5 p-4 md:p-6">
            {adding ? (
              <button type="button" onClick={backToChat} className="inline-flex min-h-11 items-center gap-2 self-start text-[15px] font-semibold hover:underline">
                <Icon name="arrow" size={16} className="rotate-180 rtl:rotate-0" />
                {b.back}
              </button>
            ) : null}
            <div>
              <p className="font-display text-base font-bold">{b.title}</p>
              <p className="text-[15px] text-muted">{b.text}</p>
            </div>
            <form onSubmit={onUpload} noValidate className="flex flex-col gap-3.5">
              <label
                onDragEnter={() => setDragging(true)}
                onDragLeave={() => setDragging(false)}
                onDrop={() => setDragging(false)}
                className={cn(
                  "relative flex cursor-pointer items-center gap-4 rounded-2xl border-[1.5px] p-4 transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20",
                  file || dragging ? "border-brand bg-brand-tint" : "border-dashed border-brand-line bg-white hover:bg-brand-tint",
                )}
              >
                {/* Covers the whole box, so a PDF can also be dropped on it */}
                <input
                  ref={fileInput}
                  type="file"
                  name="report"
                  accept=".pdf,application/pdf"
                  aria-label={b.fileLabel}
                  disabled={loading}
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setError(null);
                  }}
                  className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-default"
                />
                <span aria-hidden="true" className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand-dark">
                  <Icon name="file" size={24} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="break-words font-semibold leading-snug [overflow-wrap:anywhere]">{file ? file.name : b.choose}</span>
                  <span className="text-sm text-muted">
                    {file ? (
                      <>
                        <span dir="ltr">{(file.size / 1048576).toFixed(1)}MB</span> · {b.tapToChange}
                      </>
                    ) : (
                      b.chooseMeta
                    )}
                  </span>
                </span>
              </label>
              <button type="submit" disabled={loading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-ink font-semibold text-white transition-colors hover:bg-ink-soft disabled:opacity-70">
                <Icon name="spark" size={18} />
                {loading ? b.submitting : b.submit}
              </button>
              <p className="flex gap-2 text-[13px] leading-relaxed text-muted">
                <Icon name="shield" size={16} className="mt-0.5 shrink-0" />
                <span>{loading ? b.noteLoading : b.note}</span>
              </p>
            </form>
            <div role="status" className="empty:-mt-3.5">
              {loading ? (
                <p className="flex items-center gap-3 rounded-xl bg-mist px-4 py-3 text-[15px] font-semibold">
                  <span aria-hidden="true" className="size-5 shrink-0 animate-spin rounded-full border-[2.5px] border-ink border-t-transparent" />
                  {b.loading}
                </p>
              ) : null}
            </div>
            {error ? <p role="alert" className="rounded-xl bg-snag/10 px-4 py-3 text-[15px] text-snag">{t.errors[error]}</p> : null}
          </div>
        </div>
      )}

      {chat && chatOpen ? (
        <div ref={panel} className="flex scroll-mt-28 flex-col gap-5">
          {compact ? null : <div className="overflow-hidden rounded-[24px] border border-line shadow-[0_24px_60px_rgba(10,10,10,0.08)]">{summary}</div>}
          <div className={cn("flex flex-col overflow-hidden rounded-[24px] border border-line bg-mist shadow-[0_24px_60px_rgba(10,10,10,0.12)]", compact ? "h-[28rem] md:h-[32rem]" : "h-[34rem]")}>
            <div className="flex items-center gap-3 bg-ink px-4 py-3 text-white">
              <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-ink">
                <Icon name="spark" size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display font-bold leading-tight">{b.assistant}</p>
                <p className="truncate text-[13px] text-zinc-300" dir="auto">{pending ? b.typing : chat.fileName}</p>
              </div>
              {compact ? (
                <button type="button" onClick={startNewReport} className="min-h-11 shrink-0 rounded-full border border-white/40 px-4 text-sm font-semibold hover:border-white">{b.newReport}</button>
              ) : null}
            </div>
            <div ref={scroller} tabIndex={0} role="region" aria-label={b.chatLabel} className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-offset-[-3px]">
              {compact ? summary : null}
              <div role="log" className="flex flex-col gap-2.5 p-4">
                <Bubble>{b.greeting}</Bubble>
                {[...chat.messages, ...(pending ? [pending] : [])].map((m, i) => (
                  <Bubble key={i} mine={m.from === "visitor"} time={m.time} locale={locale}>
                    {m.from === "visitor" ? m.text : m.lines ? <AnswerLines lines={m.lines} /> : b.outside}
                  </Bubble>
                ))}
                {pending ? (
                  <Bubble>
                    <span aria-hidden="true" className="flex gap-1 py-1.5">
                      {[0, 150, 300].map((delay) => (
                        <span key={delay} style={{ animationDelay: `${delay}ms` }} className="size-2 animate-bounce rounded-full bg-subtle" />
                      ))}
                    </span>
                  </Bubble>
                ) : null}
              </div>
            </div>
            {chatError ? <p role="alert" className="bg-white px-4 py-3 text-[15px] text-snag">{t.errors[chatError]}</p> : null}
            <form onSubmit={onAsk} noValidate className="flex items-center gap-2 border-t border-line bg-white p-3">
              {/* 16px text: iPhones zoom the page into anything smaller */}
              <input
                ref={questionInput}
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={MAX_QUESTION_CHARS}
                placeholder={b.questionPlaceholder}
                aria-label={b.questionLabel}
                autoComplete="off"
                dir="auto"
                className="h-12 min-w-0 flex-1 rounded-full border border-brand-line bg-white px-4 text-base outline-none rtl:text-right focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
              <button type="submit" disabled={pending !== null} aria-label={b.send} className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-ink text-white hover:bg-ink-soft disabled:opacity-60">
                <Icon name="arrow" size={20} className="rtl:rotate-180" />
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Bubble({ children, mine = false, time, locale }: { children: React.ReactNode; mine?: boolean; time?: number; locale?: Locale }) {
  return (
    <div className={cn("w-fit max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed [overflow-wrap:anywhere]", mine ? "self-end rounded-ee-sm bg-ink text-white" : "self-start rounded-ss-sm bg-white shadow-sm")}>
      <div dir="auto">{children}</div>
      {time ? <span className={cn("mt-1 block text-end text-[11px]", mine ? "text-zinc-400" : "text-subtle")}>{new Date(time).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}</span> : null}
    </div>
  );
}
