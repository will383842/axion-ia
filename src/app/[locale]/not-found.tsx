import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { Section } from "@/components/layout/Section";
import { Cta } from "@/components/marketing/Cta";
import { Link } from "@/i18n/navigation";
import { prefetchPourHref } from "@/lib/prefetch-appel";

// Audit GSC 2026-05-18 — fix "Exclue par la balise noindex" sur soft 404.
//
// Sans ce metadata override, not-found.tsx héritait du `[locale]/layout.tsx` :
//   - `robots: { index: true, follow: true }`
//   - `alternates.canonical: '/${locale}'` (= homepage)
// Conséquence : Google recevait status 200 (streamed response, doc Next 16
// "not-found.md" §Status) + indexable + canonical pointant vers la home.
// Il classait l'URL comme « alias non-canonique de la home » et la rangeait
// dans le cluster « Exclue par noindex » (~9 URLs legacy Webflow / slugs
// invalides observées dans GSC le 15/05/2026).
//
// Fix : émettre un noindex/nofollow explicite + neutraliser le `alternates`
// hérité (replace shallow par {} → strip canonical homepage + hreflang). Même
// si Next 16 ne propage pas 404 sur streamed response (limitation documentée),
// Google honore le noindex explicite et désindexe l'URL en 2-4 semaines.
export const metadata: Metadata = {
  title: "Page introuvable · Page not found · Axion-IA.com",
  robots: { index: false, follow: false },
  alternates: {},
};

// 404 locale-scoped — doctrine v3 (halo-warm + eyebrow + dot terracotta +
// titleEm italique terracotta serif + suggestions de pages + CTAs pill).
export default async function LocaleNotFound() {
  const t = await getTranslations("errors");

  const suggestions = [
    { href: "/formations", label: t("notFoundLinkFormations") },
    { href: "/audit", label: t("notFoundLinkAudit") },
    ...(CAS_CONCRETS_AFFICHES ? [{ href: "/cas-concrets", label: t("notFoundLinkCases") }] : []),
    { href: "/appel", label: t("notFoundLinkBook") },
  ] as const;

  // V-04 P0h (Sprint Correctif 2026-05-22) — wrapper min-h-[60vh] pour empêcher
  // le footer de remonter au-dessus de la fold sur les pages 404 courtes (ex.
  // /tarifs catchall). Stabilise le calcul CLS (mesuré above-the-fold).
  return (
    <div className="min-h-[60vh]">
      <Section
        titleAs="h1"
        eyebrow={t("notFoundEyebrow")}
        title={t("notFoundTitle")}
        titleEm={t("notFoundTitleEm")}
        description={t("notFoundBody")}
      >
        <div className="flex flex-wrap items-center gap-4">
          <Cta href="/" size="lg">
            {t("notFoundCta")}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Cta>
          <Cta href="/contact" variant="outline" size="lg">
            {t("notFoundSecondary")}
          </Cta>
        </div>

        <div className="mt-14 max-w-2xl">
          <p className="text-fg-muted mb-5 text-[12px] font-semibold tracking-[0.16em] uppercase">
            {t("notFoundSuggestionsTitle")}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {suggestions.map((s) => (
              <li key={s.href}>
                <Link
                  href={s.href as never}
                  prefetch={prefetchPourHref(s.href)}
                  className="bg-paper border-border hover:border-terracotta hover:shadow-card group flex items-center justify-between rounded-xl border px-5 py-4 text-sm font-semibold transition-all"
                >
                  <span className="text-fg">{s.label}</span>
                  <ArrowRight
                    aria-hidden="true"
                    className="text-terracotta-deep h-4 w-4 transition-transform group-hover:translate-x-1"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Section>
    </div>
  );
}
