/** Tunnel apporteurs : « actif » = au moins 1 € de vente, pas une entreprise présentée. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ ventes: vi.fn() }));
const signe = new Date("2026-10-01T00:00:00Z");
vi.mock("@/features/apporteurs-reseau/console/pilotage/ventes", () => ({
  lireVentes: (...a: unknown[]) => h.ventes(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    funnelEvent: { findMany: async () => [] },
    submission: {
      findMany: async () => [
        {
          id: "f1",
          contactEmailHash: "h1",
          submittedAt: signe,
          details: { candidature: { sourceConnaissance: "facebook" } },
        },
      ],
    },
    $queryRaw: async () => [],
    calendlyEvent: { findMany: async () => [] },
    apporteurReseau: {
      findMany: async () => [
        {
          id: "a1",
          emailHash: "h1",
          submissionId: "f1",
          signeParSocieteAt: signe,
          presentations: [{ recueAt: new Date("2026-10-10T00:00:00Z") }],
        },
      ],
    },
    acquisitionSpend: { findMany: async () => [] },
  },
}));

import { chargerTableauApporteurs } from "../apporteurs";

const actifs = async () => (await chargerTableauApporteurs("tout")).actifs;
const vente = (htCents: number) => ({ apporteurId: "a1", payeeAt: signe, htCents });

describe("apporteur actif du tunnel", () => {
  beforeEach(() => {
    h.ventes.mockReset();
  });

  it("une entreprise présentée sans vente : pas actif", async () => {
    h.ventes.mockResolvedValue([]);
    expect(await actifs()).toEqual({ etat: "aucun", actifs: 0 });
  });
  it("les ventes s'additionnent : 0,60 € + 0,40 € = actif", async () => {
    h.ventes.mockResolvedValue([vente(60), vente(40)]);
    expect(await actifs()).toEqual({ etat: "trop-peu", actifs: 1 });
    expect(h.ventes).toHaveBeenCalledWith(["a1"]);
  });
  it("ventes illisibles : non mesuré, jamais zéro", async () => {
    h.ventes.mockRejectedValue(new Error("base muette"));
    expect(await actifs()).toEqual({ etat: "non-mesure" });
  });
});
