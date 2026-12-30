import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AiReportHero } from "@/components/ai-report/AiReportHero";
import { Hero } from "@/components/home/Hero";
import { HeroSlider } from "@/components/home/HeroSlider";
import { BookingBar } from "@/components/home/BookingBar";
import { AboutSection } from "@/components/home/AboutSection";
import { DevelopersStrip } from "@/components/home/DevelopersStrip";
import { TrustSection } from "@/components/home/TrustSection";
import { ServicesGrid } from "@/components/home/ServicesGrid";
import { WhatWeInspect } from "@/components/home/WhatWeInspect";
import { PhotosSection } from "@/components/home/PhotosSection";
import { Findings } from "@/components/home/Findings";
import { SampleReportSection } from "@/components/home/SampleReportSection";
import { Process } from "@/components/home/Process";
import { WhyChoose } from "@/components/home/WhyChoose";
import { Emirates } from "@/components/home/Emirates";
import { ReviewsMarquee } from "@/components/home/ReviewsMarquee";
import { FinalCta } from "@/components/home/FinalCta";
import { Faq } from "@/components/pages/Faq";
import { getDictionary } from "@/i18n/dictionaries";
import { isLocale, localeDir, localePath } from "@/i18n/config";
import { buildMetadata } from "@/lib/seo";
import { getFaqs } from "@/lib/faqs";

/**
 * Homepage — section ORDER is a client requirement (docs/client-requirements.md §2):
 * Hero (slider: main hero + AI report analyzer, 2026-12-30) → Trust → Services → What we inspect → Real photos → Sample report → Process →
 * Why choose us → Emirates → Reviews → FAQ → Final booking CTA
 * Sections carried over from the current site on client request (2026-10-02) are slotted in
 * without moving the 12 above: booking bar (attached to the hero), About us,
 * developer logos. (Certified by InterNACHI removed on client request 2026-10-13 — seals are in the trust section.)
 */
export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = getDictionary(locale);
  return buildMetadata({ locale, path: "/", title: dict.meta.homeTitle, description: dict.meta.homeDescription, absoluteTitle: true });
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  return (
    <>
      <HeroSlider
        t={dict.aiReport.slider}
        rtl={localeDir[locale] === "rtl"}
        slides={[<Hero key="main" locale={locale} dict={dict} />, <AiReportHero key="ai" locale={locale} dict={dict} slide />]}
      />
      <BookingBar locale={locale} dict={dict} />
      <TrustSection dict={dict} />
      <ServicesGrid locale={locale} dict={dict} />
      <WhatWeInspect locale={locale} dict={dict} />
      <PhotosSection locale={locale} dict={dict} />
      <Findings locale={locale} dict={dict} />
      <SampleReportSection locale={locale} dict={dict} />
      <Process dict={dict} />
      <AboutSection locale={locale} dict={dict} />
      <WhyChoose dict={dict} />
      <DevelopersStrip locale={locale} dict={dict} />
      <Emirates locale={locale} dict={dict} />
      <ReviewsMarquee dict={dict} />
      <Faq title={dict.home.faq.title} text={dict.home.faq.text} items={await getFaqs("home", locale)} link={{ href: localePath(locale, "/faqs/"), label: dict.home.faq.all }} />
      <FinalCta locale={locale} dict={dict} />
    </>
  );
}
