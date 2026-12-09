import { describe, expect, it, vi } from "vitest";
import { cleInterrupteurQualiopi } from "../../socle/interrupteurs";
import { deductionJourneeIaActive, LOT_DEVIS_DEDUCTION_JOURNEE_IA } from "./interrupteur";

const client = (value: unknown) =>
  ({
    setting: { findUnique: vi.fn().mockResolvedValue(value === undefined ? null : { value }) },
  }) as never;

describe("interrupteur de la déduction de la Journée IA", () => {
  it("la clé est valide et porte le préfixe qualiopi.", () => {
    expect(cleInterrupteurQualiopi(LOT_DEVIS_DEDUCTION_JOURNEE_IA)).toBe(
      "qualiopi.devis_deduction_journee_ia.actif",
    );
  });
  it("clé absente : éteint", async () => {
    expect(await deductionJourneeIaActive(client(undefined))).toBe(false);
  });
  it("valeur mal formée : éteint", async () => {
    expect(await deductionJourneeIaActive(client("oui"))).toBe(false);
  });
  it("base injoignable : éteint", async () => {
    const c = { setting: { findUnique: vi.fn().mockRejectedValue(new Error("x")) } } as never;
    expect(await deductionJourneeIaActive(c)).toBe(false);
  });
  it("actif : allumé ; essai : seulement pour une fiche d'essai", async () => {
    expect(await deductionJourneeIaActive(client({ etat: "actif" }))).toBe(true);
    expect(await deductionJourneeIaActive(client({ etat: "essai" }))).toBe(false);
    expect(
      await deductionJourneeIaActive(client({ etat: "essai" }), { estTestInterne: true }),
    ).toBe(true);
  });
});
