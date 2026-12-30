/**
 * Les pages ouvertes du guide des apporteurs d'affaires dans `/llms.txt` et `/llms-full.txt` (oui de Williams,
 * 30/12/2026). Même règle que les pages de situation : le fichier court est un index plafonné, il annonce leur NOMBRE ;
 * la liste complète, avec la réponse de chaque page, est dans la version longue. Rien d'ouvert : rien n'est dit.
 */
/** Une ligne par page OUVERTE. Une panne de lecture n'empêche jamais le fichier de sortir. */
export async function guideApporteursPourLlms(siteUrl: string): Promise<string[]> {
  try {
    const { lignesLlms } = await import("@/features/pages-apporteurs/plan-et-llms");
    const { etatEffectifPages } = await import("@/features/pages-apporteurs/vagues/etat-effectif");
    // L'état EFFECTIF : les pages du code ET celles ouvertes par vagues, comme le plan du site.
    // Base illisible : les pages du code seulement, qui n'ont pas besoin d'elle.
    const etat = await etatEffectifPages().catch(() => undefined);
    return await lignesLlms(etat, siteUrl);
  } catch (err) {
    console.error("[llms.txt] guide des apporteurs omis :", err);
    return [];
  }
}

/** La page qui définit le métier : la porte d'entrée citée dans le fichier court. */
const PAGE_ENTREE = "/fr/devenir-commercial-ia/guide/apporteur-d-affaires-definition";

/** La ligne du fichier court (section « Optional »), ou une chaîne vide tant que la page d'entrée est fermée. */
export function ligneGuideApporteursLlms(lignes: readonly string[], siteUrl: string): string {
  if (!lignes.some((l) => l.includes(`(${siteUrl}${PAGE_ENTREE})`))) return "";
  return `- [Guide de l'apporteur d'affaires](${siteUrl}${PAGE_ENTREE}): définition du métier. Pages du guide : ${lignes.length}, toutes dans la version complète.\n`;
}

/** La section de la version longue, ou une chaîne vide. */
export function sectionGuideApporteursLlms(lignes: readonly string[]): string {
  if (lignes.length === 0) return "";
  return `## Guide de l'apporteur d'affaires\n\n${lignes.join("\n")}\n\n`;
}
