// Étape 2 : quand le registre répond sur l'entreprise, le candidat lit que son activité déclarée doit couvrir
// l'apport d'affaires et comment l'ajouter. Entreprise inventée.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ rechercher: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions", () => ({
  signerAction: vi.fn(),
  deposerPieceAction: vi.fn(),
  enregistrerActiviteAction: vi.fn(),
  enregistrerCoordonneesAction: vi.fn(),
  rechercherSirenAction: (...a: unknown[]) => h.rechercher(...a),
}));

import { DossierEnLigne, type DossierPublic } from "./DossierEnLigne";
import { TEXTES } from "./textes";

const dossier: DossierPublic = {
  id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  jeton: "j".repeat(43),
  statut: "dossier_en_cours",
  prenom: "Éloïse",
  nom: "Lefèvre",
  email: "e@exemple.fr",
  telephone: "0612345678",
  siren: null,
  siret: null,
  denomination: null,
  adresse: null,
  statutJuridique: null,
  regimeTva: null,
  numeroTva: null,
  ibanMasque: null,
  ibanSaisi: false,
  dernierMessage: null,
  pieces: [],
};

const registre = (refus: string | null) => ({
  ok: true,
  entreprise: {
    siren: "732829320",
    siret: "73282932000074",
    denomination: "Entreprise inventée",
    adresse: "1 rue des Alpes",
    naf: "47.99A",
    statutSuggere: null,
    diffusionPartielle: false,
  },
  refus,
});

async function chercher(refus: string | null) {
  h.rechercher.mockResolvedValue(registre(refus));
  render(
    <DossierEnLigne
      dossier={dossier}
      etapeInitiale={2}
      contrat={<p>Contrat</p>}
      empreinteLue={"a".repeat(64)}
      urlPdf="/pdf"
    />,
  );
  expect(screen.queryByText(TEXTES.activiteDeclaree)).toBeNull();
  fireEvent.change(screen.getByLabelText(TEXTES.siren), { target: { value: "73282932000074" } });
  fireEvent.click(screen.getByRole("button", { name: TEXTES.rechercher }));
  await vi.waitFor(() => expect(h.rechercher).toHaveBeenCalled());
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("étape 2 : l'activité déclarée doit couvrir l'apport d'affaires", () => {
  it("le registre répond : la phrase est dite, avec le guichet unique", async () => {
    await chercher(null);
    expect((await screen.findByText(TEXTES.activiteDeclaree)).textContent).toContain(
      "formalites.entreprises.gouv.fr",
    );
  });

  it("entreprise refusée : le refus seul, pas de conseil", async () => {
    await chercher("Refus inventé.");
    await screen.findByText("Refus inventé.");
    expect(screen.queryByText(TEXTES.activiteDeclaree)).toBeNull();
  });
});
