/**
 * Version du Guide de conviction, pour la provenance et la recherche des contenus.
 *
 * Module PUR. La version complète (`v2.0-xxxxxxxx`) porte une empreinte du texte des consignes :
 * si le texte change, `VERSION_GUIDE` doit monter (test `version-guide.spec.ts`).
 */

import { createHash } from "node:crypto";
import {
  CONSIGNE_CONVICTION,
  CONSIGNE_CONVICTION_COURTE,
  guideConvictionActif,
  type EnvGuideConviction,
} from "./guide-conviction";

export const VERSION_GUIDE = "v2.0";

/** Forme d'une version complète. */
export const FORMAT_VERSION_GUIDE = /^v\d+\.\d+-[0-9a-f]{8}$/;

export function versionGuideComplete(): string {
  const empreinte = createHash("sha256")
    .update(CONSIGNE_CONVICTION + CONSIGNE_CONVICTION_COURTE)
    .digest("hex")
    .slice(0, 8);
  return `${VERSION_GUIDE}-${empreinte}`;
}

export type MotifGuideInactif = "absent" | "eteint" | "valeur_invalide";

export type EtatGuide =
  | { readonly ok: true; readonly version: string }
  | { readonly ok: false; readonly motif: MotifGuideInactif; readonly phrase: string };

const PHRASES: Record<MotifGuideInactif, string> = {
  absent: "Le réglage CONTENU_GUIDE_CONVICTION_V1 n'est pas posé : le guide n'est pas appliqué.",
  eteint: "Le réglage CONTENU_GUIDE_CONVICTION_V1 vaut « false » : le guide est éteint.",
  valeur_invalide:
    "Le réglage CONTENU_GUIDE_CONVICTION_V1 a une valeur non reconnue : seul « true » allume le guide.",
};

export function etatGuide(env: EnvGuideConviction = process.env): EtatGuide {
  if (guideConvictionActif(env)) return { ok: true, version: versionGuideComplete() };
  const valeur = env.CONTENU_GUIDE_CONVICTION_V1;
  const motif: MotifGuideInactif = !valeur
    ? "absent"
    : valeur === "false"
      ? "eteint"
      : "valeur_invalide";
  return { ok: false, motif, phrase: PHRASES[motif] };
}
