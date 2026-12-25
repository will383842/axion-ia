import { getVilleCore } from "@/content/villes/core";

/**
 * Chemins ISR à revalider pour les villes citées par un article publié (5 hubs par ville).
 * Lit `@/content/villes/core` (champs structurels) et JAMAIS `@/content/villes` : ce dernier
 * charge ~24 Mo de textes, trop pour le conteneur worker (1 Go). Ville inconnue : rien.
 */
export function cheminsRevalidationVilles(slugs: readonly string[]): string[] {
  const chemins: string[] = [];
  for (const slug of slugs) {
    const ville = getVilleCore(slug);
    if (!ville) continue;
    chemins.push(
      `/fr/implantations/${ville.region}/${ville.slug}`,
      `/fr/audit/par-ville/${ville.slug}`,
      `/fr/interventions/par-ville/${ville.slug}`,
      `/fr/implementation/par-ville/${ville.slug}`,
      `/fr/un-a-un/par-ville/${ville.slug}`,
    );
  }
  return chemins;
}
