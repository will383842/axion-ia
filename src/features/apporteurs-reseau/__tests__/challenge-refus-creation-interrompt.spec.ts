// Un refus de création de prime AUTRE que P2002 (collision d'unicité) marque le constat « interrompu »,
// sans arrêter la boucle : les autres apporteurs sont traités. P2002 reste silencieux. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, CH, commande, Etat, neuf } from "./challenge-constat-faux";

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

import { constaterChallengesAvecEtat } from "../challenge-constat";

const APRES = new Date("2027-01-01T08:00:00Z");
beforeEach(() => {
  h.e.challenges = neuf().challenges;
  h.e.commissions = [];
  h.e.factures = [];
  h.e.devis = [];
  h.e.paiements = new Map();
  h.e.primes = [];
  h.e.alertes = [];
  h.e.refuserCreation = false;
  delete h.e.codeRefus;
  commande(h.e, { apporteurId: A1, journees: 10 });
  commande(h.e, { apporteurId: A2, journees: 10 });
});

describe("refus de création d'une prime", () => {
  it("autre que P2002 : constat interrompu, et la boucle continue (une alerte par apporteur)", async () => {
    h.e.refuserCreation = true;
    const r = await constaterChallengesAvecEtat(APRES);
    expect(r).toEqual({ creees: 0, interrompu: "technique" });
    expect(h.e.alertes).toEqual([
      `challenge-prime-refusee:${CH}:${A1}`,
      `challenge-prime-refusee:${CH}:${A2}`,
    ]);
  });

  it("P2002 : silencieux, constat non interrompu", async () => {
    h.e.refuserCreation = true;
    h.e.codeRefus = "P2002";
    const r = await constaterChallengesAvecEtat(APRES);
    expect(r.interrompu).toBeNull();
    expect(h.e.alertes).toEqual([]);
  });
});
