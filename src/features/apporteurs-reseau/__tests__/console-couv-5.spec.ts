// CONSOLE COUV 5 : pannes du constat visibles, gestes d'écran (prime à la main,
// amélioration) et « Premiers pas » à DEUX apporteurs. Personnes et montants INVENTÉS.
import { beforeEach, describe, expect, it, vi } from "vitest";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const A1 = "a1000000-0000-4000-8000-000000000001";
const A2 = "a2000000-0000-4000-8000-000000000002";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  alertes: [] as Array<{ jobId: string; createdAt: Date }>,
  signatures: {} as Record<string, string>,
  primesLues: [] as unknown[],
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`vers ${u}`);
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../acceptation-reglement", () => ({
  acceptationSuffisante: async () => true,
}));
vi.mock("../challenge-donnees", () => ({
  lireReglementChallenge: async () => ({ titre: "Premiers pas" }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findMany: async (a: { where: { OR: Array<{ jobId: { startsWith: string } }> } }) =>
        h.alertes.filter((l) => a.where.OR.some((o) => l.jobId.startsWith(o.jobId.startsWith))),
    },
    activityLog: { create: async () => ({}) },
    challengePrime: {
      findUnique: async () => ({ challengeId: CH, apporteurId: A1 }),
      findMany: async (a: { where: { apporteurId: string } }) => {
        h.primesLues.push(a.where.apporteurId);
        return [];
      },
    },
    challengeApporteur: {
      findMany: async () => [
        {
          id: CH,
          titre: "Premiers pas",
          statut: "publie",
          archiveAt: null,
          debutLe: new Date("2027-03-01T00:00:00Z"),
          finLe: new Date("2027-12-31T00:00:00Z"),
          paiementJusquAu: new Date("2028-02-14T00:00:00Z"),
          dureeIndividuelleJours: 120,
          departAuPlusTotLe: new Date("2027-03-01T00:00:00Z"),
          niveau: "demarrage",
        },
      ],
    },
    apporteurReseau: {
      findUnique: async (a: { where: { id: string } }) => ({
        signeParSocieteAt: h.signatures[a.where.id]
          ? new Date(`${h.signatures[a.where.id]}T10:00:00Z`)
          : null,
      }),
    },
  },
}));

import { lireEtapesEnErreur } from "../challenge-etat-programme";
import { reglementDitCumul } from "../challenge-encart";
import { lireMesPremiersPas } from "../premiers-pas-espace";

beforeEach(() => {
  process.env["APPORTEUR_CHALLENGES_CONSOLE_ENABLED"] = "true";
  process.env["APPORTEUR_CHALLENGES_PRIMES_ENABLED"] = "true";
  process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"] = "true";
  h.role = "super_admin";
  h.alertes = [];
  h.signatures = {};
  h.primesLues = [];
});

describe("F-M1 : chaque panne silencieuse du constat paraît à l'état du programme", () => {
  it.each([
    "challenge-constat-technique-2027-03-02",
    "challenge-produits-illisibles-abc-2027-03-02",
    "challenge-prime-non-recomptee-abc-2027-03-02",
    "challenge-publication-programmee-abc-2027-03-02",
    "challenge-annonce-expiree-abc",
  ])("%s", async (jobId) => {
    h.alertes = [{ jobId, createdAt: new Date("2027-03-02T08:00:00Z") }];
    expect(await lireEtapesEnErreur(new Date("2027-03-03T08:00:00Z"))).toHaveLength(1);
  });
});

describe("F-M10 : chacun sa période de « Premiers pas »", () => {
  it("deux apporteurs, deux périodes, chacun ne lit que ses lignes", async () => {
    h.signatures = { [A1]: "2027-03-10", [A2]: "2027-05-20" };
    const [un] = await lireMesPremiersPas(A1, "2027-06-01");
    const [deux] = await lireMesPremiersPas(A2, "2027-06-01");
    expect(un?.debutLe).toBe("2027-03-10");
    expect(deux?.debutLe).toBe("2027-05-20");
    expect(h.primesLues).toEqual([A1, A2]);
  });

  it("période finie, contrat non signé ou niveaux éteints : aucune carte", async () => {
    h.signatures = { [A1]: "2027-03-10" };
    expect(await lireMesPremiersPas(A1, "2027-12-01")).toEqual([]);
    expect(await lireMesPremiersPas(A2, "2027-06-01")).toEqual([]);
    delete process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"];
    expect(await lireMesPremiersPas(A1, "2027-06-01")).toEqual([]);
  });
});

describe("F-M13 : la phrase du cumul suit le règlement", () => {
  it("lue mot pour mot, jamais confondue avec le non-cumul", () => {
    expect(reglementDitCumul("Les primes de challenges différents se cumulent ; etc.")).toBe(true);
    expect(reglementDitCumul("Cette prime ne se cumule pas avec une autre prime.")).toBe(false);
  });
});
