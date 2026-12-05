import { describe, it, expect } from "vitest";
import {
  ligneEstUnFraisDeDeplacement,
  refusFraisJourneeIa,
  MSG_JOURNEE_IA_SANS_DEPLACEMENT,
} from "./journee-ia-sans-deplacement";

describe("Journée IA : aucune ligne de frais de déplacement sur un devis neuf", () => {
  it.each([
    "Frais de déplacement",
    "frais de deplacement Lyon-Paris",
    "Déplacement",
    "Frais kilométriques",
    "Frais d'hébergement",
    "Frais de repas",
    "Indemnités de transport",
  ])("refuse « %s »", (d) => {
    expect(ligneEstUnFraisDeDeplacement(d)).toBe(true);
  });

  it.each(["Journée IA", "Audit sur place et formation", "Rapport écrit de synthèse"])(
    "accepte « %s »",
    (d) => {
      expect(ligneEstUnFraisDeDeplacement(d)).toBe(false);
    },
  );

  it("renvoie le message dès qu'une ligne est un frais, null sinon", () => {
    expect(refusFraisJourneeIa([{ designation: "Journée IA" }])).toBeNull();
    expect(
      refusFraisJourneeIa([{ designation: "Journée IA" }, { designation: "Frais de déplacement" }]),
    ).toBe(MSG_JOURNEE_IA_SANS_DEPLACEMENT);
  });
});
