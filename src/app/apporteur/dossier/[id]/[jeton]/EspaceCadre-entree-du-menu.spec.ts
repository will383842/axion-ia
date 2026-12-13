// Verrou de `entreeDuMenu` : pour CHAQUE route de l'espace apporteur (`src/app/apporteur/dossier/[id]/[jeton]/**`),
// l'entrée du menu (cinq entrées, six depuis le lot DS-27 : « Ma page web » après « Accueil ») qui s'allume. Un onglet ajouté ou déplacé sans mise à jour rougit ici.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => true,
}));
vi.mock("./actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));

import { entreeDuMenu } from "./EspaceCadre";
import { ONGLETS, type Onglet, type OngletMenu } from "./textes-espace";

// route (relative à /apporteur/dossier/[id]/[jeton]) → [onglet passé à EspaceCadre, entrée de menu attendue]
const ROUTES: [string, Onglet, OngletMenu][] = [
  ["/ (accueil)", "accueil", "accueil"],
  ["/entreprises", "entreprises", "entreprises"],
  ["/supports", "supports", "supports"],
  ["/commissions", "documents", "documents"],
  ["/mes-commissions", "commissions", "commissions"],
  ["/stats", "stats", "commissions"],
  ["/factures", "factures", "commissions"],
  ["/documents", "documents", "documents"],
  ["/outils", "documents", "documents"],
  ["/ma-page", "mapage", "mapage"],
  ["/ma-page/apercu", "mapage", "mapage"],
  ["/ma-page/corriger", "mapage", "mapage"],
  ["/ma-page/retirer", "mapage", "mapage"],
  ["/demandes", "mapage", "mapage"],
  ["/aide", "aide", "documents"],
  ["/challenge", "challenge", "documents"],
  ["/challenge/reglements", "challenge", "documents"],
  ["/challenge/reglement/[challengeId]", "challenge", "documents"],
];

describe("entreeDuMenu : une entrée par route de l'espace apporteur", () => {
  it.each(ROUTES)("%s (onglet %s) allume « %s »", (_route, onglet, entree) => {
    expect(entreeDuMenu(onglet)).toBe(entree);
  });

  it("couvre tous les onglets connus", () => {
    const couverts = new Set(ROUTES.map(([, o]) => o));
    for (const o of Object.keys(ONGLETS) as Onglet[]) expect(couverts.has(o)).toBe(true);
  });
});
