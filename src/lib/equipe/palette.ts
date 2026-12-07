export type PaletteFiche = "collaboratrice" | "collaborateur";

/**
 * Palette de la fiche d'après la réponse « présentée comme » (`commun.presenteeComme`).
 * Aucune autre source : ni le prénom, ni une déduction. Toute autre valeur rend `null`.
 */
export function paletteDe(categoryAnswers: unknown): PaletteFiche | null {
  if (typeof categoryAnswers !== "object" || categoryAnswers === null) return null;
  const commun = (categoryAnswers as { commun?: unknown }).commun;
  if (typeof commun !== "object" || commun === null) return null;
  const v = (commun as { presenteeComme?: unknown }).presenteeComme;
  return v === "collaboratrice" || v === "collaborateur" ? v : null;
}

export const JETONS_FICHE = [
  "signature",
  "accent",
  "accent-fort",
  "accent-doux",
  "fond-fort",
  "texte-sur-fort",
  "fond-clair",
  "fond-alterne",
  "texte",
  "texte-doux",
  "anneau",
  "anneau-sur-fort",
] as const;

type Jetons = Readonly<Record<(typeof JETONS_FICHE)[number], string>>;

/**
 * Jetons `--fiche-*` de chaque palette. Posés en attribut `style` (et non en feuille CSS) : une
 * feuille importée par la route changeait le découpage des chunks de la page (+3,6 kB gz mesurés
 * sur le cliquet). Le repli (sans palette) garde les valeurs historiques du site ; les deux
 * palettes gardent le terracotta de marque en signature et portent la couleur d'appoint de la
 * personne (prune pour « elle », vert pour « lui ») sur le socle mocha / ivoire / sable.
 */
const BASE: Jetons = {
  signature: "#b23f16",
  accent: "#b23f16",
  "accent-fort": "#8c3010",
  "accent-doux": "#f5e3d8",
  "fond-fort": "#2a2520",
  "texte-sur-fort": "#f7f3ea",
  "fond-clair": "#faf8f3",
  "fond-alterne": "#f0e9da",
  texte: "#1a1815",
  "texte-doux": "#5a4f44",
  anneau: "#b23f16",
  "anneau-sur-fort": "#f7f3ea",
};

/** Appoint « elle » : prune (8,07:1 sur ivoire) et or clair sur mocha (9,56:1). */
const COLLABORATRICE: Jetons = {
  ...BASE,
  accent: "#8c1d5e",
  "accent-fort": "#8c1d5e",
  "accent-doux": "#f6dcea",
  anneau: "#8c1d5e",
  "anneau-sur-fort": "#f2c867",
};

/** Appoint « lui » : vert profond (7,60:1 sur ivoire) et anis clair sur mocha (10,62:1). */
const COLLABORATEUR: Jetons = {
  ...BASE,
  accent: "#1c5b38",
  "accent-fort": "#1c5b38",
  "accent-doux": "#d9ecdf",
  anneau: "#1c5b38",
  "anneau-sur-fort": "#d6df7a",
};

export const PALETTES_FICHE: Readonly<Record<PaletteFiche, Jetons>> = {
  collaboratrice: COLLABORATRICE,
  collaborateur: COLLABORATEUR,
};

/**
 * Halo de la palette (`--fiche-halo`) : jeton `pep` clair de la charte, posé seulement quand la
 * personne a une palette ; sans palette, le héros garde son halo terracotta seul.
 */
export const HALO_FICHE: Readonly<Record<PaletteFiche, string>> = {
  collaboratrice: "var(--color-pep-prune-light)",
  collaborateur: "var(--color-pep-vert-light)",
};

/** Jetons de la palette ; `null` rend le repli. */
export function jetonsFiche(palette: PaletteFiche | null): Jetons {
  return palette ? PALETTES_FICHE[palette] : BASE;
}

/** Valeur de l'attribut `style` : `--fiche-<jeton>: <valeur>`. */
export function styleFiche(palette: PaletteFiche | null): Record<string, string> {
  const jetons = Object.entries(jetonsFiche(palette)).map(([k, v]) => [`--fiche-${k}`, v]);
  if (palette) jetons.push(["--fiche-halo", HALO_FICHE[palette]]);
  return Object.fromEntries(jetons);
}
