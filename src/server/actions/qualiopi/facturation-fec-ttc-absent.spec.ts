/** Export FEC : sans TTC renseigné, le débit 411 vaut HT + TVA et l'écriture reste équilibrée. */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ factures: vi.fn(), paiements: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    factureFormation: { findMany: h.factures },
    payment: { findMany: h.paiements },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "adm", role: "super_admin" }),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "adm", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));

import { exporterFecAction } from "./facturation-hub";

const piece = (numero: string, sens: 1 | -1) => ({
  numero,
  emiseAt: new Date("2026-03-01T12:00:00Z"),
  destinataireNom: "ACME",
  montantHtCents: sens * 100_000,
  montantTvaCents: sens * 20_000,
  montantTtcCents: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.paiements.mockResolvedValue([]);
});

async function sommes(numero: string, sens: 1 | -1) {
  h.factures.mockResolvedValue([piece(numero, sens)]);
  const r = await exporterFecAction({ annee: 2026 });
  if ("error" in r) throw new Error(r.error);
  const lignes = r.data.contenu
    .split("\r\n")
    .slice(1)
    .map((l) => l.split("\t"));
  const somme = (colonne: number) =>
    lignes.reduce((acc, l) => acc + Math.round(Number(l[colonne]!.replace(",", ".")) * 100), 0);
  return { debit: somme(11), credit: somme(12) };
}

describe("exporterFecAction — TTC non renseigné", () => {
  it("facture : débits = crédits = HT + TVA", async () => {
    expect(await sommes("AXI-FACT-2026-001", 1)).toEqual({ debit: 120_000, credit: 120_000 });
  });

  it("avoir : débits = crédits = HT + TVA", async () => {
    expect(await sommes("AXI-AVOIR-2026-001", -1)).toEqual({ debit: 120_000, credit: 120_000 });
  });
});
