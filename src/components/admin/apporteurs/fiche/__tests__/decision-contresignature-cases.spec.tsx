import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ apercu: vi.fn(), appliquer: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  apercuDecisionAction: (i: unknown) => h.apercu(i),
  appliquerDecisionAction: (i: unknown) => h.appliquer(i),
}));

import { DecisionDossier } from "../DecisionDossier";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const EMAIL = { destinataire: "c@exemple.fr", sujet: "Votre contrat", html: "<p>ok</p>" };

beforeEach(() => vi.clearAllMocks());

describe("contresignature : les cases à cocher", () => {
  it("avant le clic : annonce ce qu'il faudra cocher", () => {
    render(<DecisionDossier apporteurId={ID} />);
    expect(screen.getByText(/Au clic sur « Oui, contresigner »/)).toHaveTextContent(/cocher/);
  });

  it("l'encadré des cases est AU-DESSUS du lecteur, le texte d'aide sous le bouton grisé", async () => {
    h.apercu.mockResolvedValue({ ok: true, email: EMAIL, alerteNom: "Nom hors registre" });
    const u = userEvent.setup();
    render(<DecisionDossier apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: "Oui, contresigner" }));
    const alerte = await screen.findByRole("alert");
    const apercu = screen.getByRole("region", { name: "Aperçu de l'e-mail" });
    const lecteur = within(apercu).getByTitle(/Aperçu : Votre contrat/);
    // L'encadré précède le lecteur dans le document.
    expect(alerte.compareDocumentPosition(lecteur) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const envoyer = await screen.findByRole("button", {
      name: "Contresigner et envoyer le contrat",
    });
    expect(envoyer).toBeDisabled();
    expect(screen.getByText("Cochez la case ci-dessus.")).toBeInTheDocument();
    await u.click(screen.getByRole("checkbox"));
    expect(screen.queryByText("Cochez la case ci-dessus.")).toBeNull();
  });

  it("deux cases : « Cochez les deux cases ci-dessus. »", async () => {
    h.apercu.mockResolvedValue({
      ok: true,
      email: EMAIL,
      alerteNom: "Nom hors registre",
      kbisACocher: "Kbis vérifié",
    });
    const u = userEvent.setup();
    render(<DecisionDossier apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: "Oui, contresigner" }));
    expect(await screen.findByText("Cochez les deux cases ci-dessus.")).toBeInTheDocument();
  });
});
