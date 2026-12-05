import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, commande, neuf, Etat } from "./challenge-constat-faux";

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

const FIN_FENETRE = new Date("2027-04-15T08:00:00Z"); // bien après paiementJusquAu (31/03/2027)

describe("B1 : un avoir sans devisId rend la Journée remboursée", () => {
  it("avoir total sans devisId, commission encore due → aucune prime", async () => {
    commande(h.e, { apporteurId: A1, journees: 10, avoirHtCents: 1_500_000 });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(0);
  });
});

describe("B2 : une prime à valider qui n'est plus due ne reste pas à valider", () => {
  it("recompte sous le seuil → refusée avec un motif automatique, une alerte", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("a_valider");
    h.e.factures.push({
      id: "avoir-2",
      devisId: null,
      numero: "AV-2",
      statut: "payee",
      avoirDeId: f,
      montantHtCents: -1_500_000,
      emiseAt: new Date("2026-12-28T10:00:00Z"),
      paidAt: new Date("2026-12-28T10:00:00Z"),
    });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.primes[0]!["statut"]).toBe("refusee");
    expect(h.e.primes[0]!["motif"]).toBe("recompte sous le seuil");
    // La base interdit nb_journees = 0 (CHECK >= 1) : le nombre au moment du constat reste, le motif dit pourquoi.
    expect(h.e.primes[0]!["nbJournees"]).toBe(10);
    expect(h.e.alertes).toHaveLength(1);
    await constaterChallenges(APRES);
    expect(h.e.alertes).toHaveLength(1);
  });
});

describe("B3 : le recompte des primes existantes continue après la fenêtre de constat", () => {
  it("prime validée, remboursement après la fenêtre → à reprendre ; aucune création hors fenêtre", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
    h.e.primes[0]!["statut"] = "validee";
    h.e.factures.push({
      id: "avoir-3",
      devisId: null,
      numero: "AV-3",
      statut: "payee",
      avoirDeId: f,
      montantHtCents: -1_500_000,
      emiseAt: new Date("2027-04-10T10:00:00Z"),
      paidAt: new Date("2027-04-10T10:00:00Z"),
    });
    await constaterChallenges(FIN_FENETRE);
    expect(h.e.primes[0]!["statut"]).toBe("a_reprendre");
    expect(h.e.alertes).toHaveLength(1);
  });
  it("au-delà du délai de rattrapage (60 jours), un apporteur au seuil sans prime n'en reçoit pas", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-06-15T08:00:00Z")); // > 01/04/2027 + 60 jours
    expect(h.e.primes).toHaveLength(0);
  });
});
