// Ce que la carte « à traiter » dit du registre public : un seul endroit pour les deux dessins.

import type { EtatRegistre } from "@/features/apporteurs-reseau/registre-presentation";

export const REGISTRE_PAS_VERIFIE = "Registre pas encore vérifié";

const ALERTES: Partial<Record<EtatRegistre, string>> = {
  fermee: "Établissement fermé au registre",
  introuvable: "Établissement introuvable au registre",
};

/**
 * `alerte` : fermé ou introuvable. `pasVerifie` : jamais contrôlé ou registre muet.
 * « Rien de connu » ne se dit que si les deux sont vides.
 */
export function constatAffiche(etat: EtatRegistre | undefined) {
  return {
    alerte: (etat && ALERTES[etat]) ?? null,
    pasVerifie: !etat || etat === "indisponible",
  };
}
