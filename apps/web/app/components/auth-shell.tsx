"use client";

// Instrument AuthShell (Section 4.1):
// Desktop: 480px L1 plate column left + L0 canvas right with a single 00:00:00 hero stopwatch composition.
// Mobile: form only with wordmark + language toggle top-right. Zero glows, zero blurs, zero stock photos.

import type { ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "./language-provider";
import { ThemeToggle } from "./theme-toggle";
import { Eyebrow, Segmented } from "./ui";

export interface AuthShellProps {
  mode: "login" | "register";
  eyebrowRo: string;
  eyebrowEn: string;
  titleRo: string;
  titleEn: string;
  subtitleRo: string;
  subtitleEn: string;
  children: ReactNode;
}

export function AuthShell({
  eyebrowRo,
  eyebrowEn,
  titleRo,
  titleEn,
  subtitleRo,
  subtitleEn,
  children,
}: AuthShellProps) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-text lg:flex-row">
      {/* Left 480px L1 plate column on desktop; full-width clean canvas on mobile */}
      <section className="auth-panel-width flex shrink-0 flex-col justify-between bg-canvas px-5 py-6 lg:border-r lg:border-line lg:bg-plate lg:px-10 lg:py-8">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="wordmark-mono text-text transition-opacity dur-fast hover:opacity-80">
            REPLOG
          </Link>
          <div className="flex items-center gap-2">
            <Segmented
              size="sm"
              label={t("Limbă", "Language")}
              value={language}
              onChange={(val) => setLanguage(val as "ro" | "en")}
              options={[
                { value: "ro", label: "RO" },
                { value: "en", label: "EN" },
              ]}
            />
            <ThemeToggle compact />
          </div>
        </header>

        {/* Form container at read sizing */}
        <main className="mx-auto my-auto flex w-full max-w-sm flex-col gap-6 py-10">
          <div className="flex flex-col gap-2">
            <Eyebrow>{t(eyebrowRo, eyebrowEn)}</Eyebrow>
            <h1 className="type-title-l text-text">{t(titleRo, titleEn)}</h1>
            <p className="type-body-s text-text-2">{t(subtitleRo, subtitleEn)}</p>
          </div>
          {children}
        </main>

        {/* Quiet footer */}
        <footer className="flex items-center justify-between border-t border-line pt-4">
          <span className="type-micro-s text-text-3">OFFLINE-FIRST · PRIVATE</span>
          <Link href="/privacy" className="type-body-s text-text-2 transition-colors dur-fast hover:text-text">
            {t("Confidențialitate", "Privacy")}
          </Link>
        </footer>
      </section>

      {/* Right L0 canvas: single architectural stopwatch composition (desktop only) */}
      <aside
        aria-hidden="true"
        className="hidden flex-1 flex-col items-center justify-center bg-canvas px-12 lg:flex"
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="type-hero text-text-3 select-none">00:00:00</span>
          <span className="type-micro text-text-3">
            {t("GATA CÂND EȘTI TU", "READY WHEN YOU ARE")}
          </span>
        </div>
      </aside>
    </div>
  );
}
