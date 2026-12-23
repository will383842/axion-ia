import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, challenge, commande, neuf, Etat } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(
      ids
        .filter((i) => h.e.factures.some((f) => f["id"] === i))
        .map((i) => [i, h.e.paiements.get(i) ?? null]),
    ),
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

const APRES = new Date("2027-01-01T08:00:00Z"); // 1er janvier, Paris
beforeEach(() => {
  const v = neuf();
  h.e.challenges = v.challenges;
  h.e.commissions = [];
  h.e.factures = [];
  h.e.devis = [];
  h.e.paiements = new Map();
  h.e.primes = [];
  h.e.alertes = [];
  h.e.refuserCreation = false;
});

describe("une commission de complément (sans facture) ne bloque pas le constat", () => {
  it("la prime des autres est créée ; la ligne de complément n'est pas lue", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    h.e.commissions.push({
      id: "complement-1",
      apporteurId: A2,
      factureId: "c0000000-0000-4000-8000-000000000099",
      parrainage: false,
      activite: "formation",
      palier: "complement:abc",
      factureHtCents: 0,
      statut: "due",
    });
    await constaterChallenges(APRES);
    expect(h.e.primes.map((p) => p["apporteurId"])).toEqual([A1]);
    expect(h.e.alertes).toHaveLength(0);
  });
});

describe("sans paiementJusquAu, le constat est suspendu et Will est alerté", () => {
  it("aucune prime créée, une seule alerte critique par challenge", async () => {
    h.e.challenges = [challenge({ paiementJusquAu: null })];
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(0);
    expect(h.e.alertes).toHaveLength(1);
  });
});
