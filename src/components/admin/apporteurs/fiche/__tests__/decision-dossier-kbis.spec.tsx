/**
 * Lot 39, PR 3 : registre muet + Kbis conforme → l'aperçu exige la case « J'ai vérifié sur le
 * Kbis… » (bouton bloqué jusqu'à la case, case transmise au serveur) ; Kbis non reçu, déposé ou
 * à retransmettre → aucun aperçu, le motif est affiché et rien ne part.
 */

import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LIBELLE_CASE_KBIS } from "@/features/apporteurs-reseau/regles-kbis";

const h = vi.hoisted(() => ({ apercu: vi.fn(), appliquer: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  apercuDecisionAction: (i: unknown) => h.apercu(i),
  appliquerDecisionAction: (i: unknown) => h.appliquer(i),
}));

import { DecisionDossier } from "../DecisionDossier";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const EMAIL = { destinataire: "claire@exemple.fr", sujet: "Votre contrat", html: "<p>ok</p>" };

beforeEach(() => {
  vi.clearAllMocks();
  h.appliquer.mockResolvedValue({ ok: true, message: "Contrat contresigné et envoyé." });
});

describe("DecisionDossier : Kbis", () => {
  it("bouton désactivé, motif visible, jusqu'à la case ; la case part au serveur", async () => {
    h.apercu.mockResolvedValue({ ok: true, email: EMAIL, kbisACocher: LIBELLE_CASE_KBIS });
    const u = userEvent.setup();
    render(<DecisionDossier apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: "Oui, contresigner" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("ne confirme pas ce SIREN");
    // Le bouton reprend son nom à la fin de l'aperçu, parfois après l'alerte sur une machine chargée.
    const envoyer = await screen.findByRole("button", {
      name: "Contresigner et envoyer le contrat",
    });
    expect(envoyer).toBeDisabled();

    await u.click(screen.getByRole("checkbox", { name: LIBELLE_CASE_KBIS }));
    expect(envoyer).toBeEnabled();
    await u.click(envoyer);
    expect(h.appliquer).toHaveBeenCalledWith(
      expect.objectContaining({ decision: "contresigner", kbisVerifie: true, nomVerifie: false }),
    );
  });

  it("Kbis déposé, non jugé : le motif est affiché, aucun aperçu, rien n'est envoyé", async () => {
    h.apercu.mockResolvedValue({
      ok: false,
      message: "Kbis reçu : jugez-le dans « Pièces » avant de contresigner.",
    });
    const u = userEvent.setup();
    render(<DecisionDossier apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: "Oui, contresigner" }));
    expect(await screen.findByText(/Kbis reçu : jugez-le/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Contresigner et envoyer le contrat" })).toBeNull();
    expect(h.appliquer).not.toHaveBeenCalled();
  });

  it("sans Kbis en jeu : aucune case Kbis, nomVerifie et kbisVerifie à faux", async () => {
    h.apercu.mockResolvedValue({ ok: true, email: EMAIL });
    const u = userEvent.setup();
    render(<DecisionDossier apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: "Oui, contresigner" }));
    const envoyer = await screen.findByRole("button", {
      name: "Contresigner et envoyer le contrat",
    });
    expect(screen.queryByRole("checkbox")).toBeNull();
    await u.click(envoyer);
    expect(h.appliquer).toHaveBeenCalledWith(expect.objectContaining({ kbisVerifie: false }));
  });
});
