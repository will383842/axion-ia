// Le refus d'office ne s'écrit que sur une prime ENCORE « à valider » : une décision prise entre la
// lecture du passage et son écriture n'est pas écrasée. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, commande, neuf, Etat } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat, apresLecture: () => {} }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  const prisma = f.creerPrisma(h.e);
  const lire = prisma.challengePrime.findMany;
  // La lecture rend des COPIES, puis quelqu'un d'autre écrit en base.
  prisma.challengePrime.findMany = async (a) => {
    const lues = (await lire(a)).map((p) => ({ ...p }));
    h.apresLecture();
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
    h.e.alertes.push(a.jobId);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterChallenges } from "../challenge-constat";

const APRES = new Date("2027-01-01T08:00:00Z");

beforeEach(() => {
  Object.assign(h.e, neuf());
  h.apresLecture = () => {};
});

describe("refus d'office et décision concurrente", () => {
  it("validée entre la lecture et l'écriture : elle reste validée, aucune alerte de retrait", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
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
    h.apresLecture = () => {
      h.e.primes[0]!["statut"] = "validee";
    };
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("validee");
    expect(h.e.alertes.filter((a) => a.startsWith("challenge-prime-sous-le-seuil-"))).toEqual([]);
  });
});
