/**
 * Image de partage (`og:image`, `twitter:image`) des pages d'image de la galerie.
 *
 * Les réseaux recadrent les grands aperçus vers 1,91:1 : une image carrée, en hauteur, 4:3 ou 3:2 y perd son titre ou
 * son logo. Pour ces formats, la page déclare une carte 1200 × 630 où l'image est posée ENTIÈRE sur des marges unies
 * (`/api/og/galerie/<slug>.jpg`). La carte ne sert qu'au partage : la page, les données structurées et le plan du site
 * gardent le vrai fichier. Fonctions pures.
 */

export const CARTE_PARTAGE = { largeur: 1200, hauteur: 630 } as const;

/** Part de l'image qu'un recadrage vers 1,91:1 peut enlever sans dommage. Au-delà, on sert la carte. */
const PERTE_TOLEREE = 0.02;

/** À augmenter à chaque changement de rendu : les adresses changent, donc les caches aussi. */
const RENDU = "1";

/** Vrai si les réseaux couperaient cette image. Taille inconnue : vrai, la carte ne coupe jamais rien. */
export function seraitRecadree(largeur?: number | null, hauteur?: number | null): boolean {
  if (!largeur || !hauteur) return true;
  const r = largeur / hauteur / (CARTE_PARTAGE.largeur / CARTE_PARTAGE.hauteur);
  return 1 - Math.min(r, 1 / r) > PERTE_TOLEREE;
}

/** Valeur de `v` : rendu de la carte + empreinte de l'image. */
export function versionCartePartage(empreinte: string | null): string {
  return empreinte ? `${RENDU}-${empreinte}` : RENDU;
}

/** L'extension `.jpg` laisse le CDN mettre la carte en cache comme un fichier d'image ordinaire. */
export function urlCartePartage(siteUrl: string, slug: string, empreinte: string | null): string {
  return `${siteUrl}/api/og/galerie/${encodeURIComponent(slug)}.jpg?v=${versionCartePartage(empreinte)}`;
}
