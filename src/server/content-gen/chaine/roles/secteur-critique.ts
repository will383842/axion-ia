/**
 * Secteur à incarner pour la critique : celui du sujet (slug du plan, « btp », « services »…), jamais
 * le métier du lecteur (« dirigeant de PME » n'est pas un secteur). Sujet sans secteur : le dit.
 */
export function secteurPourCritique(secteurSlug: string | null | undefined): string {
  const lisible = (secteurSlug ?? "").replace(/[_-]+/g, " ").trim();
  return lisible === "" ? "tous secteurs (sujet transversal)" : lisible;
}
