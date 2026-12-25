/**
 * Page complète d'une landing d'annonce v2027 : coquille de tunnel (barre « nom seul », pied légal), nouveau corps,
 * barre collante et mesure de la vue, comme l'ancienne `PartenaireLandingPage`. Rendue par les routes `indeed` et
 * `leboncoin` seulement si `pageNouvelle("landing-annonce", locale)`.
 */
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { LandingViewTracker } from "@/components/lp/LandingViewTracker";
import { StickyMobileCta } from "@/components/marketing/StickyMobileCta";
import { TunnelFacebookShell } from "@/components/recrutement/TunnelFacebookShell";
import type { PartenaireSource } from "@/content/recrutement/partenaire-landings";
import { DOSSIER_COMPLET_PATH } from "@/lib/commercial-application/lead-apporteur";
import { routing, type Locale } from "@/i18n/routing";

import { CorpsAnnonce2027 } from "./Corps";
import { LIBELLE_BOUTON } from "./contenu-2027";

export function PageAnnonce2027({ locale, source }: { locale: string; source: PartenaireSource }) {
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale as Locale);
  const landing = `apporteur-${source}`;
  return (
    <TunnelFacebookShell sousTitre="Apporteurs d'affaires">
      <CorpsAnnonce2027 source={source} />
      <StickyMobileCta
        href={`${DOSSIER_COMPLET_PATH}?depuis=${source}`}
        label={`${LIBELLE_BOUTON} →`}
        track={`${source}-sticky-cta`}
        suivi={{ landing }}
        couleur="terracotta"
      />
      <LandingViewTracker landing={landing} />
    </TunnelFacebookShell>
  );
}
