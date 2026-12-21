// `perimetreOccupe` lit les réservations provisoires dans le MÊME instantané que les présentations (client reçu),
// jamais par le client global.
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  globale: vi.fn(async () => []),
  transaction: vi.fn(async () => []),
}));

vi.mock("server-only", () => ({}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
  };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationReservation: { findMany: h.globale },
    presentationEntreprise: { findMany: vi.fn(async () => []) },
  },
}));

import { perimetreOccupe } from "../occupation";

describe("perimetreOccupe : lecture des réservations par le client reçu", () => {
  it("passe le client de la transaction à lireReservations", async () => {
    const tx = {
      presentationReservation: { findMany: h.transaction },
      presentationEntreprise: {
        findMany: vi.fn(async () => [
          {
            id: "p1",
            apporteurId: "autre",
            statut: "reservee",
            contactEnvoyeAt: null,
            recueAt: new Date("2026-12-01T10:00:00Z"),
            protegeeJusquAt: null,
          },
        ]),
      },
    };
    await perimetreOccupe(
      tx as never,
      { siren: "123456782", siret: null, entreprise: true },
      new Date("2026-12-02T10:00:00Z"),
      { saufApporteurId: "moi" },
    );
    expect(h.transaction).toHaveBeenCalled();
    expect(h.globale).not.toHaveBeenCalled();
  });
});
