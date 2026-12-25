/**
 * F147 — Mêmes consignes pour tous les générateurs : fiches public/secteur du guide, consigne
 * « contenu utile » et glossaire, tels que `blog_from_title` les reçoit.
 *
 * Tout passe par l'interrupteur du guide (`CONTENU_GUIDE_CONVICTION_V1`, éteint par défaut) :
 * éteint, chaque helper rend `""` et le prompt est identique à l'existant. Les blocs sont
 * destinés au MESSAGE UTILISATEUR (comme `blog_from_title`), pas à un message système qu'un
 * modèle de la console pourrait remplacer. Aucune logique nouvelle : on réutilise
 * `blocGuideConviction`, `consigneContenuUtile` et `getGlossaryContext`.
 */
import { guideConvictionActif } from "../brand/guide-conviction";
import { consigneContenuUtile, type PorteeContenuUtile } from "../brand/consigne-contenu-utile";
import { getGlossaryContext } from "../brand/glossary-context";
import { blocGuideConviction, type Ph3AugmentationInput } from "../prompt-augmentation";

/** Fiches public/secteur (+ contenus récents) pour le message utilisateur. `""` si éteint. */
export function blocFichesGuide(input: Ph3AugmentationInput): string {
  return blocGuideConviction(input)
    .map((b) => `\n\n${b}`)
    .join("");
}

/** Consigne « contenu utile » pour le message utilisateur, seulement si le guide est allumé. */
export function blocContenuUtileGuide(portee: PorteeContenuUtile): string {
  return guideConvictionActif() ? `\n\n${consigneContenuUtile(portee)}` : "";
}

/** Glossaire de référence pour le message utilisateur, seulement si le guide est allumé. */
export function blocGlossaireGuide(mots: ReadonlyArray<string | undefined>): string {
  if (!guideConvictionActif()) return "";
  return getGlossaryContext(mots.filter((m): m is string => !!m));
}

/**
 * Actualités (blog_from_rss) : pas de positionnement commercial ; contenu utile et fiches
 * oui, mais sans incitation à vendre. Guide allumé seulement.
 */
export function blocNeutraliteActualite(): string {
  return guideConvictionActif()
    ? "\nCe contenu est une actualité : restez neutre, informez, sans inciter à acheter ni à réserver."
    : "";
}
