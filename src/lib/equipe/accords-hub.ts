/**
 * E4 : accords des intertitres du hub, selon les personnes publiées. Module PUR, même gabarit
 * pour 1 ou 200 personnes.
 *
 * Règle : un seul accord connu → cet accord ; pas d'accord connu (« n ») → les deux formes ; plusieurs
 * personnes de même accord féminin → féminin pluriel ; sinon le masculin pluriel, qui désigne aussi les mélanges.
 */
import type { Accord, Categorie } from "./types";

type Accords = ReadonlyArray<Accord>;

const FEMININ_SINGULIER: Partial<Record<Categorie, string>> = {
  apporteur: "Collaboratrice",
  developpeur: "Développeuse",
};
const FEMININ_PLURIEL: Partial<Record<Categorie, string>> = {
  apporteur: "Collaboratrices",
  developpeur: "Développeuses",
};

/**
 * Intertitre d'une catégorie : singulier pour une seule personne (accordé), pluriel au-delà (féminin si toutes
 * les personnes sont des femmes). Une catégorie sans forme féminine (« Spécialiste IA », « Partenaire »)
 * garde son libellé.
 */
export function intertitreCategorie(
  categorie: Categorie,
  libelles: { singulier: string; pluriel: string },
  accords: Accords,
): string {
  if (accords.length === 1) {
    const a = accords[0];
    if (a === "f") return FEMININ_SINGULIER[categorie] ?? libelles.singulier;
    if (a === "m") return libelles.singulier;
    const f = FEMININ_SINGULIER[categorie];
    return f ? `${f} ou ${libelles.singulier.toLocaleLowerCase("fr")}` : libelles.singulier;
  }
  if (accords.length > 1 && accords.every((a) => a === "f")) {
    return FEMININ_PLURIEL[categorie] ?? libelles.pluriel;
  }
  return libelles.pluriel;
}
