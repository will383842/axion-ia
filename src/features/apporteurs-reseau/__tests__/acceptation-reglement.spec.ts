// Lot 5-E1 : accepter le règlement. Données et montants INVENTÉS.
import { beforeEach, describe, expect, it, vi } from "vitest";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const A = "a1000000-0000-4000-8000-000000000001";
const B = "b2000000-0000-4000-8000-000000000002";

const h = vi.hoisted(() => ({
  challenge: {} as Record<string, unknown>,
  lisible: true,
  lignes: [] as Array<Record<string, unknown>>,
  primes: [] as Array<{ apporteurId: string; challengeId: string; statut: string }>,
  lectures: 0,
  erreurEcriture: null as { code: string } | null,
}));

vi.mock("../challenge-donnees", () => ({
  lireReglementChallenge: async () => (h.lisible ? { titre: "Essai" } : null),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findUnique: async () => {
        h.lectures += 1;
        return h.challenge;
      },
      findMany: async () => {
        h.lectures += 1;
        return h.challenge["acceptationRequise"] === true ? [h.challenge] : [];
      },
    },
    challengeAcceptation: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        h.lectures += 1;
        return h.lignes.find((l) => Object.entries(where).every(([k, v]) => l[k] === v)) ?? null;
      },
      findMany: async ({ where }: { where: { apporteurId: string } }) =>
        h.lignes.filter((l) => l["apporteurId"] === where.apporteurId),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (h.erreurEcriture) throw h.erreurEcriture;
        h.lignes.push({ ...data, accepteLe: new Date("2027-03-02T10:00:00Z") });
        return { id: "x" };
      },
    },
    challengePrime: {
      findMany: async ({ where }: { where: { apporteurId: string; statut: string } }) =>
        h.primes.filter((p) => p.apporteurId === where.apporteurId && p.statut === where.statut),
    },
  },
}));

import {
  acceptationSuffisante,
  accepterReglement,
  etatAcceptation,
  reglementsAAccepter,
} from "../acceptation-reglement";

const clic = (apporteurId: string) =>
  accepterReglement({ challengeId: CH, apporteurId, ipHash: "h" });

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  h.challenge = {
    id: CH,
    acceptationRequise: true,
    version: null,
    reglementSha256: "a".repeat(64),
    finLe: new Date("2027-03-31T00:00:00Z"),
  };
  h.lisible = true;
  h.lignes = [];
  h.primes = [];
  h.lectures = 0;
  h.erreurEcriture = null;
});

describe("acceptation demandée par le règlement", () => {
  it("accepte une fois, garde version et empreinte, et ne vaut que pour soi", async () => {
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(false);
    expect(await clic(A)).toEqual({ ok: true });
    expect(await clic(A)).toEqual({ ok: true });
    expect(h.lignes).toHaveLength(1);
    expect(h.lignes[0]).toMatchObject({
      apporteurId: A,
      versionReglement: 1,
      empreinteSha256: "a".repeat(64),
      canal: "espace_clic",
    });
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(true);
    expect(await acceptationSuffisante(h.challenge as never, B)).toBe(false);
    expect((await etatAcceptation(CH, B)) as object).toEqual({ demandee: true, accepteLe: null });
  });

  it("deux clics simultanés : l'unicité en base suffit", async () => {
    h.erreurEcriture = { code: "P2002" };
    expect(await clic(A)).toEqual({ ok: true });
  });

  it("refuse un règlement illisible ou sans empreinte, sans rien écrire", async () => {
    h.lisible = false;
    expect((await clic(A)).ok).toBe(false);
    h.lisible = true;
    h.challenge["reglementSha256"] = null;
    expect((await clic(A)).ok).toBe(false);
    expect(h.lignes).toHaveLength(0);
  });
});

describe("rien n'est demandé", () => {
  it.each([null, false])("règlement publié sans cette demande (%s) : aucun refus", async (v) => {
    h.challenge["acceptationRequise"] = v;
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(true);
    expect(await reglementsAAccepter(A, "2027-03-02")).toEqual([]);
    expect((await clic(A)).ok).toBe(false);
  });

  it("interrupteur éteint : aucune lecture, aucun refus", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(true);
    expect(await etatAcceptation(CH, A)).toEqual({ demandee: false });
    expect(await reglementsAAccepter(A, "2027-03-02")).toEqual([]);
    expect(h.lectures).toBe(0);
  });
});

describe("liste des règlements à accepter", () => {
  it("un challenge terminé ne reste demandé qu'à celui dont la prime attend", async () => {
    h.primes = [{ apporteurId: A, challengeId: CH, statut: "a_valider" }];
    expect(await reglementsAAccepter(A, "2027-05-01")).toEqual([{ id: CH, titre: "Essai" }]);
    expect(await reglementsAAccepter(B, "2027-05-01")).toEqual([]);
  });

  it("en cours : demandé à chacun, jusqu'à son propre accord", async () => {
    await clic(A);
    expect(await reglementsAAccepter(A, "2027-03-02")).toEqual([]);
    expect(await reglementsAAccepter(B, "2027-03-02")).toEqual([{ id: CH, titre: "Essai" }]);
  });
});
