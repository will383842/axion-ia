/** Pictogramme d'un secteur d'après son nom (BTP, artisanat, commerce) ; repli : la mesure. */
export function illDeSecteur(nom: string, rang: number): string {
  const n = nom.toLowerCase();
  if (/b[aâ]timent|btp|chantier|plaqui|électric|menuis|second/.test(n)) return "ill-btp";
  if (/artisan|atelier|fabric|industri/.test(n)) return "ill-rabot";
  if (/commerce|négoce|boutique|vente|magasin/.test(n)) return "ill-store";
  return ["ill-mesure", "ill-integrer", "ill-coach"][rang % 3] ?? "ill-mesure";
}
