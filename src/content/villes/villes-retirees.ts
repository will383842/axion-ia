/**
 * Villes dont les pages ne sont plus gardées (décision de Will du 21/12) : 301 vers la ville la plus
 * proche de la même région (`src/lib/redirections/villes-retirees.ts`). Filtrées à la source dans
 * `core.ts` : ni page, ni plan du site, ni lien interne. Les fichiers de textes restent au dépôt.
 * Module sans import : lu aussi par la configuration Next.
 */
export const VILLES_RETIREES: ReadonlyMap<string, { region: string; cible: string }> = new Map([
  ["roanne", { region: "auvergne-rhone-alpes", cible: "lyon" }],
  ["montrouge", { region: "ile-de-france", cible: "paris" }],
]);
