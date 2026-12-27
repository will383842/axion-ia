import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, commande, neuf, Etat } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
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

// Suspension (CH-03) : plus aucune prime nouvelle ; ce qui est déjà enregistré reste.
const APRES = new Date("2027-01-01T08:00:00Z");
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
const suspendre = () => {
  h.e.challenges[0]!["suspenduLe"] = new Date("2026-12-31T12:00:00Z");
};

describe("constat d'un challenge suspendu", () => {
  it("aucune prime n'est créée ; la reprise les crée dans le délai", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    suspendre();
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(0);
    h.e.challenges[0]!["suspenduLe"] = null;
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
  });

  it("la prime déjà enregistrée reste, et aucune autre ne s'ajoute", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
    suspendre();
    commande(h.e, { apporteurId: A2, journees: 10 });
    await constaterChallenges(APRES);
    expect(h.e.primes.map((p) => [p["apporteurId"], p["statut"]])).toEqual([[A1, "a_valider"]]);
  });
});
