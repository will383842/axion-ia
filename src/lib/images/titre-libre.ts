/**
 * Titre libre d'une carte (ancienne route `/api/og?title=…`) : borné aux limites de la charte avant de
 * passer les schémas du système d'images (8 mots, 80 signes, un mot d'accent qui est UN mot du titre).
 * Module pur : testable sans rendu.
 */
import { MOTS_TITRE_MAX } from "./regles";

export const TITRE_LIBRE_PAR_DEFAUT = "L'IA en entreprise : par où commencer ?";
export const TITRE_LIBRE_LONGUEUR_MAX = 80;

/** Titre de la carte : 8 mots et 80 signes au plus. Vide ou absent : titre par défaut. */
export function titreLibre(brut: string | null | undefined): string {
  const mots = (brut ?? "").trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return TITRE_LIBRE_PAR_DEFAUT;
  let titre = mots.slice(0, MOTS_TITRE_MAX).join(" ");
  while (titre.length > TITRE_LIBRE_LONGUEUR_MAX && titre.includes(" ")) {
    titre = titre.slice(0, titre.lastIndexOf(" "));
  }
  return titre.slice(0, TITRE_LIBRE_LONGUEUR_MAX);
}

/**
 * Mot d'accent : le plus long mot du titre qui se termine par une lettre (le schéma exige que
 * l'accent soit la fin d'un mot du titre, pas un mot suivi de ponctuation). `undefined` si aucun.
 */
export function accentLibre(titre: string): string | undefined {
  let choisi: string | undefined;
  for (const mot of titre.split(/\s+/)) {
    if (!/\p{L}$/u.test(mot)) continue;
    const fin = mot.split(/['’]/).pop() ?? mot;
    if (fin.length > (choisi?.length ?? 0)) choisi = fin;
  }
  return choisi;
}
