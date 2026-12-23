import type { InstitutionLocale } from "./types";

const CATEGORIE: Record<string, string> = {
  pole: "Pôle de compétitivité",
  technopole: "Technopôle",
  zone: "Zone d’activité",
  universite: "Université",
  ecole: "École",
  "french-tech": "French Tech",
  gare: "Gare",
  aeroport: "Aéroport",
  cci: "CCI",
};

const sansAccent = (t: string) =>
  t.normalize("NFD").replace(/\p{M}/gu, "").replace(/’/g, "'").toLowerCase();

/**
 * Texte qui suit le nom d'une institution. La catégorie n'est pas répétée quand le rôle la dit
 * déjà (« Aéroport, aéroport de la métropole » devient « aéroport de la métropole »).
 */
export function descriptionInstitution({
  categorie,
  nom,
  role,
}: Pick<InstitutionLocale, "categorie" | "nom" | "role">): string {
  const libelle = CATEGORIE[categorie] ?? categorie;
  // « CCI Paris : CCI, chambre… » : le nom le dit déjà.
  if (categorie === "cci" && nom.startsWith("CCI")) return role;
  const r = sansAccent(role);
  const tete = sansAccent(libelle).replace("zone d'activite", "zones? d'activite");
  if (new RegExp(`^(?:(?:grande?|grand) )?${tete}`).test(r)) return role;
  // « Pôle de compétitivité, pôle européen de… » : les deux fondus en un.
  if (categorie === "pole" && r.startsWith("pole "))
    return `pôle de compétitivité ${role.slice("pôle ".length)}`;
  return `${libelle}, ${role}`;
}
