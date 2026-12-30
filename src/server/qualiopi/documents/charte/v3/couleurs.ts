/**
 * Charte v3 — couleurs des pièces au nouveau dessin (devis, facture, avoir ; plus tard attestation
 * et certificat). Les teintes présentes dans `COULEURS_MARQUE` y sont LUES ; celles de la palette
 * vive (`--color-pep-*`, charte § 5) n'ont pas de miroir TypeScript : elles sont écrites ici et
 * comparées à `globals.css` et à la charte par `couleurs.spec.ts`. ⛔ Aucun bleu.
 */

import { COULEURS_MARQUE as M } from "@/lib/brand/couleurs-marque";

/** Jeton CSS (`--color-<clé>`) → valeur. */
export const PEPS_V3 = {
  "pep-framboise": "#b0174a",
  "pep-framboise-vif": "#ff4f7b",
  "pep-framboise-soft": "#ffe3ea",
  "pep-mandarine": "#ff8a4c",
  "pep-mandarine-soft": "#ffe9d2",
  "pep-peche": "#ffcfb0",
  "pep-lime": "#d4efb4",
  "pep-jaune-clair": "#ffd27a",
  "pep-safran": "#ffb000",
  "pep-braise": "#ff5a1f",
  "pep-prune": "#8c1d5e",
} as const;

/** « Ancien orange » : permis seulement en bout de dégradé (charte § 3), jamais en aplat ni en texte. */
export const FIN_DE_DEGRADE = "#c24a1b";

export const CHARTE3_COULEURS = {
  fond: M.bg,
  papier: M.paper,
  filet: M["sand-deep"],
  texte: M.fg,
  doux: M["fg-soft"],
  brique: M.terracotta,
  briqueProfonde: M["terracotta-deep"],
  clair: M["mocha-fg"],
  framboise: PEPS_V3["pep-framboise"],
  framboiseVif: PEPS_V3["pep-framboise-vif"],
  rose: PEPS_V3["pep-framboise-soft"],
  mandarine: PEPS_V3["pep-mandarine"],
  pecheClaire: PEPS_V3["pep-mandarine-soft"],
  peche: PEPS_V3["pep-peche"],
  anis: PEPS_V3["pep-lime"],
  jauneClair: PEPS_V3["pep-jaune-clair"],
  safran: PEPS_V3["pep-safran"],
  braise: PEPS_V3["pep-braise"],
  prune: PEPS_V3["pep-prune"],
} as const;

const C = CHARTE3_COULEURS;

/**
 * Couples texte / fond réellement posés par les composants ; `couleurs.spec.ts` exige 4,5:1 (3:1 pour
 * le texte de grande taille, déclaré `grand`).
 */
export const COUPLES_V3: ReadonlyArray<readonly [string, string, ("grand" | "normal")?]> = [
  [C.texte, C.fond],
  [C.texte, C.papier],
  [C.texte, C.pecheClaire],
  [C.texte, C.anis],
  [C.texte, C.rose],
  [C.texte, C.safran],
  [C.doux, C.fond],
  [C.doux, C.papier],
  [C.doux, C.rose],
  [C.brique, C.fond],
  [C.briqueProfonde, C.fond],
  [C.framboise, C.rose],
  [C.papier, C.framboise],
  [C.papier, C.briqueProfonde],
  [C.clair, C.briqueProfonde],
  [C.clair, C.brique],
  [C.jauneClair, C.brique, "grand"],
];
