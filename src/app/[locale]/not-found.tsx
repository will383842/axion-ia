import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { Section } from "@/components/layout/Section";
import { Cta } from "@/components/marketing/Cta";
import { Link } from "@/i18n/navigation";
import { prefetchPourHref } from "@/lib/prefetch-appel";
import { REFONTE, type ChoixRefonte } from "@/lib/refonte/pages";

import { meta404_2027 } from "../maintenance/_v2027/meta-2027";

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
// Titre sans la marque : le gabarit du layout l'ajoute déjà (audit GEO du 22/12/2026, S6 : elle sortait en double).
const META_ANCIENNE: Metadata = {
  title: "Page introuvable",
  robots: { index: false, follow: false },
  alternates: {},
};

// Refonte 2027 : interrupteur par CLÉ SEULE (constante de build), comme `src/app/maintenance/page.tsx`. Pas d'aperçu
// admin ici, et aucune lecture de la locale ni du cookie d'aperçu : cette page est rendue à l'intérieur de routes
// statiques ou en ISR (un `notFound()` de `/fr/presse/<slug>`, par exemple). Une première version lisait la locale et
// l'aperçu dans les métadonnées : la CI a alors rendu 500 au lieu de 404 sur `/fr/presse/jamais-existe-xyz`
// (`tests/e2e/refonte/presse.spec.ts`, run 51100954935). Clé « ancienne » = le code d'avant, au titre près.
const NOUVELLE_404 = (REFONTE.pages.erreur as ChoixRefonte) === "nouvelle";

// Métadonnées de la nouvelle 404 : titre simple (la marque est ajoutée une seule fois par le gabarit du layout),
// `noindex, nofollow` et `alternates: {}` comme l'ancienne. `meta-2027.ts` ne porte que des chaînes (aucun composant).
export const metadata: Metadata = NOUVELLE_404 ? meta404_2027() : META_ANCIENNE;

// 404 locale-scoped — doctrine v3 (halo-warm + eyebrow + dot terracotta +
// titleEm italique terracotta serif + suggestions de pages + CTAs pill).
export default async function LocaleNotFound() {
  // Refonte 2027 : nouveau corps (serveur seulement, maquette `39-isolees-erreurs-landings/maquette-404.html`) derrière
  // la clé « erreur ». Le statut HTTP ne dépend pas du corps : il reste celui du catch-all (`notFound()`). L'ancien
  // rendu suit, inchangé.
  if (NOUVELLE_404) {
    const { Corps404_2027 } = await import("../maintenance/_v2027/Corps404");
    return <Corps404_2027 />;
  }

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
