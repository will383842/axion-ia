// Ligne « Infographies » de `llms.txt` et `llms-full.txt` (lot S-4, plan § 4.6).
//
// Elle renvoie aux pages qui portent des infographies et au plan des images. Les pages citées sont
// celles que `sitemaps/images-fr.xml` déclare (mêmes filtres : liste fermée, pas de 301, crédit
// complet), lues avec la même interrupteur : éteint ou base du build ⇒ aucune ligne, et les deux
// fichiers restent strictement ce qu'ils étaient. Bornée : le plafond de taille de `llms.txt` est
// verrouillé par `llms-cible.spec.ts`.

import { entreesEpinglesSitemap, lireEpinglesPourSitemap } from "@/server/epingles/sitemap";

export const MAX_PAGES_LLMS = 6;

export async function pagesAvecInfographiesPourLlms(): Promise<string[]> {
  const lignes = await lireEpinglesPourSitemap();
  if (lignes.length === 0) return [];
  return entreesEpinglesSitemap(lignes).map((e) => e.chemin);
}

/** Une ligne (terminée par un saut de ligne), ou `""` sans page. */
export function ligneInfographiesLlms(chemins: readonly string[], siteUrl: string): string {
  const pages = chemins.slice(0, MAX_PAGES_LLMS);
  if (pages.length === 0) return "";
  const liens = pages.map((c) => `[${c}](${siteUrl}${c})`).join(", ");
  return `- [Infographies](${siteUrl}/sitemaps/images-fr.xml): infographies illustrées, avec texte et crédit, sur ${liens}.\n`;
}
