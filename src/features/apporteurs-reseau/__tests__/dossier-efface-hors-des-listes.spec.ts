// Plan 39-2 (§3.3 c, point 4) : un dossier EFFACÉ (effaceLe) ne se compte et ne se liste nulle part
// dans la console des apporteurs, même une fois sa marque de classement remise. Les commissions
// et pièces comptables gardent leur historique : aucun filtre n'est posé sur l'argent dû ou versé.
import { beforeEach, describe, expect, it, vi } from "vitest";

const p = vi.hoisted(() => ({
  retraitFindMany: vi.fn(),
  groupBy: vi.fn(),
  count: vi.fn(),
  findMany: vi.fn(),
  commissionAggregate: vi.fn(),
}));

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseauRetrait: { findMany: p.retraitFindMany },
    apporteurReseau: { groupBy: p.groupBy, count: p.count, findMany: p.findMany },
    commissionApporteur: { aggregate: p.commissionAggregate },
  },
}));

import { compterApporteurs, listerApporteurs } from "../requetes-console";

beforeEach(() => {
  vi.clearAllMocks();
  p.retraitFindMany.mockResolvedValue([{ apporteurId: "R1" }, { apporteurId: "E1" }]);
  p.groupBy.mockResolvedValue([]);
  p.count.mockResolvedValue(1);
  p.findMany.mockResolvedValue([]);
  p.commissionAggregate.mockResolvedValue({ _sum: { montantCents: 0 } });
});

describe("dossier effacé : hors de la console", () => {
  it("compteurs par statut : effaceLe nul exigé", async () => {
    await compterApporteurs();
    expect(p.groupBy.mock.calls[0]![0].where).toMatchObject({
      effaceLe: null,
      id: { notIn: ["R1", "E1"] },
    });
  });

  it("compteur « Retirés » : les dossiers effacés n'y comptent pas", async () => {
    const r = await compterApporteurs();
    expect(p.count.mock.calls[0]![0].where).toEqual({ id: { in: ["R1", "E1"] }, effaceLe: null });
    expect(r.retires).toBe(1);
  });

  it("compteur « Retirés » : 0 sans requête quand personne n'est classé", async () => {
    p.retraitFindMany.mockResolvedValue([]);
    expect((await compterApporteurs()).retires).toBe(0);
    expect(p.count).not.toHaveBeenCalled();
  });

  it("liste par défaut : effaceLe nul exigé", async () => {
    await listerApporteurs({});
    expect(p.findMany.mock.calls[0]![0].where).toMatchObject({ effaceLe: null });
  });

  it("onglet « Retirés » : les dossiers effacés en sont exclus", async () => {
    await listerApporteurs({ retires: true });
    expect(p.findMany.mock.calls[0]![0].where).toEqual({
      id: { in: ["R1", "E1"] },
      effaceLe: null,
    });
  });

  it("l'argent dû ou versé n'est PAS filtré (historique comptable gardé)", async () => {
    await compterApporteurs();
    expect(p.commissionAggregate.mock.calls[0]![0].where).toEqual({
      statut: { in: ["due", "en_attente_vigilance"] },
    });
  });
});
