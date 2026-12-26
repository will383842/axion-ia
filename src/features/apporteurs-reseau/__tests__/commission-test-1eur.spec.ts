import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string } },
  apporteur: null as null | Record<string, unknown>,
  existante: null as null | { id: string },
  createErr: null as null | unknown,
  create: vi.fn(),
  activityCreate: vi.fn(),
  demanderVigilance: vi.fn(),
  statutVigilance: { statut: "due" as "due" | "en_attente_vigilance", demander: false },
  findMany: vi.fn(async (..._a: unknown[]) => [] as unknown[]),
  del: vi.fn(),
  delMany: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async () => h.apporteur,
      findMany: (a: unknown) => h.findMany(a),
    },
    commissionApporteur: {
      findFirst: async () => h.existante,
      create: async (a: unknown) => {
        h.create(a);
        if (h.createErr) throw h.createErr;
        return { id: "c1" };
      },
      delete: h.del,
      deleteMany: h.delMany,
    },
    activityLog: { create: h.activityCreate },
  },
}));
vi.mock("../commissions", () => ({
  statutApresVigilance: async () => h.statutVigilance,
  demanderVigilance: h.demanderVigilance,
}));

import { creerCommissionTestAction } from "../actions-commission-test";
import { factureIdDeTest, lireApporteursSignes } from "../commission-test";

const APP = "11111111-1111-4111-8111-111111111111";
const fd = (o: Record<string, string> = { apporteurId: APP, confirmer: "oui" }) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const INIT = { etat: "initial" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  process.env.APPORTEUR_COMMISSION_TEST_ENABLED = "true";
  h.session = { user: { id: "ad1", role: "super_admin" } };
  h.apporteur = {
    id: APP,
    statut: "signe",
    signeParSocieteAt: new Date("2026-11-01"),
    signeParApporteurAt: new Date("2026-10-30"),
    resilieAt: null,
    signatureApporteur: { version: "2.6" },
  };
  h.existante = null;
  h.createErr = null;
  h.statutVigilance = { statut: "due", demander: false };
});

describe("commission de test 1 €", () => {
  it("dates posées mais aucune signature : refus, aucune ligne", async () => {
    h.apporteur = { ...h.apporteur, signatureApporteur: null };
    const r = await creerCommissionTestAction(INIT, fd());
    expect(r.etat).toBe("erreur");
    expect(h.create).not.toHaveBeenCalled();
  });

  it.each([["admin"], ["editor"], ["reader"], [""]])("accès refusé au rôle %s", async (role) => {
    h.session = { user: { id: "u", role } };
    const r = await creerCommissionTestAction(INIT, fd());
    expect(r.etat).toBe("erreur");
    expect(h.create).not.toHaveBeenCalled();
  });

  it("sans session : refusé", async () => {
    h.session = null;
    expect((await creerCommissionTestAction(INIT, fd())).etat).toBe("erreur");
    expect(h.create).not.toHaveBeenCalled();
  });

  it("interrupteur éteint (absent, ou autre que « true ») : refusé", async () => {
    delete process.env.APPORTEUR_COMMISSION_TEST_ENABLED;
    expect((await creerCommissionTestAction(INIT, fd())).etat).toBe("erreur");
    process.env.APPORTEUR_COMMISSION_TEST_ENABLED = "1";
    expect((await creerCommissionTestAction(INIT, fd())).etat).toBe("erreur");
    expect(h.create).not.toHaveBeenCalled();
  });

  it("sans confirmation ou identifiant invalide : refusé", async () => {
    expect((await creerCommissionTestAction(INIT, fd({ apporteurId: APP }))).etat).toBe("erreur");
    expect(
      (await creerCommissionTestAction(INIT, fd({ apporteurId: "x", confirmer: "oui" }))).etat,
    ).toBe("erreur");
    expect(h.create).not.toHaveBeenCalled();
  });

  it("création nominale : 100 centimes, étiquette TEST 1 €, par commissionApporteur.create, tracée", async () => {
    const r = await creerCommissionTestAction(INIT, fd());
    expect(r.etat).toBe("ok");
    expect(h.create).toHaveBeenCalledTimes(1);
    const data = (h.create.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
    expect(data).toMatchObject({
      apporteurId: APP,
      montantCents: 100,
      factureHtCents: 0,
      palier: "TEST 1 €",
      statut: "due",
      parrainage: false,
      factureId: factureIdDeTest(APP),
    });
    expect(h.activityCreate).toHaveBeenCalledTimes(1);
    expect(h.activityCreate.mock.calls[0]![0].data).toMatchObject({
      adminUserId: "ad1",
      action: "commission.test_1eur_creee",
      targetId: "c1",
    });
  });

  it("la liste déroulante ne propose que les contrats signés des DEUX côtés", async () => {
    await lireApporteursSignes();
    const where = (h.findMany.mock.calls[0]![0] as { where: Record<string, unknown> }).where;
    expect(where).toMatchObject({
      statut: "signe",
      resilieAt: null,
      signeParApporteurAt: { not: null },
      signeParSocieteAt: { not: null },
    });
  });

  it("apporteur qui n'a pas signé lui-même (signeParApporteurAt absent) : refusé", async () => {
    h.apporteur = { ...h.apporteur, signeParApporteurAt: null };
    const r = await creerCommissionTestAction(INIT, fd());
    expect(r.etat).toBe("erreur");
    expect(h.create).not.toHaveBeenCalled();
  });

  it("demande de vigilance en échec : la commission reste créée, l'échec est signalé à Sentry", async () => {
    h.statutVigilance = { statut: "en_attente_vigilance", demander: true };
    h.demanderVigilance.mockRejectedValueOnce(new Error("panne Marie Dupont"));
    const r = await creerCommissionTestAction(INIT, fd());
    expect(r.etat).toBe("ok");
    expect(h.create).toHaveBeenCalledTimes(1);
    const Sentry = await import("@sentry/nextjs");
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
    const e = vi.mocked(Sentry.captureException).mock.calls[0]![0] as Error;
    expect(`${e.message} ${e.stack}`).not.toMatch(/Dupont/);
  });

  it("vigilance : statut rendu par statutApresVigilance, demande de pièces après l'écriture", async () => {
    h.statutVigilance = { statut: "en_attente_vigilance", demander: true };
    expect((await creerCommissionTestAction(INIT, fd())).etat).toBe("ok");
    expect(h.create.mock.calls[0]![0].data.statut).toBe("en_attente_vigilance");
    expect(h.demanderVigilance).toHaveBeenCalledWith(APP, "premiere");
  });

  it("idempotente : une commission de test existe déjà → message clair, rien écrit", async () => {
    h.existante = { id: "c0" };
    const r = await creerCommissionTestAction(INIT, fd());
    expect(r).toMatchObject({ etat: "erreur" });
    expect((r as { message: string }).message).toMatch(/existe déjà/);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("course : la contrainte unique (P2002) rend le même message clair", async () => {
    h.createErr = Object.assign(new Error("dup"), { code: "P2002" });
    const r = await creerCommissionTestAction(INIT, fd());
    expect((r as { message: string }).message).toMatch(/existe déjà/);
    expect(h.activityCreate).not.toHaveBeenCalled();
  });

  it("apporteur non signé, résilié ou inconnu : refusé", async () => {
    h.apporteur = { ...h.apporteur!, statut: "a_verifier" };
    expect((await creerCommissionTestAction(INIT, fd())).etat).toBe("erreur");
    h.apporteur = { ...h.apporteur, statut: "signe", resilieAt: new Date() };
    expect((await creerCommissionTestAction(INIT, fd())).etat).toBe("erreur");
    h.apporteur = null;
    expect((await creerCommissionTestAction(INIT, fd())).etat).toBe("erreur");
    expect(h.create).not.toHaveBeenCalled();
  });

  it("factureId déterministe, forme UUID, propre à l'apporteur", () => {
    expect(factureIdDeTest(APP)).toBe(factureIdDeTest(APP));
    expect(factureIdDeTest(APP)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(factureIdDeTest(APP)).not.toBe(factureIdDeTest("22222222-2222-4222-8222-222222222222"));
  });

  it("aucun delete ni deleteMany, ni à l'exécution ni dans les sources", async () => {
    await creerCommissionTestAction(INIT, fd());
    expect(h.del).not.toHaveBeenCalled();
    expect(h.delMany).not.toHaveBeenCalled();
    for (const f of ["commission-test.ts", "actions-commission-test.ts"]) {
      const src = readFileSync(join(import.meta.dirname, "..", f), "utf8");
      expect(src).not.toMatch(/\.delete(Many)?\(/);
      expect(src).not.toMatch(/\$(queryRaw|executeRaw)/);
    }
  });
});
