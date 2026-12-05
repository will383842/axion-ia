// ⚠️ AUCUN import. Les cases à cocher avant « Contresigner » : une par vérification demandée,
// dans l'ordre d'affichage. Le serveur revérifie chacune ; ici, seulement ce que l'on montre.

export type CaseAContresigner = "nom" | "kbis";

export function casesAContresigner(e: {
  alerteNom: string | null;
  kbisACocher: string | null;
}): CaseAContresigner[] {
  const cases: CaseAContresigner[] = [];
  if (e.alerteNom) cases.push("nom");
  if (e.kbisACocher) cases.push("kbis");
  return cases;
}
