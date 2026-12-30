/** IMP-24 : la carte « fin de vie » ne répète pas la phrase du bandeau (affichée une seule fois, en haut de la fiche). */
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-commissions", () => ({
  enregistrerRepriseAction: vi.fn(),
  resilierApporteurAction: vi.fn(),
}));
vi.mock("../RenvoiNotificationResiliation", () => ({ RenvoiNotificationResiliation: () => null }));

import { precisionDernierJour } from "@/features/apporteurs-reseau/preavis-textes";

import { FinDeVie } from "../FinDeVieEtVigilance";

describe("FinDeVie : préavis", () => {
  it("la carte ne répète pas la phrase du bandeau : seulement la résiliation notifiée", () => {
    render(
      <FinDeVie
        apporteurId="a"
        signe
        versees={[]}
        resiliationNotifiee={{
          notifieeLe: "1 décembre 2026",
          effetLe: "1 janvier 2027",
          dernierJourCourt: "31/12/2026",
          dernierJourLe: "31 décembre 2026",
          preavis: true,
          emailNotifEnvoye: true,
        }}
      />,
    );
    expect(document.body.textContent).toContain("Résiliation notifiée le 1 décembre 2026");
    expect(document.body.textContent).toContain(
      "Dernier jour du contrat : le 31 décembre 2026 ; contrat terminé le 1 janvier 2027 à 0 h.",
    );
    expect(document.body.textContent).not.toContain("Fin du contrat");
    expect(document.body.textContent).not.toContain("L'espace reste ouvert");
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

describe("precisionDernierJour", () => {
  it("effet le jour même : rien à ajouter", () => {
    expect(precisionDernierJour("1 décembre 2026", "1 décembre 2026")).toBe("");
    expect(precisionDernierJour(undefined, "1 décembre 2026")).toBe("");
  });
});
