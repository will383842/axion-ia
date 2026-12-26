// Deux passages du constat lisent la prime « validée » avant que l'un d'eux écrive : un seul la passe
// « à reprendre » et alerte, la commission n'est gelée qu'une fois. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, commande, neuf, Etat } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({
  e: null as unknown as Etat,
  apresLecture: async () => {},
}));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  const prisma = f.creerPrisma(h.e);
  const lire = prisma.challengePrime.findMany;
  // La lecture rend des COPIES, comme la base, puis attend l'autre passage.
  prisma.challengePrime.findMany = async (a) => {
    const lues = (await lire(a)).map((p) => ({ ...p }));
    await h.apresLecture();
    return lues;
  };
  return { prisma };
});
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null])),
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: { jobId: string }) => {
    if (h.e.alertes.includes(a.jobId)) return false;
    h.e.alertes.push(a.jobId);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterChallenges } from "../challenge-constat";

const CP = "cp000000-0000-4000-8000-000000000001";

beforeEach(() => {
  Object.assign(h.e, neuf(), { traces: [] });
  h.apresLecture = async () => {};
});

describe("prime à reprendre et passages croisés", () => {
  it("les deux lisent « validée » : une alerte, un gel", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-01-01T08:00:00Z"));
    Object.assign(h.e.primes[0]!, { statut: "validee", commissionId: CP });
    h.e.commissions.push({
      id: CP,
      apporteurId: A1,
      factureId: null,
      parrainage: false,
      activite: "prime_challenge",
      statut: "due",
      litigeDepuis: null,
      litigeMotif: null,
    });
    h.e.factures.push({
      id: `avoir-${f}`,
      devisId: null,
      numero: "AV-9",
      statut: "payee",
      avoirDeId: f,
      montantHtCents: -1_500_000,
      emiseAt: new Date("2026-12-28T10:00:00Z"),
      paidAt: new Date("2026-12-28T10:00:00Z"),
    });
    h.e.alertes = [];
    // Aucun des deux passages n'écrit tant que les deux n'ont pas lu.
    let lectures = 0;
    let liberer = () => {};
    const lesDeuxOntLu = new Promise<void>((r) => (liberer = r));
    h.apresLecture = async () => {
      if (++lectures === 2) liberer();
      await lesDeuxOntLu;
    };

    await Promise.all([
      constaterChallenges(new Date("2027-01-02T08:00:00.000Z")),
      constaterChallenges(new Date("2027-01-02T08:00:00.350Z")),
    ]);

    expect(lectures).toBe(2);
    expect(h.e.primes[0]!["statut"]).toBe("a_reprendre");
    expect(h.e.alertes.filter((a) => a.startsWith("challenge-prime-a-reprendre-"))).toHaveLength(1);
    expect(h.e.commissions.find((c) => c["id"] === CP)!["litigeDepuis"]).toBeInstanceOf(Date);
    expect(
      h.e.traces!.filter((t) => t["action"] === "commission_apporteur.suspendue"),
    ).toHaveLength(1);
  });
});
