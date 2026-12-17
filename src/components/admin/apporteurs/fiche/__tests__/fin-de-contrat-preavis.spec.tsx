/** IMP-24 : la fiche dit « Fin du contrat : le JJ/MM/AAAA (préavis de 30 jours) » quand un préavis court. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-commissions", () => ({
  enregistrerRepriseAction: vi.fn(),
  resilierApporteurAction: vi.fn(),
}));
vi.mock("../RenvoiNotificationResiliation", () => ({ RenvoiNotificationResiliation: () => null }));

import { FinDeVie } from "../FinDeVieEtVigilance";

describe("FinDeVie : préavis", () => {
  it("affiche la fin du contrat et le préavis de 30 jours", () => {
    render(
      <FinDeVie
        apporteurId="a"
        signe
        versees={[]}
        resiliationNotifiee={{
          notifieeLe: "1 décembre 2026",
          effetLe: "1 janvier 2027",
          dernierJourCourt: "31/12/2026",
          preavis: true,
          emailNotifEnvoye: true,
        }}
      />,
    );
    expect(
      screen.getByText(
        "Fin du contrat : le 31/12/2026 (préavis de 30 jours). L'espace reste ouvert jusqu'à cette date.",
      ),
    ).toBeTruthy();
  });
  it("sans préavis (11.2, 12.5) : pas de mention de 30 jours", () => {
    render(
      <FinDeVie
        apporteurId="a"
        signe
        versees={[]}
        resiliationNotifiee={{
          notifieeLe: "1 décembre 2026",
          effetLe: "1 décembre 2026",
          dernierJourCourt: "01/12/2026",
          preavis: false,
          emailNotifEnvoye: true,
        }}
      />,
    );
    expect(document.body.textContent).not.toContain("préavis de 30 jours).");
    expect(document.body.textContent).not.toContain("L'espace reste ouvert");
  });
});
