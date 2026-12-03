/** Plan T2, PR3 — compléter les présentations anciennes : limite de 30, retente des « indisponible » > 24 h. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  regFindMany: vi.fn(),
  regFindUnique: vi.fn(),
  presFindMany: vi.fn(),
  upsert: vi.fn(),
  signaler: vi.fn(),
  etabs: vi.fn(),
  parSiret: vi.fn(),
  parSiren: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: h.queryRaw,
    presentationRegistre: {
      findMany: h.regFindMany,
      findUnique: h.regFindUnique,
      upsert: h.upsert,
    },
    presentationEntreprise: { findMany: h.presFindMany },
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => h.signaler(...a) }));
vi.mock("../etablissement-presentation", () => ({ lireEtablissements: h.etabs }));
vi.mock("@/server/registre-entreprises/annuaire", () => ({
  lireEtablissementParSiret: h.parSiret,
  lireEntrepriseParSiren: h.parSiren,
}));

import { completerRegistresManquants } from "../registre-presentation";

const MAINT = new Date("2026-12-02T09:00:00Z");
const SIRET = "73282932000074";
const ok = (active: boolean) => ({
  ok: true,
  entreprise: { siret: SIRET, ville: "LYON", codePostal: "69006", active },
});
const sans = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `id-${i}`,
    siren: "732829320",
    cree_at: new Date(2026, 0, 1 + i),
  }));

beforeEach(() => {
  vi.resetAllMocks();
  h.queryRaw.mockResolvedValue([]);
  h.regFindMany.mockResolvedValue([]);
  // Un constat « indisponible » relit la ligne existante avant d'écrire (enregistrerConstat).
  h.regFindUnique.mockResolvedValue(null);
  h.presFindMany.mockResolvedValue([]);
  h.etabs.mockImplementation(
    async (ids: string[]) => new Map(ids.map((i) => [i, { siret: SIRET }])),
  );
  h.parSiret.mockResolvedValue(ok(true));
  h.parSiren.mockResolvedValue(ok(true));
});

describe("completerRegistresManquants", () => {
  it("traite 30 au plus, la plus ancienne d'abord", async () => {
    h.queryRaw.mockResolvedValue(sans(30));
    h.regFindMany.mockResolvedValue([
      { presentationId: "vieux", controleAt: new Date("2020-01-01T00:00:00Z") },
    ]);
    h.presFindMany.mockResolvedValue([{ id: "vieux", siren: "732829320" }]);
    const n = await completerRegistresManquants(MAINT);
    expect(n).toBe(30);
    expect(h.upsert).toHaveBeenCalledTimes(30);
    expect(h.upsert.mock.calls[0]![0].where.presentationId).toBe("vieux");
    expect(h.upsert.mock.calls.some((c) => c[0].where.presentationId === "id-29")).toBe(false);
  });

  it("retente une ligne indisponible de plus de 24 h (filtre sur controleAt), pas une active", async () => {
    h.regFindMany.mockResolvedValue([
      { presentationId: "p1", controleAt: new Date("2026-12-01T08:00:00Z") },
    ]);
    h.presFindMany.mockResolvedValue([{ id: "p1", siren: "732829320" }]);
    expect(await completerRegistresManquants(MAINT)).toBe(1);
    const where = h.regFindMany.mock.calls[0]![0].where;
    expect(where.etat).toBe("indisponible");
    expect(where.controleAt.lt).toEqual(new Date("2026-12-01T09:00:00Z"));
    expect(h.upsert.mock.calls[0]![0].where.presentationId).toBe("p1");
  });

  it("sans rien à faire : 0 et aucune écriture", async () => {
    expect(await completerRegistresManquants(MAINT)).toBe(0);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("sans SIRET connu : lit par SIREN, introuvable sans SIRET noté", async () => {
    h.queryRaw.mockResolvedValue(sans(1));
    h.etabs.mockResolvedValue(new Map([["id-0", { siret: null }]]));
    h.parSiren.mockResolvedValue({ ok: false, raison: "introuvable" });
    expect(await completerRegistresManquants(MAINT)).toBe(1);
    expect(h.parSiret).not.toHaveBeenCalled();
    expect(h.upsert.mock.calls[0]![0].create).toMatchObject({ etat: "introuvable", siret: null });
  });

  it("table absente (P2021) : 0", async () => {
    h.queryRaw.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect(await completerRegistresManquants(MAINT)).toBe(0);
    expect(h.signaler).not.toHaveBeenCalled();
  });

  it("une erreur sur une ligne n'arrête pas les suivantes, ne cite que l'identifiant et n'est pas comptée", async () => {
    h.queryRaw.mockResolvedValue(sans(3));
    h.upsert
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(Object.assign(new Error("ville=LYON"), { code: "P2002" }))
      .mockResolvedValueOnce(undefined);
    expect(await completerRegistresManquants(MAINT)).toBe(2);
    expect(h.upsert).toHaveBeenCalledTimes(3);
    expect(h.signaler).toHaveBeenCalledWith(
      expect.stringContaining("presentation=id-1"),
      expect.anything(),
    );
    const msgs = JSON.stringify(h.signaler.mock.calls.map((c) => [c[0], String(c[1])]));
    expect(msgs).not.toMatch(/LYON|73282932000074/);
  });

  it("échec de lecture du registre : constat « indisponible » daté, la tête de file n'est pas bloquée", async () => {
    h.queryRaw.mockResolvedValue(sans(1));
    h.etabs.mockResolvedValue(new Map([["id-0", { siret: null }]]));
    h.parSiren.mockRejectedValue(new Error("réseau"));
    expect(await completerRegistresManquants(MAINT)).toBe(1);
    expect(h.upsert.mock.calls[0]![0].create).toMatchObject({
      presentationId: "id-0",
      etat: "indisponible",
      controleAt: MAINT,
    });
  });

  it("idempotence : une présentation déjà active n'est pas relue (aucune lecture ni écriture)", async () => {
    // La requête ne rend ni ligne sans constat ni « indisponible » ancien : rien à relire.
    expect(await completerRegistresManquants(MAINT)).toBe(0);
    expect(await completerRegistresManquants(MAINT)).toBe(0);
    expect(h.etabs).not.toHaveBeenCalled();
    expect(h.parSiret).not.toHaveBeenCalled();
    expect(h.upsert).not.toHaveBeenCalled();
    expect(h.regFindMany.mock.calls[0]![0].where.etat).toBe("indisponible");
  });

  it("échec de lireEtablissements : 0 et alerte completion-siret", async () => {
    h.queryRaw.mockResolvedValue(sans(2));
    h.etabs.mockRejectedValue(Object.assign(new Error("base"), { code: "P1001" }));
    expect(await completerRegistresManquants(MAINT)).toBe(0);
    expect(h.signaler).toHaveBeenCalledWith(
      "registre-presentation:completion-siret",
      expect.anything(),
    );
    expect(h.upsert).not.toHaveBeenCalled();
  });
});
