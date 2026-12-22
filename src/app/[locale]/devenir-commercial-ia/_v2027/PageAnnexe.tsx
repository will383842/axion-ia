/**
 * Page complète d'une ANNEXE de la landing apporteurs v2027 (`annexes-2027.ts`) : le corps de la landing, sans fil
 * d'Ariane ni données structurées, et la mesure de la vue de l'ancienne page. La page Facebook garde sa coquille de
 * tunnel (menu du site, pied légal). Rendue par les deux routes seulement si `pageNouvelle(CLE_ANNEXES, locale)`.
 * La barre collante est celle du corps (CSS pur) : aucun `StickyMobileCta` ici.
 *
 * `Mesure` est le composant client `LandingViewTracker`, PASSÉ par la route : il n'est pas importé ici, pour que ce
 * dossier `_v2027` (partagé avec `/devenir-commercial-ia`, qui ne mesure pas la vue) n'atteigne aucun module client
 * que l'ancienne page de sa route n'atteint pas déjà (`tests/unit/refonte/pages-socle.spec.tsx`).
 */
import type { ComponentType } from "react";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { TunnelFacebookShell } from "@/components/recrutement/TunnelFacebookShell";
import { routing, type Locale } from "@/i18n/routing";

import { ANNEXES, type Annexe } from "./annexes-2027";
import { CorpsLandingApporteurs2027 } from "./Corps";

export function PageAnnexeApporteurs2027({
  locale,
  annexe,
  Mesure,
}: {
  locale: string;
  annexe: Annexe;
  Mesure: ComponentType<{ landing: string }>;
}) {
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale as Locale);
  const { landing, depuis, tunnel } = ANNEXES[annexe];
  const corps = (
    <>
      <CorpsLandingApporteurs2027 annexe={{ depuis }} />
      <Mesure landing={landing} />
    </>
  );
  return tunnel ? (
    <TunnelFacebookShell sousTitre="Apporteurs d'affaires" avecMenuDuSite>
      {corps}
    </TunnelFacebookShell>
  ) : (
    corps
  );
}
