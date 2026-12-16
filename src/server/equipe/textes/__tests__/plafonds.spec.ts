// @vitest-environment node
// RED-2 : plafonds de dépense de l'amélioration des textes.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  reglage: null as null | { value: unknown },
  lignes: [] as Array<{ memberId: string; coutUsd: number; creeLe: Date }>,
  upsert: vi.fn(),
  ledger: vi.fn(),
  maj: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const db = {
    siteSetting: {
      findUnique: async () => h.reglage,
      upsert: (a: unknown) => {
        h.upsert(a);
        return Promise.resolve({});
      },
    },
    teamPageAmelioration: {
      aggregate: async ({
        where,
      }: {
        where: { memberId?: string; creeLe: { gte: Date; lt?: Date } };
      }) => {
        const l = h.lignes.filter(
          (x) =>
            (where.memberId === undefined || x.memberId === where.memberId) &&
            x.creeLe >= where.creeLe.gte,
        );
        return { _sum: { coutUsd: l.reduce((s, x) => s + x.coutUsd, 0) } };
      },
      update: (a: unknown) => {
        h.maj(a);
        return Promise.resolve({});
      },
    },
    costLedger: {
      create: (a: unknown) => {
        h.ledger(a);
        return Promise.resolve({});
      },
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return { prisma: db };
});

import {
  ATTENTE_ENTRE_DEMANDES_MIN,
  BORNE_MOIS_USD,
  BORNE_PAGE_MOIS_USD,
  CLE_PLAFONDS,
  PLAFOND_MOIS_DEFAUT_USD,
  PLAFOND_PAGE_MOIS_DEFAUT_USD,
  REDEMANDES_MA_PAGE_PAR_MOIS,
  coutDuMois,
  debutDuMoisParis,
  ecrirePlafonds,
  enregistrerCout,
  lirePlafonds,
  verifierPlafonds,
} from "../plafonds";

const MAINTENANT = new Date("2026-12-15T10:00:00.000Z");

beforeEach(() => {
  h.reglage = null;
  h.lignes = [];
  h.upsert.mockClear();
  h.ledger.mockClear();
  h.maj.mockClear();
});

describe("constantes", () => {
  it("valeurs du plan", () => {
    expect(CLE_PLAFONDS).toBe("equipe.redaction_auto.plafonds");
    expect(PLAFOND_PAGE_MOIS_DEFAUT_USD).toBe(5);
    expect(PLAFOND_MOIS_DEFAUT_USD).toBe(450);
    expect(BORNE_PAGE_MOIS_USD).toBe(10);
    expect(BORNE_MOIS_USD).toBe(1000);
    expect(REDEMANDES_MA_PAGE_PAR_MOIS).toBe(3);
    expect(ATTENTE_ENTRE_DEMANDES_MIN).toBe(10);
  });
});

describe("lirePlafonds", () => {
  it("défaut sans réglage", async () => {
    expect(await lirePlafonds()).toEqual({ pageMoisUsd: 5, moisUsd: 450 });
  });
  it("borne dure appliquée à une valeur trop haute", async () => {
    h.reglage = { value: { pageMoisUsd: 50, moisUsd: 5000 } };
    expect(await lirePlafonds()).toEqual({ pageMoisUsd: 10, moisUsd: 1000 });
  });
  it("valeur illisible ⇒ défaut", async () => {
    h.reglage = { value: { pageMoisUsd: "2", moisUsd: -4 } };
    expect(await lirePlafonds()).toEqual({ pageMoisUsd: 5, moisUsd: 450 });
  });
  it("valeur correcte gardée", async () => {
    h.reglage = { value: { pageMoisUsd: 2, moisUsd: 20 } };
    expect(await lirePlafonds()).toEqual({ pageMoisUsd: 2, moisUsd: 20 });
  });
});

describe("mois de Paris", () => {
  it("le 1er décembre à 0 h 30 (Paris) appartient à décembre", () => {
    expect(debutDuMoisParis(new Date("2026-11-30T23:30:00Z")).toISOString()).toBe(
      "2026-11-30T23:00:00.000Z",
    );
  });
  it("le 30 novembre à 23 h 30 (Paris) appartient à novembre", () => {
    expect(debutDuMoisParis(new Date("2026-11-30T22:30:00Z")).toISOString()).toBe(
      "2026-10-31T23:00:00.000Z",
    );
  });
});

describe("coutDuMois", () => {
  it("somme du mois seulement, ligne du mois précédent exclue", async () => {
    h.lignes = [
      { memberId: "a", coutUsd: 0.4, creeLe: new Date("2026-12-02T08:00:00Z") },
      { memberId: "b", coutUsd: 0.3, creeLe: new Date("2026-12-03T08:00:00Z") },
      { memberId: "a", coutUsd: 9, creeLe: new Date("2026-11-30T22:30:00Z") },
    ];
    expect(await coutDuMois("a", MAINTENANT)).toBeCloseTo(0.4);
    expect(await coutDuMois(null, MAINTENANT)).toBeCloseTo(0.7);
  });
  it("fuseau : une ligne du 30/11 à 23 h 30 Paris est comptée en décembre le 1er à 0 h 30", async () => {
    h.lignes = [{ memberId: "a", coutUsd: 0.5, creeLe: new Date("2026-11-30T23:30:00Z") }];
    expect(await coutDuMois("a", new Date("2026-11-30T23:45:00Z"))).toBeCloseTo(0.5);
  });
});

describe("verifierPlafonds", () => {
  it("ok sous les plafonds", async () => {
    expect(await verifierPlafonds("a", 0.1, MAINTENANT)).toEqual({ ok: true });
  });
  it("refus plafond_page", async () => {
    h.lignes = [{ memberId: "a", coutUsd: 4.95, creeLe: new Date("2026-12-02T08:00:00Z") }];
    expect(await verifierPlafonds("a", 0.1, MAINTENANT)).toEqual({
      ok: false,
      motif: "plafond_page",
    });
  });
  it("refus plafond_mois", async () => {
    h.lignes = Array.from({ length: 5 }, (_, i) => ({
      memberId: `m${i}`,
      coutUsd: 90,
      creeLe: new Date("2026-12-02T08:00:00Z"),
    }));
    expect(await verifierPlafonds("neuf", 0.5, MAINTENANT)).toEqual({
      ok: false,
      motif: "plafond_mois",
    });
  });
});

describe("ecrirePlafonds", () => {
  it("accepte un plafond mensuel de 450 $ et la borne de 1000 $", async () => {
    await ecrirePlafonds(5, 450, "adm");
    await ecrirePlafonds(10, 1000, "adm");
    expect(h.upsert).toHaveBeenCalledTimes(2);
  });
  it("refuse 0, une valeur négative, un dépassement de borne, NaN", async () => {
    await expect(ecrirePlafonds(0, 10, "x")).rejects.toThrow();
    await expect(ecrirePlafonds(1, -2, "x")).rejects.toThrow();
    await expect(ecrirePlafonds(10.01, 10, "x")).rejects.toThrow();
    await expect(ecrirePlafonds(1, 1001, "x")).rejects.toThrow();
    await expect(ecrirePlafonds(Number.NaN, 10, "x")).rejects.toThrow();
    expect(h.upsert).not.toHaveBeenCalled();
  });
  it("écrit arrondi à deux décimales", async () => {
    await ecrirePlafonds(1.234, 12.5, "adm");
    const a = h.upsert.mock.calls[0]![0] as {
      where: { key: string };
      create: { value: unknown; category: string };
      update: { updatedByAdminId: string };
    };
    expect(a.where.key).toBe(CLE_PLAFONDS);
    expect(a.create.value).toEqual({ pageMoisUsd: 1.23, moisUsd: 12.5 });
    expect(a.create.category).toBe("general");
    expect(a.update.updatedByAdminId).toBe("adm");
  });
});

describe("enregistrerCout", () => {
  it("incrémente la tâche et écrit une ligne cost_ledger, sans jobId", async () => {
    await enregistrerCout({
      memberId: "m",
      ameliorationId: "t",
      model: "claude-sonnet-5-5",
      jetonsEntree: 100,
      jetonsSortie: 50,
      coutUsd: 0.0007,
    });
    expect(h.maj).toHaveBeenCalledWith({
      where: { id: "t" },
      data: {
        coutUsd: { increment: 0.0007 },
        jetonsEntree: { increment: 100 },
        jetonsSortie: { increment: 50 },
      },
    });
    expect(h.ledger).toHaveBeenCalledWith({
      data: {
        provider: "anthropic",
        model: "claude-sonnet-5-5",
        tokensInput: 100,
        tokensOutput: 50,
        costUsd: 0.0007,
        role: "equipe_page",
      },
    });
  });
});
