/**
 * Les flyers 2027 à remettre à un dirigeant : liste, champs nominatifs et cotes. PUR : ni base, ni fichier.
 * Les fonds sont fabriqués par `scripts/apporteurs/fonds-flyers-2027.mjs` (`private/flyers-2027/` ; les
 * aperçus des flyers sans prix dans `public/images/apporteurs/flyers-2027/`).
 * Aucun texte du flyer ne dit que le QR rattache un prospect à la personne.
 */

export interface Flyer2027 {
  readonly cle: string;
  readonly titre: string;
  readonly phrase: string;
  /** Le flyer imprime un prix : ni listé ni servi tant que `APPORTEUR_FLYERS_PRIX_ENABLED` est éteint. */
  readonly montrePrix: boolean;
}

export const FLYERS_2027: readonly Flyer2027[] = [
  {
    cle: "journee-ia",
    titre: "La Journée IA",
    phrase: "Pour présenter la Journée IA.",
    montrePrix: true,
  },
  {
    cle: "formations",
    titre: "Formations IA en entreprise",
    phrase: "Pour une équipe à former sur son travail de tous les jours.",
    montrePrix: false,
  },
  {
    cle: "automatisations",
    titre: "Automatisations",
    phrase: "Pour une entreprise aux tâches répétitives, service par service.",
    montrePrix: false,
  },
  {
    cle: "global",
    titre: "Toutes nos offres",
    phrase: "Pour quelqu’un qui ne sait pas par où commencer.",
    montrePrix: true,
  },
];

/** `avecPrix` : le réglage des flyers à prix est allumé. */
export const flyersVisibles = (avecPrix: boolean): readonly Flyer2027[] =>
  FLYERS_2027.filter((f) => avecPrix || !f.montrePrix);

/** `null` : clé inconnue ou flyer caché. */
export const flyerVisible = (cle: string, avecPrix: boolean): Flyer2027 | null =>
  flyersVisibles(avecPrix).find((f) => f.cle === cle) ?? null;

/** « bureau » : A4 exact ; « imprimeur » : fond perdu compris. */
export type SortieFlyer = "bureau" | "imprimeur";

export type FaceFlyer = "recto" | "verso";
export const APERCUS_PUBLICS = "/images/apporteurs/flyers-2027";
/** Sous la racine de l'application : les fonds des PDF et les aperçus des flyers à prix, jamais servis seuls. */
export const DOSSIER_PRIVE = "private/flyers-2027";

/** La page fabriquée : A4 et 3 mm de fond perdu sur chaque côté (mm). */
export const PAGE_FLYER = { largeur: 216, hauteur: 303, fondPerdu: 3 } as const;

/**
 * Cotes du verso (mm, depuis le coin de la page avec fond perdu), mesurées sur la livraison acceptée le 29/12 : les
 * quatre flyers ont le même bas de page (fond brique, texte blanc). `base` est la ligne de base du texte.
 */
export const CHAMPS = {
  /** `largeur` (mm) : à droite commence « Visez ce code avec votre téléphone ». */
  nom: { x: 16, base: 252.3, corpsPt: 14, graisse: 700, lettrageEm: 0, largeur: 115 },
  telephone: { x: 16, base: 262.55, corpsPt: 27, graisse: 800, lettrageEm: -0.01, largeur: 115 },
  qr: { x: 171, haut: 237, cote: 27 },
} as const;

/** « 06 12 34 56 78 » même pour un numéro saisi en +33 ; un numéro étranger reste tel quel. Vide : `null`. */
export function telephoneFlyer(brut: string | null | undefined): string | null {
  const t = (brut ?? "").replace(/[\s.\-()]/g, "");
  if (!t) return null;
  const france = /^(?:\+33|0033)0?(\d{9})$/.exec(t);
  const chiffres = france ? `0${france[1]}` : t;
  if (/^0\d{9}$/.test(chiffres)) return chiffres.replace(/(\d{2})(?=\d)/g, "$1 ");
  return (brut ?? "").replace(/\s+/g, " ").trim();
}

export const nomFlyer = (prenom: string, nom: string): string =>
  `${prenom} ${nom}`.replace(/\s+/g, " ").trim();

export interface ModeleFlyer {
  readonly nom: string;
  readonly telephone: string;
  readonly urlQr: string;
}
