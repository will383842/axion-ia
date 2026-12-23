"use client";
// use-client: Next.js requires error boundaries to be Client Components.

import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Section } from "@/components/layout/Section";
import { Link } from "@/i18n/navigation";
import { prefetchPourHref } from "@/lib/prefetch-appel";
import { capturerErreurDeFrontiere } from "@/lib/observability/sentry-client-lazy";
import { rechargerSiFichierManquant } from "@/lib/rechargement-fichier-manquant";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

// 500 locale-scoped — doctrine v3 (eyebrow + titleEm italique).
// ALLÉGÉ (perf) : cette frontière est dans le First Load JS de TOUTES les routes
// localisées. Ni `Button`/`Cta` (Radix Slot + cva), ni lucide : classes en dur, flèches
// en texte. `Section` RESTE importée exprès : les composants client de plusieurs pages
// (cas-concrets, roi, faq, candidature…) l'utilisent aussi ; tant que cette frontière la
// partage, webpack la sert depuis un chunk COMMUN. La retirer la recopiait dans chaque
// page-*.js (+4 kB brotli sur le cliquet « pages publiques », mesuré le 2026-12-04).
export default function LocaleError({ error, reset }: ErrorProps) {
  const t = useTranslations("errors");

  useEffect(() => {
    // 2026-09-09 — « Sprint 21 wires Sentry capture here » a tenu quatre mois.
    // Une frontière qui ne loge que dans la console du visiteur ne rapporte
    // rien à personne.
    void capturerErreurDeFrontiere(error, "locale-error");
    rechargerSiFichierManquant(error);
  }, [error]);

  const lienBase =
    "inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 text-base font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none";
  return (
    <Section
      titleAs="h1"
      eyebrow={t("internalEyebrow")}
      title={t("internalTitle")}
      titleEm={t("internalTitleEm")}
      description={t("internalBody")}
    >
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button
          onClick={reset}
          type="button"
          className={`${lienBase} bg-terracotta-deep text-mocha-fg hover:bg-terracotta focus-visible:ring-terracotta-deep`}
        >
          <span aria-hidden="true">↻</span>
          {t("retry")}
        </button>
        <Link
          href="/"
          className={`${lienBase} border-fg text-fg hover:bg-fg/5 focus-visible:ring-fg border`}
        >
          {t("backHome")}
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      {error.digest ? (
        <p className="text-fg-muted mt-10 font-mono text-xs">ref: {error.digest}</p>
      ) : null}

      <div className="mt-14 max-w-2xl">
        <p className="text-fg-muted mb-5 text-[12px] font-semibold tracking-[0.16em] uppercase">
          {t("notFoundSuggestionsTitle")}
        </p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {[
            { href: "/formations", label: t("notFoundLinkFormations") },
            { href: "/audit", label: t("notFoundLinkAudit") },
            ...(CAS_CONCRETS_AFFICHES
              ? [{ href: "/cas-concrets", label: t("notFoundLinkCases") }]
              : []),
            { href: "/appel", label: t("notFoundLinkBook") },
          ].map((s) => (
            <li key={s.href}>
              <Link
                href={s.href as never}
                prefetch={prefetchPourHref(s.href)}
                className="bg-paper border-border hover:border-terracotta hover:shadow-card group flex items-center justify-between rounded-xl border px-5 py-4 text-sm font-semibold transition-all"
              >
                <span className="text-fg">{s.label}</span>
                <span
                  aria-hidden="true"
                  className="text-terracotta-deep transition-transform group-hover:translate-x-1"
                >
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
