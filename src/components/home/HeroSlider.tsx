"use client";

import { useEffect, useRef, useState } from "react";
import { loadChat } from "@/components/ai-report/savedChat";
import { Icon } from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";

const SLIDE_MS = 5000;

/**
 * Homepage hero: main slide and AI report slide.
 * Changes every 5 s. Pauses on mouse hover, keyboard focus and hidden tabs, and stops for good after a touch,
 * any use of the report box, or with reduced motion. Slides only move out of view and stay mounted, so an
 * open chat or a waiting answer is never lost.
 */
export function HeroSlider({ slides, t, rtl }: { slides: [React.ReactNode, React.ReactNode]; t: Dictionary["aiReport"]["slider"]; rtl: boolean }) {
  const [current, setCurrent] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  /** Once true, only the visitor moves the slider */
  const [manual, setManual] = useState(false);
  /** Animate only after the opening slide is in place */
  const [animated, setAnimated] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const names = [t.first, t.second];

  useEffect(() => {
    // A visitor who comes back to a saved chat sees it first
    if (loadChat()) {
      setCurrent(1);
      setManual(true);
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setManual(true);
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setAnimated(true)));
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (manual || hovered || focused || tabHidden) return;
    const timer = setTimeout(() => setCurrent((c) => (c + 1) % slides.length), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [current, manual, hovered, focused, tabHidden, slides.length]);

  const move = (by: number) => setCurrent((c) => (c + by + slides.length) % slides.length);
  const stopIfReport = (e: React.SyntheticEvent) => {
    if ((e.target as Element).closest("[data-report-box]")) setManual(true);
  };

  const arrow = "inline-flex size-11 items-center justify-center rounded-full border border-line bg-white text-ink shadow-sm hover:border-ink";
  return (
    <section
      aria-roledescription="carousel"
      aria-label={t.label}
      className="relative overflow-clip bg-white"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
      onPointerDown={(e) => {
        // A touch has no hover to pause on
        if (e.pointerType !== "mouse") setManual(true);
        stopIfReport(e);
      }}
      onDragEnter={stopIfReport}
      onChange={stopIfReport}
      // Keyboard focus only: a mouse click also leaves focus behind on the button
      onFocus={(e) => setFocused(e.target.matches(":focus-visible"))}
      onBlur={() => setFocused(false)}
    >
      <div
        className={cn("flex", animated && "transition-transform duration-700 ease-out")}
        style={{ transform: `translateX(${(rtl ? 100 : -100) * current}%)` }}
        onTouchStart={(e) => {
          const typing = (e.target as Element).matches("input[type=text]");
          touch.current = e.touches.length === 1 && !typing ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
        }}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const x = e.changedTouches[0].clientX - touch.current.x;
          const y = e.changedTouches[0].clientY - touch.current.y;
          touch.current = null;
          if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) move(x < 0 === rtl ? -1 : 1);
        }}
      >
        {slides.map((slide, i) => (
          // Phones: the first slide keeps its own height, so it looks the same as without a slider, with the buttons below it
          <div key={i} role="group" aria-roledescription="slide" aria-label={names[i]} inert={i !== current} className={cn("grid w-full shrink-0", i === 0 && "max-md:items-start max-md:pb-16")}>
            {slide}
          </div>
        ))}
      </div>
      {/* Above the booking card, which overlaps the bottom of the hero */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[3.25rem] z-10 flex items-center justify-center gap-2 md:bottom-[4.25rem] *:pointer-events-auto">
        <button type="button" onClick={() => move(-1)} aria-label={t.previous} className={arrow}>
          <Icon name="arrow" size={18} className="rotate-180 rtl:rotate-0" />
        </button>
        {/* On white: the dots are hard to see on the photo */}
        <span className="inline-flex rounded-full border border-line bg-white px-2 shadow-sm">
          {names.map((name, i) => (
            <button key={name} type="button" onClick={() => setCurrent(i)} aria-label={name} aria-pressed={i === current} className="inline-flex h-11 items-center px-1.5">
              <span className={cn("h-2.5 rounded-full transition-all", i === current ? "w-7 bg-ink" : "w-2.5 bg-subtle/60")} />
            </button>
          ))}
        </span>
        <button type="button" onClick={() => move(1)} aria-label={t.next} className={arrow}>
          <Icon name="arrow" size={18} className="rtl:rotate-180" />
        </button>
      </div>
    </section>
  );
}
