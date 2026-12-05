// F2 : archiver cache le challenge aux apporteurs, sans retirer un droit déjà né. Données fictives.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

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
import { challengeConstatable, finEffective } from "../challenge-regles";

const C = { debutLe: "2026-12-01", finLe: "2026-12-31" };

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

describe("règles pures", () => {
  it("finEffective : publié → finLe ; archivé → le plus petit de finLe et du jour d'archivage", () => {
    expect(finEffective({ ...C, statut: "publie", archiveJour: null })).toBe("2026-12-31");
    expect(finEffective({ ...C, statut: "archive", archiveJour: "2026-12-15" })).toBe("2026-12-15");
    expect(finEffective({ ...C, statut: "archive", archiveJour: "2027-01-05" })).toBe("2026-12-31");
  });
  it("challengeConstatable : publié ; archivé à partir de son premier jour ; jamais un brouillon", () => {
    expect(challengeConstatable({ ...C, statut: "publie", archiveJour: null })).toBe(true);
    expect(challengeConstatable({ ...C, statut: "archive", archiveJour: "2026-12-01" })).toBe(true);
    expect(challengeConstatable({ ...C, statut: "archive", archiveJour: "2026-11-30" })).toBe(
      false,
    );
    expect(challengeConstatable({ ...C, statut: "brouillon", archiveJour: null })).toBe(false);
  });
});

describe("constat d'un challenge archivé", () => {
  it("1. archivé le 5 janvier après un mois complet : prime créée comme s'il était publié", async () => {
    h.e.challenges = [
      challenge({ statut: "archive", archiveAt: new Date("2027-01-05T10:00:00Z") }),
    ];
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-01-06T05:00:00Z"));
    expect(h.e.primes).toHaveLength(1);
  });

  it("2. archivé le 15 : une Journée du 14 compte, une du 16 ne compte pas", async () => {
    h.e.challenges = [
      challenge({ statut: "archive", archiveAt: new Date("2026-12-15T10:00:00Z") }),
    ];
    commande(h.e, { apporteurId: A1, journees: 5, emiseAt: "2026-12-14T10:00:00Z" });
    commande(h.e, { apporteurId: A1, journees: 5, emiseAt: "2026-12-16T10:00:00Z" });
    await constaterChallenges(new Date("2027-01-02T05:00:00Z"));
    expect(h.e.primes).toHaveLength(0); // 5 seulement, le seuil est 10
    commande(h.e, { apporteurId: A1, journees: 5, emiseAt: "2026-12-15T09:00:00Z" });
    await constaterChallenges(new Date("2027-01-03T05:00:00Z"));
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.primes[0]!["nbJournees"]).toBe(10);
  });

  it("3. archivé avant son premier jour : aucune prime, aucune alerte", async () => {
    h.e.challenges = [
      challenge({ statut: "archive", archiveAt: new Date("2026-11-20T10:00:00Z") }),
    ];
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-01-02T05:00:00Z"));
    expect(h.e.primes).toHaveLength(0);
    expect(h.e.alertes).toHaveLength(0);
  });

  it("4. prime validée d'un challenge archivé qui retombe sous le seuil → à reprendre", async () => {
    h.e.challenges = [
      challenge({ statut: "archive", archiveAt: new Date("2027-01-05T10:00:00Z") }),
    ];
    h.e.primes.push({
      id: "p1",
      challengeId: h.e.challenges[0]!["id"],
      apporteurId: A1,
      statut: "validee",
    });
    // aucune Journée en base : le recompte retombe à 0
    await constaterChallenges(new Date("2027-01-10T05:00:00Z"));
    expect(h.e.primes[0]!["statut"]).toBe("a_reprendre");
  });

  it("un brouillon n'est jamais constaté", async () => {
    h.e.challenges = [challenge({ statut: "brouillon" })];
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-01-02T05:00:00Z"));
    expect(h.e.primes).toHaveLength(0);
  });
});
