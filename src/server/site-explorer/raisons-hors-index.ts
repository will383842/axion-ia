/**
 * Raisons STRUCTURÉES d'une page hors index exprès (colonne `noindexReason`). L'inventaire SEO y lit ce que
 * la page doit répondre : changer un texte ici le change partout, il n'est recopié nulle part.
 *
 * Fichier à part : l'inspecteur et le détecteur d'anomalies du worker les lisent sans charger les contenus
 * dont `indexability.ts` a besoin.
 */
export const RAISONS_HORS_INDEX = {
  fermee: "Page hors index (technique / tunnel)",
  privee: "Page privée ou à jeton : noindex, connexion ou 404",
  redirigee: "Page redirigée exprès",
  canoniqueAilleurs: "Adresse de référence ailleurs (canonique)",
  ficheNoindex: "Fiche de galerie en noindex (texte court, ville non indexée ou image masquée)",
  eteinte: "Page éteinte exprès (404)",
  robots: "Fermée aux robots par robots.txt",
} as const;
export type RaisonHorsIndex = (typeof RAISONS_HORS_INDEX)[keyof typeof RAISONS_HORS_INDEX];

/**
 * Pages privées qui répondent 404 EXPRÈS quand on les ouvre sans le jeton de leur lien : l'explorateur n'en a
 * jamais. Toute autre page privée (formulaire, connexion) doit répondre : son 404 est une panne. Celles qu'un
 * réglage éteint sont dites `eteinte` par `route-enumerator.ts`.
 * Liste tenue à jour par `src/app/__tests__/site-explorer-pages-eteintes.spec.ts`.
 */
export const PAGES_404_SANS_JETON: ReadonlyArray<string> = [
  "/fr/appel/annuler",
  "/fr/appel/confirme",
  "/fr/appel/reporter",
];

/**
 * Fin de l'adresse de téléchargement de la galerie. Elle remet un FICHIER et compte un téléchargement à chaque
 * lecture : recensée, mais jamais inspectée ni jugée comme une page.
 */
export const FIN_TELECHARGEMENT = "/telecharger";
export const estTelechargement = (pathPattern: string): boolean =>
  pathPattern.endsWith(FIN_TELECHARGEMENT);
