import { mkdtemp, readdir, readFile, rm, utimes } from "fs/promises";
import os from "os";
import path from "path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { pdfToText } = vi.hoisted(() => ({ pdfToText: vi.fn<(bytes: Uint8Array) => Promise<string>>() }));
vi.mock("@/lib/ai-report/pdf", async (orig) => ({ ...(await orig<typeof import("@/lib/ai-report/pdf")>()), pdfToText }));

import { POST as analyze } from "@/app/api/ai-report/analyze/route";
import { POST as ask } from "@/app/api/ai-report/question/route";
import { deleteExpiredReports } from "@/lib/ai-report/store";

const REPORT = "Snagging report. Kitchen: crack in the wall tile. Bathroom: water leak below the sink. Balcony door handle is loose. ".repeat(3);
const SUMMARY = "Critical / Failed Defects (Count: 1):\n- Leak\n\nFinal Summary:\n- Fix the leak.";

const aiFetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const aiSays = (text: string) => aiFetch.mockImplementation(async () => Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text }] }] }));
const aiFails = (status: number, code = "") => aiFetch.mockImplementation(async () => Response.json({ error: { code, message: "no" } }, { status }));
const promptOf = (call: number) => JSON.parse(String(aiFetch.mock.calls[call][1].body)).input as string;

let ip = 0;
let folder = "";
const headers = (o: { ip?: string; cookie?: string; site?: string }) => ({
  "x-real-ip": o.ip ?? `10.1.0.${++ip}`,
  ...(o.cookie ? { cookie: o.cookie } : {}),
  ...(o.site ? { "sec-fetch-site": o.site } : {}),
});
async function upload(o: { body?: BlobPart; ip?: string; cookie?: string; site?: string; locale?: string } = {}) {
  const form = new FormData();
  form.append("report", new File([o.body ?? "%PDF-1.7 test"], "r.pdf"));
  form.append("locale", o.locale ?? "en");
  const res = await analyze(new NextRequest("https://x/api/ai-report/analyze/", { method: "POST", headers: headers(o), body: form }));
  return { status: res.status, json: await res.json(), cookie: res.headers.get("set-cookie") ?? "" };
}
async function question(text: string, documentId: string, o: { ip?: string; cookie?: string; site?: string } = {}) {
  const res = await ask(new NextRequest("https://x/api/ai-report/question/", { method: "POST", headers: headers(o), body: JSON.stringify({ question: text, documentId }) }));
  return { status: res.status, json: await res.json() };
}
const pair = (setCookie: string) => setCookie.split(";")[0];

beforeAll(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), "ai-report-test-"));
  process.env.AI_REPORT_DIR = folder;
  vi.stubGlobal("fetch", aiFetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await rm(folder, { recursive: true, force: true });
});
beforeEach(() => {
  Object.assign(process.env, { AI_API_URL: "https://ai.test/v1", AI_API_KEY: "k", AI_MODEL: "m" });
  aiFetch.mockReset();
  pdfToText.mockReset().mockResolvedValue(REPORT);
  aiSays(SUMMARY);
});

describe("POST /api/ai-report/analyze", () => {
  it("returns the sorted defects and a private cookie, and never stores the cookie value", async () => {
    const r = await upload();
    expect(r.status).toBe(200);
    expect(r.json.sections[0]).toEqual({ key: "critical", count: 1, items: ["Leak"] });
    expect(r.cookie).toMatch(/HttpOnly/i);
    expect(r.cookie).toMatch(/SameSite=strict/i);
    const id = pair(r.cookie).split("=")[1];
    expect((await readdir(folder)).join()).not.toContain(id);
  });

  it("refuses files that are not a readable snagging report, without an AI request", async () => {
    expect((await upload({ body: "hello" })).json.error).toBe("not_pdf");
    pdfToText.mockResolvedValue("");
    expect((await upload()).json.error).toBe("no_text");
    pdfToText.mockResolvedValue("crack wall door ".repeat(20_000));
    expect((await upload()).json.error).toBe("too_long");
    pdfToText.mockResolvedValue("Invoice for office chairs. ".repeat(20));
    expect((await upload()).json.error).toBe("not_a_report");
    pdfToText.mockRejectedValue(new Error("ENOENT"));
    expect((await upload()).json.error).toBe("busy");
    expect(aiFetch).not.toHaveBeenCalled();
  });

  it("refuses a too large or missing file and a request from another site", async () => {
    const big = new NextRequest("https://x/", { method: "POST", headers: { "content-length": String(40 * 1024 * 1024) }, body: "x" });
    expect((await analyze(big)).status).toBe(413);
    const none = new NextRequest("https://x/", { method: "POST", body: new FormData() });
    expect((await (await analyze(none)).json()).error).toBe("no_file");
    expect((await upload({ site: "cross-site" })).status).toBe(403);
  });

  it("answers the same PDF from the saved report", async () => {
    const first = await upload();
    const again = await upload({ cookie: pair(first.cookie) });
    expect(again.json).toEqual(first.json);
    expect(aiFetch).toHaveBeenCalledOnce();
  });

  it("asks for Arabic on the Arabic page and keeps the report as data", async () => {
    await upload({ locale: "ar" });
    expect(promptOf(0)).toContain("in Arabic");
    expect(promptOf(0)).toContain(`<report>\n${REPORT.trim()}\n</report>`);
  });

  it("allows 5 reports a day, and a failed AI request does not count", async () => {
    aiFails(400);
    expect((await upload({ ip: "7.7.7.7" })).json.error).toBe("busy");
    aiSays(SUMMARY);
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await upload({ ip: "7.7.7.7" })).status);
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it("reports the AI's own check, a used-up limit and missing settings", async () => {
    aiSays("NOT_A_SNAGGING_REPORT");
    expect((await upload()).json.error).toBe("not_a_report");
    aiFails(429, "insufficient_quota");
    expect((await upload()).json.error).toBe("ai_limit");
    expect(aiFetch).toHaveBeenCalledTimes(2); // no second try when the credit is used up
    delete process.env.AI_API_KEY;
    expect((await upload()).json.error).toBe("busy");
  });

  it("tries once more when the AI service is down", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    aiFetch.mockRejectedValueOnce(new Error("down"));
    const pending = upload();
    await vi.waitFor(() => expect(aiFetch).toHaveBeenCalledOnce());
    await vi.advanceTimersByTimeAsync(2000);
    expect((await pending).status).toBe(200);
    vi.useRealTimers();
  });
});

describe("POST /api/ai-report/question", () => {
  async function open() {
    const r = await upload();
    aiFetch.mockClear();
    return { id: r.json.documentId as string, cookie: pair(r.cookie) };
  }

  it("answers from the report and reuses the answer for the same question", async () => {
    const { id, cookie } = await open();
    aiSays("- Kitchen\n- Bathroom");
    expect((await question("Where are the defects?", id, { cookie })).json).toEqual({ ok: true, lines: ["Kitchen", "Bathroom"] });
    expect((await question("where are the DEFECTS", id, { cookie })).json.lines).toEqual(["Kitchen", "Bathroom"]);
    expect(aiFetch).toHaveBeenCalledOnce();
    aiSays("OUTSIDE_REPORT");
    expect((await question("Who won the match?", id, { cookie })).json).toEqual({ ok: true, lines: null });
    expect(promptOf(1)).toContain("Previous Question: Where are the defects?");
  });

  it("sends only the matching parts of a long report", async () => {
    pdfToText.mockResolvedValue(`${"Bedroom wall paint mark on the surface\n".repeat(300)}Kitchen sink water leak\n${"Door paint scratch\n".repeat(200)}`);
    const { id, cookie } = await open();
    await question("Any leakage?", id, { cookie });
    expect(promptOf(0)).toContain("Kitchen sink water leak");
    expect(promptOf(0).length).toBeLessThan(5000);
    // No match: the parts for the question before it, so a follow-up still makes sense
    await question("Can you explain?", id, { cookie });
    expect(promptOf(1)).toContain("Kitchen sink water leak");
  });

  it("refuses bad questions, other visitors' reports and other sites", async () => {
    const { id, cookie } = await open();
    expect((await question("??", id, { cookie })).json.error).toBe("bad_question");
    expect((await question("12345", id, { cookie })).json.error).toBe("bad_question");
    expect((await question("a".repeat(221), id, { cookie })).json.error).toBe("long_question");
    expect((await question("Any leaks?", "../../etc/passwd", { cookie })).json.error).toBe("bad_question");
    expect((await question("Any leaks?", id)).json.error).toBe("expired");
    expect((await question("Any leaks?", id, { cookie: "pi_report=../x" })).json.error).toBe("expired");
    expect((await question("Any leaks?", id, { cookie, site: "cross-site" })).status).toBe(403);
    expect(aiFetch).not.toHaveBeenCalled();
  });

  it("allows 10 questions per report and 30 a day", async () => {
    const o = { ip: "8.8.8.8" };
    let doc = await open();
    aiSays("Yes");
    for (let i = 0; i < 10; i++) expect((await question(`Leak number ${i}?`, doc.id, { ...o, cookie: doc.cookie })).status).toBe(200);
    expect((await question("One more?", doc.id, { ...o, cookie: doc.cookie })).json.error).toBe("report_questions");
    for (let r = 0; r < 2; r++) {
      doc = await open();
      for (let i = 0; i < 10; i++) await question(`Leak number ${i}?`, doc.id, { ...o, cookie: doc.cookie });
    }
    doc = await open();
    expect((await question("Any leaks?", doc.id, { ...o, cookie: doc.cookie })).json.error).toBe("daily_questions");
  });

  it("forgets a report after its hour and deletes the file", async () => {
    const { id, cookie } = await open();
    const old = new Date(Date.now() - 2 * 60 * 60_000);
    for (const name of await readdir(folder)) await utimes(path.join(folder, name), old, old);
    expect((await question("Any leaks?", id, { cookie })).json.error).toBe("expired");
    await deleteExpiredReports();
    expect(await readdir(folder)).toEqual([]);
  });
});

it("the AI provider is not named in the public code", async () => {
  const files = (await readdir("src", { recursive: true })).filter((f) => /\.(ts|tsx|css)$/.test(f)).map((f) => path.join("src", f));
  const docs = ["AGENTS.md", ".env.example", "docs/ai-report.md"];
  for (const f of [...files, ...docs]) expect(await readFile(f, "utf8"), f).not.toMatch(new RegExp(["open\\s?a", "i\\b|\\bg", "pt\\b|\\bg", "pt-"].join(""), "i"));
});
