/**
 * E4 : accords du compteur et des intertitres du hub, selon les personnes publiées. Module PUR, même gabarit
 * pour 1 ou 200 personnes.
 *
 * Règle : un seul accord connu → cet accord ; pas d'accord connu (« n ») → « collaboratrice ou collaborateur » ;
 * plusieurs personnes de même accord féminin → féminin pluriel ; sinon le masculin pluriel, qui désigne
 * aussi les mélanges (« collaborateurs et collaboratrices » dans les phrases de tête).
 */
import type { Accord, Categorie } from "./types";

type Accords = ReadonlyArray<Accord>;

/** Mot du compteur du hub : « collaboratrice », « collaborateur », « collaboratrices », « collaborateurs »… */
export function motCompteurCollaborateurs(accords: Accords): string {
  if (accords.length === 1) {
    const a = accords[0];
    if (a === "f") return "collaboratrice";
    if (a === "m") return "collaborateur";
    return "collaboratrice ou collaborateur";
  }
  if (accords.length > 1 && accords.every((a) => a === "f")) return "collaboratrices";
  return "collaborateurs";
}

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

/**
 * Pastille du hub : le nombre affiché et les accords qui servent à écrire le mot sont toujours ceux des MÊMES
 * personnes. On compte les personnes placées sur la carte ; si aucune ne l'est, on reprend la liste affichée
 * (jamais 0 devant une liste non vide).
 */
export function pastilleHub(
  placees: Accords,
  listees: Accords,
): { nombre: number; accords: Accords } {
  const accords = placees.length > 0 ? placees : listees;
  return { nombre: accords.length, accords };
}
