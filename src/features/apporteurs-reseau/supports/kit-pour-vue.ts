/**
 * Le kit réseaux d'une personne, prêt pour les vues « Mes supports » (espace et console) : le kit, ou la raison
 * de son absence. Ne lève jamais : une panne donne « indisponible », la page s'affiche quand même.
 */
import "server-only";

import { kitDe, lirePersonneKit, type KitPersonne } from "./reseaux";

export type RaisonSansKit = "page-hors-ligne" | "sans-accord" | "indisponible";

export async function lireKitPourVue(
  dossierId: string,
  prenom: string,
): Promise<{ kit: KitPersonne | null; kitRaison: RaisonSansKit }> {
  try {
    const etat = await lirePersonneKit(dossierId, prenom);
    if (etat.etat === "pret" || etat.etat === "sans-page")
      return { kit: kitDe(etat.personne), kitRaison: "indisponible" };
    return { kit: null, kitRaison: etat.etat };
  } catch {
    return { kit: null, kitRaison: "indisponible" };
  }
}
