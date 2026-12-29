/**
 * Les flyers 2027 à remettre à un dirigeant : liste, champs nominatifs et cotes. PUR : ni base, ni fichier.
 * Les fonds sont fabriqués par `scripts/apporteurs/fonds-flyers-2027.mjs` (`private/apporteurs/flyers-2027/` ; les
 * aperçus des flyers sans prix dans `public/images/apporteurs/flyers-2027/`).
 * Aucun texte du flyer ne dit que le QR rattache un prospect à la personne.
 */

export interface Flyer2027 {
  readonly cle: string;
  readonly titre: string;
  readonly phrase: string;
  /** Le flyer imprime un prix : ni listé ni servi tant que `APPORTEUR_FLYERS_PRIX_ENABLED` est éteint. */
  readonly montrePrix: boolean;
  /** Décalage vertical (mm) du bloc nom, téléphone et QR au verso, selon la maquette. */
  readonly decalage: number;
}

export const FLYERS_2027: readonly Flyer2027[] = [
  {
    cle: "automatisations",
    titre: "Automatisations et mise en place",
    phrase: "Pour une entreprise à qui une tâche coûte trop cher.",
    montrePrix: false,
    decalage: 0,
  },
  {
    cle: "formations",
    titre: "Formations IA en entreprise",
    phrase: "Pour une équipe à former sur son travail de la semaine.",
    montrePrix: false,
    decalage: 0,
  },
  {
    cle: "ce-que-l-ia-apporte",
    titre: "Ce que l’IA apporte à une entreprise",
    phrase: "Pour ouvrir la conversation, en partant des comptes.",
    montrePrix: false,
    decalage: 0,
  },
  {
    cle: "journee-ia",
    titre: "La Journée IA",
    phrase: "Pour présenter la Journée IA.",
    montrePrix: true,
    decalage: -3,
  },
  {
    cle: "global",
    titre: "Toutes nos offres",
    phrase: "Pour quelqu’un qui ne sait pas par où commencer.",
    montrePrix: true,
    decalage: -3,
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

/** Cotes du verso (mm, depuis le coin de la page avec fond perdu), relevées sur la livraison. */
export const CHAMPS = {
  /** `largeur` (mm) : jusqu'au bloc blanc du QR. */
  nom: { x: 38.5, haut: 255.3, corpsPt: 13, largeur: 128 },
  /** `largeur` (mm) : à droite commence « Un premier échange gratuit ». */
  telephone: { x: 38.1, haut: 261.5, corpsPt: 30, lettrageEm: -0.04, largeur: 73 },
  qr: { x: 173.5, haut: 244.1, cote: 27 },
} as const;

/** Haut de la ligne → ligne de base, en corps (Manrope, interligne 1, comme le rendu d'origine). */
export const BASE_MANROPE = 0.883;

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
