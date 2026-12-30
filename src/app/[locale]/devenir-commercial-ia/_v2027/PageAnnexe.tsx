/**
 * Page complète d'une ANNEXE de la landing apporteurs v2027 (`annexes-2027.ts`) : le corps de la landing, sans fil
 * d'Ariane visible, et la mesure de la vue de l'ancienne page. La page Facebook garde sa coquille de
 * tunnel (menu du site, pied légal). Rendue par les deux routes seulement si `pageNouvelle(CLE_ANNEXES, locale)`.
 * La barre collante est celle du corps (CSS pur) : aucun `StickyMobileCta` ici.
 *
 * `Mesure` est le composant client `LandingViewTracker`, PASSÉ par la route : il n'est pas importé ici, pour que ce
 * dossier `_v2027` (partagé avec `/devenir-commercial-ia`, qui ne mesure pas la vue) n'atteigne aucun module client
 * que l'ancienne page de sa route n'atteint pas déjà (`tests/unit/refonte/pages-socle.spec.tsx`).
 *
 * Même règle pour `Coquille` (`TunnelFacebookShell`, passée par la route Facebook seulement) et pour le corps
 * (`CorpsCommun.tsx`, sans `JsonLd`) : un `import()` à la demande dans la route n'isole PAS les modules client, ils
 * entrent tous dans la route. Importer ici la coquille (lien next-intl) ou `Corps.tsx` (`next/script`) ajoutait ces
 * deux modules aux routes annexes, et webpack redécoupait les lots partagés des pages publiques : somme des
 * `page-*.js` publics à 314,42 kB contre 298,46 kB sur `main` (même build, 22/12/2026).
 *
 * Données structurées : seule l'annexe `facebook`, indexable, en porte (`jsonLdAnnexeFacebook2027`, sans JobPosting) ;
 * l'annexe en `noindex` n'en émet aucune. La balise est un `<script>` écrit ICI, jamais le composant `JsonLd` du socle
 * (il mène à `next/script`) ; `jsonld-2027.ts` ne contient que des fonctions de données et n'atteint aucun module client.
 */
import type { ComponentType, ReactNode } from "react";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { routing, type Locale } from "@/i18n/routing";

import { ANNEXES, type Annexe } from "./annexes-2027";
import { FAQ_FACEBOOK } from "./contenu-2027";
import { CorpsCommunApporteurs2027 } from "./CorpsCommun";
import { jsonLdAnnexeFacebook2027 } from "./jsonld-2027";
import { TEXTES_APPORTEUR } from "./textes-apporteur-2027";

/** Un seul `<script>` par nœud, dans le HTML servi ; « < » échappé, comme dans `JsonLd`. */
function DonneesFacebook() {
  return jsonLdAnnexeFacebook2027().map((noeud) => (
    <script
      key={noeud["@type"]}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(noeud).replace(/</g, "\\u003c") }}
    />
  ));
}

export function PageAnnexeApporteurs2027({
  locale,
  annexe,
  Mesure,
  Coquille,
  challenges = null,
}: {
  locale: string;
  annexe: Annexe;
  Mesure: ComponentType<{ landing: string }>;
  /** Coquille du tunnel : exigée si l'annexe a `tunnel: true` (la page Facebook), absente sinon. */
  Coquille?: ComponentType<{ sousTitre: string; avecMenuDuSite: boolean; children: ReactNode }>;
  /** Bloc « Challenges du mois », passé par la route Facebook seulement ; placé après les primes. */
  challenges?: ReactNode;
}) {
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale as Locale);
  const { landing, depuis, tunnel } = ANNEXES[annexe];
  if (tunnel !== Boolean(Coquille)) {
    throw new Error(
      `Annexe « ${annexe} » : coquille de tunnel ${tunnel ? "manquante" : "en trop"}.`,
    );
  }
  const corps = (
    <>
      <CorpsCommunApporteurs2027
        depuis={depuis}
        {...(annexe === "facebook" ? { textes: TEXTES_APPORTEUR, questions: FAQ_FACEBOOK } : {})}
        challenges={challenges}
        donnees={annexe === "facebook" && locale === "fr" ? <DonneesFacebook /> : null}
      />
      <Mesure landing={landing} />
    </>
  );
  return Coquille ? (
    <Coquille sousTitre="Apporteurs d'affaires" avecMenuDuSite>
      {corps}
    </Coquille>
  ) : (
    corps
  );
}
