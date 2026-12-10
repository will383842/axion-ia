/**
 * Réseau d'apporteurs — l'interrupteur de « Pour moi » (écran E-18) et du MENU DE LA MAQUETTE (lot DS-14).
 * Ouvre : la page `pour-moi` et, avec le nouveau design allumé pour cet apporteur, le menu de la maquette
 * (Mon travail : Accueil, Mes entreprises, Mes commissions · Mes ressources : Pour mes clients, Pour moi).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_POUR_MOI_ENABLED` vaut exactement "true". Lu à CHAQUE
 * appel, jamais figé à l'import. Côté SERVEUR seulement (pas `NEXT_PUBLIC_`). Coolify pilote l'allumage ;
 * le code ne le pose jamais. Patron : `supports/interrupteur.ts`.
 *
 * TODO : le lot D7 de EXEC-FILE (page provisoire) pose le même interrupteur ; à la fusion du premier des deux,
 * l'autre reprend ce module tel quel. Ne pas en créer un second.
 */
import { espaceV10Pour } from "./interrupteur-espace-v10";

export function pourMoiActif(): boolean {
  return process.env.APPORTEUR_POUR_MOI_ENABLED === "true";
}

/** Vrai si cet apporteur voit le menu de la maquette : nouveau design ET « Pour moi » allumés. */
export function menuMaquettePour(apporteurId: string): boolean {
  return espaceV10Pour(apporteurId) && pourMoiActif();
}
