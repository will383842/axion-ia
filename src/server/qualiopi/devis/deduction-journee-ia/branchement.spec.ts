/** Refus AVANT la signature du client : une déduction périmée ne se signe pas (CGV art. 47.7). */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ verifier: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../../socle/interrupteurs", () => ({
  estActifPour: vi.fn(),
  lireInterrupteurQualiopi: vi.fn(),
}));
vi.mock("./application", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./application")>()),
  verifierDeductionALaSignature: h.verifier,
}));

import { DeductionRefusee } from "./application";
import { refusDeductionAvantSignature } from "./branchement";

const LIGNES_AVEC = [
  { designation: "Mise en service", quantite: 1, prixUnitaireHtCents: 600_000 },
  {
    designation: "Déduction Journée IA",
    quantite: 1,
    prixUnitaireHtCents: -149_000,
    type: "deduction_journee_ia",
    journeeDevisId: "j1",
  },
];

beforeEach(() => {
  h.verifier.mockReset();
});

describe("refusDeductionAvantSignature", () => {
  it("devis sans ligne de déduction : aucun contrôle, aucun accès", async () => {
    expect(
      await refusDeductionAvantSignature([{ id: "d", clientId: "c", lignes: [LIGNES_AVEC[0]] }]),
    ).toBeNull();
    expect(h.verifier).not.toHaveBeenCalled();
  });
  it("devis à formules : jamais contrôlé ici (déduction conditionnelle, vue à la signature)", async () => {
    expect(
      await refusDeductionAvantSignature([
        { id: "d", clientId: "c", lignes: LIGNES_AVEC, offre: { v: 1 } },
      ]),
    ).toBeNull();
  });
  it("déduction valide : null", async () => {
    h.verifier.mockResolvedValue({ appliquee: true });
    expect(
      await refusDeductionAvantSignature([{ id: "d", clientId: "c", lignes: LIGNES_AVEC }]),
    ).toBeNull();
  });
  it.each(["delai_depasse", "journee_remboursee", "deja_deduite"] as const)(
    "%s : la signature est refusée avant d'être inscrite",
    async (code) => {
      h.verifier.mockImplementation(async () => {
        throw new DeductionRefusee(code, "refus");
      });
      expect(
        await refusDeductionAvantSignature([{ id: "d", clientId: "c", lignes: LIGNES_AVEC }]),
      ).toBe("refus");
    },
  );
  it("une autre erreur n'est jamais prise pour un refus", async () => {
    h.verifier.mockImplementation(async () => {
      throw new Error("base");
    });
    await expect(
      refusDeductionAvantSignature([{ id: "d", clientId: "c", lignes: LIGNES_AVEC }]),
    ).rejects.toThrow("base");
  });
});
