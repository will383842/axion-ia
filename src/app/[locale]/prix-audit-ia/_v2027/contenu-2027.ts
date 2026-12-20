/**
 * « Combien coûte un audit IA ? », version 2027 : tout le texte en un seul endroit.
 *
 * Source : maquette `19-audit/maquette-prix-audit-ia.html` + `FICHE-SEO.md`. Ne lit PAS l'ancien `../contenu.ts`.
 * Le seul prix affiché est celui de la Journée IA, LU dans `pricing.ts` ; tout le reste est « sur devis ».
 * Aucun prix hors métropole (CGV 47.5 : jamais en public), aucune heure, aucune durée. La limite de 15 personnes est
 * toujours rattachée à la FORMATION (décision du 20/11 : l'audit n'a aucune borne de taille).
 */
import { PRIX_HT, PREMIER_ECHANGE } from "../../audit/_v2027/contenu-2027";

export { PRIX_HT, PREMIER_ECHANGE };

export type QR = { q: string; r: string };

export const CLE_PAGE = "prix-audit-ia" as const;
export const CHEMIN = "/prix-audit-ia";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

/** Prix sans « HT » (le bloc du héros l'écrit en gros, le « HT » en dessous) : lu de `PRIX_HT`, donc de `pricing.ts`. */
export const PRIX_SEUL = PRIX_HT.replace(/[\s\u00a0\u202f]*HT$/, "");
/** Condition du prix forfaitaire de la maquette (« jusqu'à 15 »). */
export const PERSONNES_MAX = 15;

export const TITRE_META = "Prix d’un audit IA en entreprise";
export const DESCRIPTION_META = `Combien coûte un audit IA ? La Journée IA, audit et formation compris : ${PRIX_HT}. Audit approfondi, formation, mise en place : sur devis.`;
export const OG_IMAGE_ALT = `Prix d’un audit IA : la Journée IA à ${PRIX_HT}, le reste sur devis écrit.`;

export const H1 = {
  avant: "Combien coûte un ",
  accent: "audit",
  apres: " IA ?",
} as const;
export const APPUI = "Un prix affiché ; le reste, chiffré après un premier échange.";
export const EN_BREF = `Chez Axion-IA.com, un audit IA commence avec la Journée IA : ${PRIX_HT} la journée, audit et formation compris, prix forfaitaire quel que soit le nombre de présents, jusqu’à ${PERSONNES_MAX}. Un audit plus approfondi, une formation seule ou une mise en place se chiffrent sur devis écrit.`;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Audit IA", href: "/audit" },
  { nom: "Prix d’un audit IA", href: CHEMIN },
] as const;

export const DISQUE = {
  k: "La Journée IA",
  ht: `HT · formation comprise, jusqu’à ${PERSONNES_MAX} personnes`,
  s: "Audit et formation compris",
  legende: `La Journée IA : ${PRIX_SEUL} euros hors taxes, formation comprise, prix forfaitaire jusqu’à ${PERSONNES_MAX} personnes`,
} as const;

export const DEVIS = {
  titre: { avant: "Les autres prestations, ", accent: "chiffrées pour vous" },
  lead: "Le prix dépend du nombre de services ou de sites, de la complexité, du format.",
  liens: [
    { nom: "L’audit approfondi", href: "/fr/audit" },
    { nom: "Les formations", href: "/fr/formations" },
    { nom: "La mise en place", href: "/fr/implementation" },
  ],
  echelle: {
    fixe: "La Journée IA",
    lignes: [
      { nom: "Audit approfondi", largeur: 100 },
      { nom: "Formation", largeur: 78 },
      { nom: "Mise en place", largeur: 54 },
    ],
    legende: `Un prix affiché : la Journée IA, ${PRIX_HT}. Trois prestations dont le prix dépend de votre situation : audit approfondi, formation, mise en place, sur devis.`,
  },
} as const;

export const FAQ_TITRE = { avant: "Questions sur ", accent: "le prix" } as const;
export const FAQ: QR[] = [
  {
    q: "Combien coûte un audit IA en entreprise ?",
    r: `Chez Axion-IA.com, un audit IA commence avec la Journée IA, seul prix affiché : ${PRIX_HT} la journée, formation comprise, prix forfaitaire quel que soit le nombre de présents, jusqu’à ${PERSONNES_MAX}. Un audit plus approfondi se chiffre sur devis écrit, après un premier échange gratuit. Vous réglez sur devis écrit.`,
  },
  {
    q: "L’audit est-il facturé en plus de la formation ?",
    r: `L’audit est inclus : l’audit du matin et la formation de l’après-midi font partie de la même Journée IA, au même prix forfaitaire de ${PRIX_HT}. Un audit plus approfondi, au-delà de cette journée, est un autre cadrage, chiffré sur devis.`,
  },
  {
    q: "Le prix est-il calculé par personne ?",
    r: `C’est un prix de groupe, formation comprise : ${PRIX_HT}, quel que soit le nombre de personnes présentes, jusqu’à ${PERSONNES_MAX}. Pour une formation seule, le devis écrit est aussi établi par groupe, jamais par personne, et il vous est remis avant tout démarrage.`,
  },
  {
    q: "Le prix comprend-il la TVA ?",
    r: `Le prix de ${PRIX_HT} est hors taxes : la TVA au taux en vigueur s’ajoute sur la facture. Vous recevez un devis écrit avant tout démarrage : vous réglez sur ce devis, selon les modalités qu’il indique.`,
  },
  {
    q: "Qu’est-ce qui fait varier le prix d’un audit approfondi ?",
    r: "Le nombre de services ou de sites concernés, la complexité des processus et le format, à distance ou sur site. Chaque organisation a sa propre grille : c’est pourquoi ces audits sont chiffrés sur devis écrit.",
  },
];

export const NOTE_TVA = "Prix hors taxes ; la TVA au taux en vigueur s’ajoute.";
export const LIEN_DETAIL = { nom: "Voir la Journée IA", href: "/fr/journee-ia" } as const;

export const FIN = {
  titre: { avant: "Savoir ce que l’IA vous ", accent: "rapporte", apres: "\u202f?" },
  liens: [
    { nom: "Tous les tarifs", href: "/fr/tarifs" },
    { nom: "La Journée IA", href: "/fr/journee-ia" },
  ],
} as const;
