export { libelleRole, libelleRoleAccorde } from "@/lib/equipe/libelle-role";
import type { FichePublique } from "@/lib/equipe";

/** Palette de la PERSONNE (accord de sa fiche) ; `neutre` quand l'accord n'est ni « elle » ni « lui ». */
export function paletteCarte(
  f: Pick<FichePublique, "accord">,
): "collaboratrice" | "collaborateur" | "neutre" {
  return f.accord === "f" ? "collaboratrice" : f.accord === "m" ? "collaborateur" : "neutre";
}
