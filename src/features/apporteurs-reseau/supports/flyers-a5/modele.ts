/**
 * Les 18 flyers à remplir : clés, formats et zones. PUR : ni base, ni fichier.
 * Les fonds ne sont JAMAIS dans le dépôt (public) : ils se déposent sur le stockage privé avec
 * `scripts/apporteurs/deposer-document-joint.ts`.
 *
 * Cotes en millimètres depuis le coin haut gauche de la page AVEC fond perdu (3 mm de chaque côté).
 */

export const FOND_PERDU_MM = 3;
export const COULEUR_TEXTE = "#faf8f3";
export const COULEUR_QR = "#2a2520";

/** Une ligne : `base` est la ligne de base ; trop longue, son corps est réduit. */
export interface ZoneTexte {
  readonly x: number;
  readonly base: number;
  readonly corpsPt: number;
  readonly largeur: number;
}

export interface ZonesFace {
  readonly nom: ZoneTexte;
  readonly telephone: ZoneTexte;
  /** `cote` : celui des modules seuls ; la carte blanche autour est déjà dans le fond. */
  readonly qr: { readonly x: number; readonly haut: number; readonly cote: number };
}

export type FormatFlyerA5 = "a5" | "depliant";

export interface GabaritFlyerA5 {
  /** Page entière, fond perdu compris. */
  readonly page: { readonly largeur: number; readonly hauteur: number };
  /** Une entrée par page du fond ; `null` : rien n'y est écrit. */
  readonly faces: readonly (ZonesFace | null)[];
}

const RECTO: ZonesFace = {
  nom: { x: 11, base: 199.06, corpsPt: 10.5, largeur: 105.01 },
  telephone: { x: 11, base: 193.89, corpsPt: 21, largeur: 105.01 },
  qr: { x: 120.5, haut: 179.9, cote: 19.87 },
};
const VERSO: ZonesFace = {
  nom: { x: 11, base: 194.59, corpsPt: 9.5, largeur: 106.07 },
  telephone: { x: 11, base: 190.11, corpsPt: 17, largeur: 106.07 },
  qr: { x: 121.56, haut: 179.77, cote: 18.81 },
};
const DEPLIANT: ZonesFace = {
  nom: { x: 109, base: 158.96, corpsPt: 11.5, largeur: 49.08 },
  telephone: { x: 109, base: 153.7, corpsPt: 18.4, largeur: 49.08 },
  qr: { x: 162.57, haut: 140.08, cote: 25.96 },
};

export const GABARITS: Readonly<Record<FormatFlyerA5, GabaritFlyerA5>> = {
  a5: { page: { largeur: 154, hauteur: 216 }, faces: [RECTO, VERSO] },
  depliant: { page: { largeur: 303, hauteur: 216 }, faces: [DEPLIANT, null] },
};

export const CLES_OFFRES = [
  "journee-ia",
  "formations",
  "automatisations",
  "audit",
  "dirigeants",
  "offres",
  "apports-ia",
  "loi-ia",
  "prochaine-etape",
  "depliant-offres",
] as const;

export const CLES_SITUATIONS = [
  "tresorerie",
  "masse-salariale",
  "chiffre-affaires",
  "marges",
  "recrutement",
  "organisation",
  "rentabilite",
  "clients-perdus",
] as const;

export type CleFlyerA5 = (typeof CLES_OFFRES)[number] | (typeof CLES_SITUATIONS)[number];

export interface FlyerA5 extends GabaritFlyerA5 {
  readonly cle: CleFlyerA5;
  readonly famille: "offre" | "situation";
  readonly format: FormatFlyerA5;
}

const entree = (cle: CleFlyerA5, famille: FlyerA5["famille"]): FlyerA5 => {
  const format: FormatFlyerA5 = cle === "depliant-offres" ? "depliant" : "a5";
  return { cle, famille, format, ...GABARITS[format] };
};

export const FLYERS_A5: readonly FlyerA5[] = [
  ...CLES_OFFRES.map((cle) => entree(cle, "offre")),
  ...CLES_SITUATIONS.map((cle) => entree(cle, "situation")),
];

/** `null` : clé inconnue. */
export const flyerA5 = (cle: string): FlyerA5 | null =>
  FLYERS_A5.find((f) => f.cle === cle) ?? null;

/** « bureau » : page rognée à la coupe ; « imprimeur » : page entière avec son fond perdu. */
export type SortieFlyerA5 = "bureau" | "imprimeur";

export interface ModeleFlyerA5 {
  readonly nom: string;
  /** Vide : le nom prend sa place sur le flyer. */
  readonly telephone: string;
  readonly urlQr: string;
}
