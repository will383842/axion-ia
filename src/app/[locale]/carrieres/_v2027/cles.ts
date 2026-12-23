/**
 * Clés d'interrupteur des pages « carrières et candidatures » v2027. Elles sont dans `src/lib/refonte/pages.ts`,
 * à « nouvelle » depuis l'allumage du lot 4 : le public voit ces pages. Repasser une clé à « ancienne » rend
 * l'ancienne version au public (la nouvelle reste visible en aperçu admin, noindex).
 * Le nom de chaque clé est aussi celui de sa feuille `public/refonte/pages/<clé>.css`.
 */
import type { PageRefonte } from "@/lib/refonte/pages";

export const CLE_CARRIERES = "carrieres" as PageRefonte;
export const CLE_OFFRE = "carriere-offre" as PageRefonte;
export const CLE_POSTULER = "carriere-postuler" as PageRefonte;
export const CLE_SPONTANEE = "candidature-spontanee" as PageRefonte;
export const CLE_WIDGET = "carrieres-widget" as PageRefonte;
export const CLE_WIDGET_BUILDER = "carrieres-widget-builder" as PageRefonte;
export const CLE_COMPLETER = "completer-candidature" as PageRefonte;
export const CLE_SUPPRIMER = "candidature-supprimer" as PageRefonte;
export const CLE_DOSSIER_APPORTEUR = "apporteur-dossier" as PageRefonte;

/** Feuille partagée par les pages à formulaire de candidature (cadre du formulaire, pastilles, mise en deux zones). */
export const FEUILLE_FORMULAIRE = "candidature-formulaire";

/** Règle d'or de la charte (§ 0) : le nom s'écrit « Axion-IA.com ». Corrige à l'affichage un texte venu d'ailleurs. */
export function marqueComplete(texte: string): string {
  return texte.replace(/Axion-IA(?![.\w-])/g, "Axion-IA.com");
}

/** Même correction dans un HTML déjà assaini : seuls les textes sont touchés, jamais une balise ni un attribut. */
export function marqueCompleteHtml(html: string): string {
  return html
    .split(/(<[^>]+>)/)
    .map((bout) => (bout.startsWith("<") ? bout : marqueComplete(bout)))
    .join("");
}
