/**
 * Pourquoi « Passage de Google par rubrique » a pu passer sans rien faire : liste FERMÉE de phrases
 * fixes. La tâche n'en rend pas d'autre, et l'écran n'affiche que celles-ci (jamais un texte brut).
 */
export const MOTIFS_SAUT_DOSSIERS = {
  jeton: "Jeton ou zone Cloudflare non configurés.",
  construction: "Mesure non disponible pendant la construction du site.",
  droit: "Le jeton Cloudflare n'a pas le droit de lire les statistiques (Analytics:Read).",
  muet: "Cloudflare ne répond pas pour le moment.",
  refus: "Cloudflare a refusé la requête de statistiques.",
  inattendu: "Réponse de Cloudflare inattendue.",
  dns: "La vérification DNS des robots ne répond pas.",
  tronque: "Réponses de Cloudflare tronquées : aucun jour complet.",
  aucunPassage: "Cloudflare ne rend aucun passage de robot.",
} as const;

export function motifDeSautConnu(motif: string | null | undefined): string | null {
  return Object.values(MOTIFS_SAUT_DOSSIERS).find((m) => m === motif) ?? null;
}
