/** Parts d'un dossier montrées en console : qui paie, combien, et ce qu'une facture engage. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { partDossier } from "./parts-dossier";

const part = (p: Partial<Parameters<typeof partDossier>[0]> = {}) =>
  partDossier({
    id: "p-1",
    payeurType: "opco_subroge",
    payeurNom: "Atlas",
    montantAttenduCents: 100_000,
    factureFormationId: null,
    factureFormation: null,
    ...p,
  });
const facturee = (...avoirsHt: number[]) =>
  part({
    factureFormationId: "f-1",
    factureFormation: {
      statut: "emise",
      montantHtCents: 100_000,
      montantTvaCents: 0,
      montantTtcCents: null,
      payments: [],
      avoirs: avoirsHt.map((montantHtCents) => ({
        statut: "emise" as const,
        montantHtCents,
        montantTvaCents: 0,
        montantTtcCents: null,
        gesteCommercial: false,
        createdAt: new Date(2027, 2, 10),
      })),
    },
  });

describe("partDossier", () => {
  it("sans facture : non engagée", () => {
    expect(part()).toEqual({
      id: "p-1",
      payeur: "OPCO (Atlas)",
      montantCents: 100_000,
      factureCents: null,
    });
  });

  it("facture vivante, avoir partiel, avoir total", () => {
    expect(facturee().factureCents).toBe(100_000);
    expect(facturee(-40_000).factureCents).toBe(60_000);
    expect(facturee(-40_000, -60_000).factureCents).toBeNull();
  });

  it("libellé en français, sans répéter le type", () => {
    expect(part({ payeurType: "entreprise", payeurNom: "Acme" }).payeur).toBe("Entreprise (Acme)");
    expect(part({ payeurNom: "OPCO (à préciser)" }).payeur).toBe("OPCO (à préciser)");
    expect(part({ payeurType: "france_travail", payeurNom: "France Travail" }).payeur).toBe(
      "France Travail",
    );
  });
});
