// Les règles du menu de l'espace (onglets visibles, menu à cinq entrées), communes aux deux cadres. Module pur,
// sans composant : le cadre des dernières pages les prend sans tirer de code dans le navigateur.
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";

import type { Onglet, OngletMenu } from "./textes-espace";

/**
 * Les onglets visibles, dans l'ordre du menu. Commissions, stats et factures
 * suivent l'interrupteur « Mes commissions » ; challenge suit le sien.
 */
export function ongletsVisibles(): Onglet[] {
  const commissions = mesCommissionsActive();
  if (menuSimplifie()) {
    // « Ma page web » juste après « Accueil » (DS-27). « Mes supports » seulement si la carte ou les fiches sont allumées,
    // « Mes commissions » suit son interrupteur, « Mon compte » (l'adresse /documents) est toujours là.
    const menu: Onglet[] = ["accueil", "mapage", "entreprises"];
    if (carteVisiteActive() || supportsFichesActifs()) menu.push("supports");
    if (commissions) menu.push("commissions");
    menu.push("documents");
    return menu;
  }
  const onglets: Onglet[] = ["accueil", "entreprises", "mapage"];
  if (commissions) onglets.push("commissions", "stats");
  if (challengesEspaceActifs()) onglets.push("challenge");
  onglets.push("documents");
  if (carteVisiteActive()) onglets.push("supports");
  if (commissions) onglets.push("factures");
  onglets.push("aide");
  return onglets;
}

/**
 * Le menu à cinq entrées est derrière l'interrupteur des fiches : ÉTEINT, l'espace reste tel qu'il était.
 */
export function menuSimplifie(): boolean {
  return supportsFichesActifs();
}

/** L'entrée du menu simplifié qui porte une page : factures et stats sont sous « Mes commissions », etc. */
export function entreeDuMenu(actif: Onglet): OngletMenu {
  if (actif === "stats" || actif === "factures") return "commissions";
  if (actif === "aide" || actif === "challenge") return "documents";
  return actif;
}
