// F3, test 6 : la levée manuelle d'une suspension refuse le gel d'une prime à reprendre. Valeurs fictives.
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ligne: null as null | Record<string, unknown>,
  maj: vi.fn(async () => ({ count: 1 })),
  primes: [] as Record<string, unknown>[],
  versements: vi.fn(async (): Promise<Record<string, unknown>[]> => []),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      findUnique: async () => h.ligne,
      updateMany: h.maj,
      findMany: async () => [],
    },
    challengePrime: { findMany: async () => h.primes },
    challengePrimeVersement: { findMany: h.versements },
    activityLog: { create: async () => ({}) },
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { PREFIXE_MOTIF_PRIME_A_REPRENDRE } from "../challenge-regles";
import { leverSuspension } from "../litige";

const base = {
  litigeDepuis: new Date("2027-01-02T00:00:00Z"),
  factureId: null,
  parrainage: false,
  apporteurId: "a1000000-0000-4000-8000-000000000001",
  activite: "prime_challenge",
};

describe("leverSuspension et le gel d'une prime à reprendre", () => {
  it("refuse, sans rien écrire, avec le message de la console", async () => {
    h.ligne = { ...base, litigeMotif: `${PREFIXE_MOTIF_PRIME_A_REPRENDRE} attente` };
    const r = await leverSuspension("c1");
    expect(r).toEqual({
      ok: false,
      message:
        "Cette commission attend la décision sur la reprise de la prime : décidez sur la page des primes du challenge.",
    });
    expect(h.maj).not.toHaveBeenCalled();
  });

  // Niveaux ÉTEINTS après usage : la prime née avec un niveau garde ses compléments.
  it("niveaux éteints : le complément d'une prime à reprendre ne se lève pas", async () => {
    h.ligne = {
      ...base,
      palier: "challenge:c1000000-0000-4000-8000-000000000001",
      litigeMotif: "client conteste",
    };
    h.primes = [{ id: "p1", commissionId: "premiere", palierRang: 1 }];
    h.versements.mockResolvedValue([{ commissionId: "c1" }]);
    h.maj.mockClear();
    expect((await leverSuspension("c1")).ok).toBe(false);
    expect(h.maj).not.toHaveBeenCalled();
    h.primes = [];
  });

  it("lève toujours une contestation saisie à la main", async () => {
    h.ligne = { ...base, litigeMotif: "client conteste" };
    const r = await leverSuspension("c1");
    expect(r.ok).toBe(true);
  });
});
