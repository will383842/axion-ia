/**
 * Registre indisponible : le bouton « Oui, contresigner » est désactivé tant qu'aucun Kbis
 * conforme n'est au dossier (le texte dit pourquoi). Avec un Kbis conforme et un registre
 * toujours muet, l'aperçu exige la case « J'ai vérifié sur le Kbis », transmise au serveur.
 */

import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ apercu: vi.fn(), appliquer: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  apercuDecisionAction: (i: unknown) => h.apercu(i),
  appliquerDecisionAction: (i: unknown) => h.appliquer(i),
}));

import { DecisionDossier } from "../DecisionDossier";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const EMAIL = { destinataire: "claire@exemple.fr", sujet: "Votre contrat", html: "<p>ok</p>" };
const BLOCAGE =
  "Registre indisponible : contresignature impossible tant que l'extrait Kbis n'est pas reçu et jugé conforme. Cliquez « Demander les pièces ».";

beforeEach(() => {
  vi.clearAllMocks();
  h.appliquer.mockResolvedValue({ ok: true, message: "Contrat contresigné et envoyé." });
});

describe("DecisionDossier : registre indisponible", () => {
  it("bouton désactivé, texte explicatif, aucun aperçu demandé", async () => {
    render(<DecisionDossier apporteurId={ID} blocageContresignature={BLOCAGE} />);
    expect(screen.getByRole("button", { name: "Oui, contresigner" })).toBeDisabled();
    expect(screen.getByText(BLOCAGE)).toBeInTheDocument();
    expect(h.apercu).not.toHaveBeenCalled();
  });

  it("« À compléter » et « Non, définitif » restent actifs", () => {
    render(<DecisionDossier apporteurId={ID} blocageContresignature={BLOCAGE} />);
    expect(screen.getByRole("button", { name: "À compléter" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Non, définitif" })).toBeEnabled();
  });

  it("sans blocage : bouton actif", () => {
    render(<DecisionDossier apporteurId={ID} />);
    expect(screen.getByRole("button", { name: "Oui, contresigner" })).toBeEnabled();
  });

  it("Kbis conforme, registre muet : case exigée puis transmise", async () => {
    h.apercu.mockResolvedValue({
      ok: true,
      email: EMAIL,
      alerteKbis: "Le registre ne répond pas : vérifiez sur le Kbis.",
    });
    const u = userEvent.setup();
    render(<DecisionDossier apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: "Oui, contresigner" }));
    const envoyer = await screen.findByRole("button", {
      name: "Contresigner et envoyer le contrat",
    });
    expect(envoyer).toBeDisabled();
    await u.click(
      screen.getByRole("checkbox", {
        name: "J'ai vérifié sur le Kbis : SIREN identique au contrat, entreprise en activité (non radiée), Kbis de moins de 3 mois, code NAF",
      }),
    );
    expect(envoyer).toBeEnabled();
    await u.click(envoyer);
    expect(h.appliquer).toHaveBeenCalledWith(
      expect.objectContaining({ decision: "contresigner", kbisVerifie: true, nomVerifie: false }),
    );
  });
});
