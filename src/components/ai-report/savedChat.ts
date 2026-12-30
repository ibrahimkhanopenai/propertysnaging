import { CHAT_LIFETIME_MS, type SummarySection } from "@/lib/ai-report/types";

/** The report on screen and its chat. Kept only in this browser, for one hour after the last message. */
export type ChatMessage = { from: "visitor"; text: string; time: number } | { from: "report"; lines: string[] | null; time: number };
export type ReportChat = { documentId: string; fileName: string; sections: SummarySection[]; messages: ChatMessage[] };

const KEY = "pi_report_chat";

export function saveChat(chat: ReportChat) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), chat }));
  } catch {} // storage is full or blocked: the chat still works until the page is closed
}

export function loadChat(): ReportChat | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { savedAt: number; chat: ReportChat } | null;
    if (saved && Date.now() - saved.savedAt < CHAT_LIFETIME_MS) return saved.chat;
    localStorage.removeItem(KEY);
  } catch {}
  return null;
}
