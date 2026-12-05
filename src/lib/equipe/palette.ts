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
 * Jetons `--fiche-*` de chaque palette. En V1a les deux palettes (et le repli sans palette)
 * portent les valeurs actuelles du site : rien ne change à l'écran ; la signature reste le
 * terracotta de marque. Posés en attribut `style` (et non en feuille CSS) : une feuille importée
 * par la route changeait le découpage des chunks de la page (+3,6 kB gz mesurés sur le cliquet).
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

export const PALETTES_FICHE: Readonly<Record<PaletteFiche, Jetons>> = {
  collaboratrice: BASE,
  collaborateur: BASE,
};

/** Jetons de la palette ; `null` rend le repli. */
export function jetonsFiche(palette: PaletteFiche | null): Jetons {
  return palette ? PALETTES_FICHE[palette] : BASE;
}

/** Valeur de l'attribut `style` : `--fiche-<jeton>: <valeur>`. */
export function styleFiche(palette: PaletteFiche | null): Record<string, string> {
  return Object.fromEntries(
    Object.entries(jetonsFiche(palette)).map(([k, v]) => [`--fiche-${k}`, v]),
  );
}
