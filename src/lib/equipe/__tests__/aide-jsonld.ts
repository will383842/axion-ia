import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { ficheDepuisProvisoire } from "../depuis-provisoire";
import { fichePublique } from "..";
import type { FicheProvisoirePublique } from "../provisoire-lecture";

/** Les nœuds JSON-LD de la page générique, et seulement les nœuds Person. */
export function jsonLdFicheProvisoireTest(f: FicheProvisoirePublique): boolean {
  const { fiche, contenu } = ficheDepuisProvisoire(f);
  const publique = fichePublique(fiche)!;
  const graphe = buildGrapheCollaborateur(publique, contenu, { hub: null }) as unknown as Array<
    Record<string, unknown>
  >;
  const personne = graphe.find((n) => n["@type"] === "Person");
  if (!personne) return false;
  if ("familyName" in personne) return false;
  if (personne["jobTitle"] !== "Collaborateur d'Axion-IA.com") return false;
  if ("image" in personne) return false;
  return personne["givenName"] === f.prenom && "workLocation" in personne;
}
