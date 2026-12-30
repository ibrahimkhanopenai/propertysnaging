import { Icon, type IconName } from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/dictionaries";
import type { SummaryKey, SummarySection } from "@/lib/ai-report/types";
import { cn } from "@/lib/utils";

const look: Record<SummaryKey, { icon: IconName; tag: string }> = {
  critical: { icon: "bolt", tag: "bg-snag text-white" },
  moderate: { icon: "search", tag: "bg-brand-tint text-brand-dark" },
  minor: { icon: "check", tag: "bg-mist text-muted" },
  final: { icon: "file", tag: "bg-ink text-white" },
};

export function ReportSummary({ t, sections, waHref }: { t: Dictionary["aiReport"]["box"]; sections: SummarySection[]; waHref: string }) {
  return (
    <div className="flex flex-col gap-3 bg-white p-4 md:p-5">
      <div>
        <h3 className="font-display text-lg font-extrabold">{t.summaryTitle}</h3>
        <p className="text-sm text-muted">{t.summaryText}</p>
      </div>
      {sections.map((s) => (
        <section key={s.key} className="overflow-hidden rounded-2xl border border-line">
          <h4 className="flex items-center gap-2.5 border-b border-line px-3.5 py-2.5 font-display text-[15px] font-bold">
            <span aria-hidden="true" className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-full", look[s.key].tag)}>
              <Icon name={look[s.key].icon} size={14} />
            </span>
            <span className="flex-1">{t.sections[s.key]}</span>
            {s.count === null ? null : <span className={cn("min-w-7 rounded-full px-2 py-0.5 text-center text-sm tabular-nums", look[s.key].tag)}>{s.count}</span>}
          </h4>
          <AnswerLines lines={s.items} className="px-3.5 py-3" />
        </section>
      ))}
      <div className="flex flex-col items-start gap-3 rounded-2xl bg-ink p-4 text-white">
        <div>
          <p className="font-display font-bold">{t.ctaTitle}</p>
          <p className="mt-0.5 text-sm text-zinc-300">{t.ctaText}</p>
        </div>
        <a href={waHref} target="_blank" rel="noopener noreferrer" data-track="ai_report" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-wa px-5 text-[15px] font-semibold hover:bg-wa-dark">
          <Icon name="whatsapp" size={18} />
          {t.ctaButton}
        </a>
      </div>
    </div>
  );
}

/** One line is a sentence, more are a list. `dir="auto"`: an English report stays left-to-right on the Arabic page. */
export function AnswerLines({ lines, className }: { lines: string[]; className?: string }) {
  if (lines.length === 1) return <p dir="auto" className={cn("text-[15px] leading-relaxed", className)}>{lines[0]}</p>;
  return (
    <ul className={cn("flex flex-col gap-1.5 text-[15px] leading-relaxed", className)}>
      {lines.map((line, i) => (
        <li key={i} dir="auto" className="ms-4 list-disc marker:text-brand">{line}</li>
      ))}
    </ul>
  );
}
