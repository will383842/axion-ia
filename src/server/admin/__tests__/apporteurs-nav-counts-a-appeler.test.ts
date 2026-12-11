/**
 * DS-20 — compteur « À appeler » de la pastille Candidats. Lu SEULEMENT console V10 allumée :
 * éteint, aucune requête de plus et la forme rendue est celle d'avant.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  candidats: [] as Array<{ id: string; submissionId: string | null }>,
  retires: [] as Array<{ apporteurId: string }>,
  origines: {} as Record<string, Date | null>,
  appels: new Map<string, unknown>(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
    pieceApporteur: { count: vi.fn(async () => 0) },
    apporteurReseauRetrait: { findMany: vi.fn(async () => etat.retires) },
    commissionApporteur: { groupBy: vi.fn(async () => []) },
    apporteurReseau: { findMany: vi.fn(async () => etat.candidats) },
  },
}));
vi.mock("@/features/apporteurs-reseau/expiration-lien", () => ({
  origineEnBaseGroupee: vi.fn(
    async (cands: Array<{ id: string }>) =>
      new Map(cands.map((c) => [c.id, etat.origines[c.id] ?? null])),
  ),
}));
vi.mock("@/features/commercial-application/appels-relance-lecture", () => ({
  lireAppelsListe: vi.fn(async () => etat.appels),
}));

import { prisma } from "@/lib/prisma";

import { compterApporteursNav } from "../apporteurs-nav-counts";

const MAINTENANT = new Date("2026-12-10T10:00:00Z");

beforeEach(() => {
  etat.candidats = [];
  etat.retires = [];
  etat.origines = {};
  etat.appels = new Map();
  vi.unstubAllEnvs();
  vi.mocked(prisma.apporteurReseau.findMany).mockClear();
});

describe("compteur « À appeler »", () => {
  it("éteint : aucune requête sur les candidats, forme d'avant (pas de clé aAppeler)", async () => {
    etat.candidats = [{ id: "a", submissionId: null }];
    etat.origines = { a: new Date("2026-11-01T10:00:00Z") };
    const c = await compterApporteursNav(MAINTENANT);
    expect(c).not.toHaveProperty("aAppeler");
    expect(prisma.apporteurReseau.findMany).not.toHaveBeenCalled();
  });

  it("allumé : un contrat parti il y a plus de 10 jours, jamais appelé, compte", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    etat.candidats = [
      { id: "a", submissionId: null },
      { id: "b", submissionId: null },
    ];
    etat.origines = {
      a: new Date("2026-11-20T10:00:00Z"),
      b: new Date("2026-12-05T10:00:00Z"), // 5 jours : pas encore
    };
    expect((await compterApporteursNav(MAINTENANT)).aAppeler).toBe(1);
  });

  it("allumé : un candidat classé ne compte pas ; un contrat pas parti non plus", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    etat.candidats = [
      { id: "a", submissionId: null },
      { id: "c", submissionId: null },
    ];
    etat.origines = { a: new Date("2026-11-01T10:00:00Z"), c: null };
    etat.retires = [{ apporteurId: "a" }];
    expect((await compterApporteursNav(MAINTENANT)).aAppeler).toBe(0);
  });

  it("allumé : un rappel prévu aujourd'hui compte, un rappel futur non", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    etat.candidats = [
      { id: "a", submissionId: null },
      { id: "b", submissionId: null },
    ];
    etat.origines = {
      a: new Date("2026-11-01T10:00:00Z"),
      b: new Date("2026-11-01T10:00:00Z"),
    };
    const dernier = (revoirLe: string) => ({
      nombre: 1,
      dernier: {
        id: "x",
        appeleAt: new Date("2026-12-01T10:00:00Z"),
        decision: "rappeler",
        revoirLe,
      },
    });
    etat.appels = new Map([
      ["a", dernier("2026-12-10")],
      ["b", dernier("2026-12-20")],
    ]);
    expect((await compterApporteursNav(MAINTENANT)).aAppeler).toBe(1);
  });

  it("stub.invalid : tout à 0, aucune requête", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    const c = await compterApporteursNav(MAINTENANT);
    expect(c).toMatchObject({ presentations: 0, pieces: 0, virements: 0 });
    expect(c.aAppeler ?? 0).toBe(0);
    expect(prisma.apporteurReseau.findMany).not.toHaveBeenCalled();
  });

  it("une base qui casse ne fait jamais tomber le menu : 0", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.mocked(prisma.apporteurReseau.findMany).mockRejectedValueOnce(
      new Error("base indisponible"),
    );
    expect((await compterApporteursNav(MAINTENANT)).aAppeler).toBe(0);
  });
});
