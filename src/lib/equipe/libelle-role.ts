import { CATEGORIES } from "./categories";
import type { FichePublique } from "./types";
import { localiserDansDepartement } from "./departements";
import { roleCollaborateur } from "./depuis-arrivee";

/**
 * Libellé de rôle d'une personne, partagé par la carte, le hub, la carte de France, les zones, le sous-titre
 * de la fiche et les llms. Un collaborateur : « Collaboratrice Axion-IA.com à {Ville} » (ville masquée :
 * le département) ; les autres catégories gardent le libellé de leur catégorie. L'intitulé libre
 * (`jobTitle`) d'un collaborateur n'est JAMAIS repris.
 */
export function libelleRole(
  f: Pick<FichePublique, "categorie" | "accord" | "ville" | "departement">,
): string {
  if (f.categorie !== "apporteur") return CATEGORIES[f.categorie].libelleSingulier;
  const base =
    f.accord === "n"
      ? roleCollaborateur("n")
      : `${f.accord === "f" ? "Collaboratrice" : "Collaborateur"} Axion-IA.com`;
  // Ville masquée (choix de la personne) : le département seul, jamais la ville.
  const lieu = f.ville ? `à ${f.ville}` : localiserDansDepartement(f.departement);
  return lieu ? `${base} ${lieu}` : base;
}

/**
 * Rôle court ACCORDÉ, pour les `aria-label` : « Collaboratrice » ou « Collaborateur » (accord neutre : les
 * deux formes) ; les autres catégories gardent leur libellé singulier. Jamais un texte fixe.
 */
export function libelleRoleAccorde(f: Pick<FichePublique, "categorie" | "accord">): string {
  if (f.categorie !== "apporteur") return CATEGORIES[f.categorie].libelleSingulier;
  return f.accord === "f"
    ? "Collaboratrice"
    : f.accord === "m"
      ? "Collaborateur"
      : "Collaboratrice ou collaborateur";
}
