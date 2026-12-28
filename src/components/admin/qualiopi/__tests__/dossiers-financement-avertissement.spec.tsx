/**
 * Décision du financeur enregistrée, parts du dossier non recalculées : le panneau dit les deux.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const a = vi.hoisted(() => ({ transition: vi.fn() }));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  creerDossierFinancementAction: vi.fn(),
  transitionnerDossierAction: (...x: unknown[]) => a.transition(...x),
}));

import { DossiersFinancementPanel } from "../DossiersFinancementPanel";

const dossier = {
  id: "d-1",
  type: "opco",
  statut: "envoye",
  financeurNom: "Atlas",
  clientRaisonSociale: "Acme",
  numeroDossierExterne: null,
  montantDemandeCents: 100_000,
  montantAccordeCents: null,
  subrogation: true,
  nbPayeurs: 1,
};
const refuser = () => {
  render(<DossiersFinancementPanel dossiers={[dossier]} clients={[]} canWrite />);
  fireEvent.click(screen.getByRole("button", { name: "→ Refusé" }));
};

beforeEach(() => a.transition.mockReset());
afterEach(cleanup);

describe("DossiersFinancementPanel — parts non recalculées", () => {
  it("le statut est annoncé ET l'avertissement s'affiche", async () => {
    a.transition.mockResolvedValue({
      data: { statut: "refuse", avertissement: "Parts à vérifier." },
    });
    refuser();
    expect((await screen.findByRole("alert")).textContent).toBe("Parts à vérifier.");
    expect(screen.getByText("Dossier → Refusé.")).toBeTruthy();
  });

  it("parts recalculées : aucun avertissement", async () => {
    a.transition.mockResolvedValue({ data: { statut: "refuse" } });
    refuser();
    expect(await screen.findByText("Dossier → Refusé.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
