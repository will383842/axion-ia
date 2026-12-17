/**
 * Lecture de l'offre de priorité pour l'espace de l'apporteur. Tout passe par l'interrupteur
 * `equipe.garde_demandes` (éteint : aucune lecture, `garde` reste absent, l'ancienne vue s'affiche telle quelle)
 * et par `lireGarde` du dépôt. Colonne ou table absente : on ne garde rien, jamais d'exception.
 */
import { lireGarde, REGIME_GARDE } from "@/server/equipe/demandes/garde-repository";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import type { DemandeEspace } from "./types";

export async function gardeAllumee(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes);
  } catch {
    return false;
  }
}

/** Ajoute `garde` aux demandes du régime. Interrupteur éteint ou erreur : la liste revient inchangée. */
export async function avecGardes(demandes: DemandeEspace[]): Promise<DemandeEspace[]> {
  if (demandes.length === 0 || !(await gardeAllumee())) return demandes;
  try {
    const vues = await Promise.all(demandes.map((d) => lireGarde(d.id)));
    return demandes.map((d, i) => {
      const v = vues[i];
      if (!v || v.regime !== REGIME_GARDE) return d;
      const { etat, ...garde } = v;
      // Verdict G4 / avenant [X].18 (b) : nom, e-mail, téléphone et message du client ne sortent qu'APRÈS
      // l'acceptation (« RESERVEE »). Pendant l'offre comme après la caducité, la demande n'en porte aucun.
      if (etat !== "RESERVEE") {
        return { ...d, contactNom: null, telephone: null, email: null, message: null, garde };
      }
      return { ...d, garde };
    });
  } catch {
    return demandes;
  }
}
