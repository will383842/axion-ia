import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEUIL_VIGILANCE_CENTS } from "@/lib/vigilance";

// Cohérence d'unité : le cumul de vigilance est en TTC, la nouvelle commission s'y ajoute en TTC.

const etat = vi.hoisted(() => ({
  cumulHt: 0,
  regime: "assujetti" as "assujetti" | "franchise_293b" | null,
  jours: [] as unknown[],
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("../tva-pieces", () => ({
  piecesFigees: vi.fn(),
  piecesFigeesDisponible: async () => false,
  regimesDesPieces: async () => new Map(),
  regimeApplicableAu: async (_id: string, jour: unknown) => {
    etat.jours.push(jour);
    return { regimeTva: etat.regime };
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      aggregate: vi.fn(async () => ({ _sum: { montantCents: etat.cumulHt } })),
    },
    pieceApporteur: { findMany: vi.fn(async () => []) },
  },
}));

import { jourParis } from "../autofacture-donnees";
import { statutApresVigilance } from "../commissions";

const MAINT = new Date("2026-12-01T10:00:00Z");

describe("statutApresVigilance : unités", () => {
  beforeEach(() => {
    etat.cumulHt = 100_000;
    etat.regime = "assujetti";
    etat.jours = [];
  });

  it("cumul et nouvelle commission lisent le régime au même jour : celui de `maintenant`, pas l'horloge", async () => {
    // Date volontairement passée : l'horloge de la machine donnerait un autre jour.
    const passe = new Date("2020-03-10T10:00:00Z");
    await statutApresVigilance("A1", 1_000, passe);
    expect(etat.jours).toEqual([jourParis(passe), jourParis(passe)]);
  });

  it("assujetti : la nouvelle commission compte en TTC (le HT seul ne franchirait pas le seuil)", async () => {
    const cumulTtc = Math.round(etat.cumulHt * 1.2);
    const nouvelleHt = Math.ceil((SEUIL_VIGILANCE_CENTS - cumulTtc) / 1.2) + 10;
    expect(cumulTtc + nouvelleHt).toBeLessThan(SEUIL_VIGILANCE_CENTS);
    const r = await statutApresVigilance("A1", nouvelleHt, MAINT);
    expect(r.statut).toBe("en_attente_vigilance");
  });

  it("franchise : TTC = HT, le même montant ne franchit pas le seuil", async () => {
    etat.regime = "franchise_293b";
    const nouvelleHt = Math.ceil((SEUIL_VIGILANCE_CENTS - etat.cumulHt) / 1.2) + 10;
    const r = await statutApresVigilance("A1", nouvelleHt, MAINT);
    expect(r.statut).toBe("due");
  });
});
