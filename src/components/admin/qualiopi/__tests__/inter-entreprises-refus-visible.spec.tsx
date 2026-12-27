/**
 * Le motif d'un refus du serveur s'affiche tel quel, pour les deux gestes du bloc
 * « Inter-entreprises » : la case de la session et le payeur d'une place.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ session: vi.fn(), place: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("@/server/actions/qualiopi/inter-entreprises", () => ({
  setSessionInterEntreprisesAction: h.session,
  setEnrollmentFinancementAction: h.place,
}));
vi.mock("@/server/actions/qualiopi/factures-inter", () => ({
  genererFactureParInscriptionAction: vi.fn(),
}));

import { InterEntreprisesSection } from "../InterEntreprisesSection";

const afficher = () =>
  render(
    <InterEntreprisesSection
      sessionId="s"
      interEntreprises
      clients={[
        { id: "a", label: "Entreprise A" },
        { id: "b", label: "Entreprise B" },
      ]}
      enrollments={[
        {
          id: "e",
          traineeNom: "Alex Essai",
          financementType: "direct",
          clientId: "a",
          numeroDossierOpco: null,
          edofVerifie: false,
          montantHtEuros: null,
        },
      ]}
    />,
  );

describe("le refus du serveur est affiché", () => {
  beforeEach(() => vi.clearAllMocks());

  it("changer le payeur d'une place", async () => {
    h.place.mockResolvedValue({ error: "Une facture est déjà émise pour cette place." });
    afficher();
    fireEvent.change(screen.getByLabelText("Payeur (employeur)"), { target: { value: "b" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Une facture est déjà émise pour cette place.",
    );
    expect(h.place).toHaveBeenCalledWith(expect.objectContaining({ clientId: "b" }));
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it("décocher « Session inter-entreprises » : la case reste cochée", async () => {
    h.session.mockResolvedValue({ error: "2 places de cette session n'ont pas de payeur" });
    afficher();
    const caseInter = screen.getByRole<HTMLInputElement>("checkbox");
    fireEvent.click(caseInter);
    expect((await screen.findByRole("alert")).textContent).toMatch(/^2 places/);
    expect(h.session).toHaveBeenCalledWith({ sessionId: "s", interEntreprises: false });
    expect(caseInter.checked).toBe(true);
  });
});
