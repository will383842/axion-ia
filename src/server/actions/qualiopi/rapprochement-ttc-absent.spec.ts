/** Rapprochement bancaire : facture ou avoir sans TTC renseigné, TTC = HT + TVA. */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { factureFormation: { findMany: h.findMany } } }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "adm", role: "super_admin" }),
}));

import { analyserReleveAction } from "./rapprochement";

const CSV =
  'Date Complété UTC,Nom Contrepartie,Référence,Montant payé\n01/08/2026,ACME,N/A,"1 200,00"';

const facture = (over: Record<string, unknown> = {}) => ({
  id: "f1",
  numero: "AXI-FACT-2026-001",
  destinataireNom: "ACME",
  montantHtCents: 100_000,
  montantTvaCents: 20_000,
  montantTtcCents: null,
  client: { raisonSociale: "ACME" },
  payments: [],
  avoirs: [],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
});

async function analyser() {
  const r = await analyserReleveAction({ csvText: CSV });
  if ("error" in r) throw new Error(r.error);
  return r.data;
}

describe("analyserReleveAction — TTC non renseigné", () => {
  it("le reste dû est HT + TVA", async () => {
    h.findMany.mockResolvedValue([facture()]);
    const d = await analyser();
    expect(d.suggestions[0]?.facture.resteDuCents).toBe(120_000);
  });

  it("une facture éteinte par avoir est écartée, même avec un centime d'arrondi", async () => {
    h.findMany.mockResolvedValue([
      facture({
        montantHtCents: 10_003,
        montantTvaCents: 2_001,
        montantTtcCents: 12_004,
        avoirs: [
          { montantHtCents: -5_001, montantTvaCents: -1_000, montantTtcCents: -6_001 },
          { montantHtCents: -5_002, montantTvaCents: -1_000, montantTtcCents: -6_002 },
        ],
      }),
    ]);
    expect((await analyser()).nbFacturesOuvertes).toBe(0);
  });
});
