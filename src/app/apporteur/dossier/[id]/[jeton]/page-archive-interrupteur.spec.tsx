// Le lien de l'espace est coupé à la fin du contrat : un résilié dont l'argent est encore
// en jeu ne voit que le mode restreint (dépôt des attestations), plus les liens de l'ancienne
// archive. Le nom du fichier date de la règle d'avant.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => ({
    id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    prenom: "Marie",
    nom: "Dupont",
    restreint: true,
    statut: "resilie",
    aContratSigne: true,
    pieces: [],
  })),
  vigilanceDemandeeA: vi.fn(async () => false),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => []),
}));
vi.mock("@/features/apporteurs-reseau/contrat-pdf", () => ({
  empreinte: () => "",
  texteDuContrat: () => "",
}));
vi.mock("@/features/apporteurs-reseau/signature", async () => {
  const regles = await import("@/features/apporteurs-reseau/signature-regles");
  return {
    etatDeLaPage: regles.etatDeLaPage,
    libelleMotif: regles.libelleMotif,
    manquesDuDossier: regles.manquesDuDossier,
    valeursDuContrat: regles.valeursDuContrat,
  };
});
vi.mock("./DeclarationEntreprise", () => ({ DeclarationEntreprise: () => null }));
vi.mock("./ListeDeclarations", () => ({ ListeDeclarations: () => null }));
vi.mock("./DepotPiece", () => ({ DepotPiece: () => null }));
vi.mock("./DossierEnLigne", () => ({ DossierEnLigne: () => null }));
vi.mock("./ContratLisible", () => ({ ContratLisible: () => null }));

import Page from "./page";

async function rendre() {
  return renderToStaticMarkup(
    await Page({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) }),
  );
}

describe("résilié en mode restreint", () => {
  it("ne propose que le dépôt des attestations, plus aucun lien d'archive", async () => {
    const html = await rendre();
    expect(html).toContain("Vos commissions restent dues");
    expect(html).not.toContain("Votre contrat a pris fin");
    expect(html).not.toContain("mes-commissions");
    expect(html).not.toContain("/contrat?dl=1");
  });
});
