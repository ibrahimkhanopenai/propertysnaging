import "server-only";
import { spawn } from "child_process";

const TIMEOUT_MS = 20_000;
const MAX_TEXT_BYTES = 20 * 1024 * 1024;

/** A PDF starts with "%PDF-", sometimes after a few stray bytes. */
export const isPdf = (bytes: Uint8Array) => Buffer.from(bytes.subarray(0, 1024)).includes("%PDF-");

/**
 * Text of a PDF through the `pdftotext` program (package poppler-utils). The file goes in through a pipe,
 * so it is never written to disk. "" = the PDF cannot be read. Rejects when the program itself is missing.
 */
export function pdfToText(bytes: Uint8Array): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("pdftotext", ["-enc", "UTF-8", "-", "-"], { stdio: ["pipe", "pipe", "ignore"], timeout: TIMEOUT_MS, killSignal: "SIGKILL" });
    const chunks: Buffer[] = [];
    let size = 0;
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_TEXT_BYTES) child.kill("SIGKILL");
      else chunks.push(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => resolve(code === 0 ? Buffer.concat(chunks).toString("utf8") : ""));
    // The program may stop reading early on a broken PDF
    child.stdin.on("error", () => {});
    child.stdin.end(bytes);
  });
}
