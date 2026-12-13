import { CATEGORIES } from "@/lib/equipe";
import type { FichePublique } from "@/lib/equipe";
import { localiserDansDepartement } from "@/lib/equipe/departements";

/**
 * Libellé de rôle d'une personne, partagé par la petite fiche de la carte et la carte du hub.
 * Un collaborateur du réseau : « Collaboratrice Axion-IA.com à {Ville} » (ville masquée : le département) ;
 * les autres catégories gardent le libellé de leur catégorie.
 */
export function libelleRole(f: FichePublique): string {
  if (f.categorie !== "apporteur") return CATEGORIES[f.categorie].libelleSingulier;
  const base = `${f.accord === "f" ? "Collaboratrice" : "Collaborateur"} Axion-IA.com`;
  // Ville masquée (choix de la personne) : le département seul, jamais la ville.
  const lieu = f.ville ? `à ${f.ville}` : localiserDansDepartement(f.departement);
  return lieu ? `${base} ${lieu}` : base;
}

/** Palette de la PERSONNE (accord de sa fiche) ; `neutre` quand l'accord n'est ni « elle » ni « lui ». */
export function paletteCarte(
  f: Pick<FichePublique, "accord">,
): "collaboratrice" | "collaborateur" | "neutre" {
  return f.accord === "f" ? "collaboratrice" : f.accord === "m" ? "collaborateur" : "neutre";
}
