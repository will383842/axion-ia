/** « Origine à dire » : un compte en base suffit, l'écran entier n'est jamais lu pour un nombre. */
import { describe, expect, it, vi } from "vitest";

const lireVentes = vi.hoisted(() => vi.fn(async () => []));
vi.mock("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/ventes-origine/lecture", () => ({
  lireVentes,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      findMany: async () => [{ factureId: "f1" }],
      findFirst: async () => null,
    },
    factureFormation: { findMany: async () => [{ id: "f1", devisId: null }] },
    venteOrigine: { findMany: async () => [] },
    challengeHistorique: { findMany: async () => [] },
  },
}));

import { lireComplementATraiter } from "@/server/admin/apporteurs-complement-a-traiter";

describe("ventes dont l'origine reste à dire", () => {
  it("comptées sans `lireVentes`, avec le même droit qu'avant", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    const avec = await lireComplementATraiter("", new Date(), { origines: true });
    expect(avec.ajouts.find((a) => a.cle === "origines-a-dire")?.nombre).toBe(1);
    const sans = await lireComplementATraiter("", new Date());
    expect(sans.ajouts.some((a) => a.cle === "origines-a-dire")).toBe(false);
    expect(lireVentes).not.toHaveBeenCalled();
  });
});
