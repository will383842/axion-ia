// F1 (plan apporteurs-challenge-primes-corrections) : une prime due n'est jamais perdue parce qu'un
// passage a été manqué. Données fictives.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, CH, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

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
import { DELAI_RATTRAPAGE_JOURS, fenetreDeCreation } from "../challenge-regles";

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

// Date limite de paiement : 2027-03-31 (faux). Lendemain : 2027-04-01. Fin du rattrapage : +60 jours.
describe("fenetreDeCreation", () => {
  const c = { finLe: "2026-12-31", paiementJusquAu: "2027-03-31" as string | null };
  it("la constante vaut 60 jours (décision Q2)", () => {
    expect(DELAI_RATTRAPAGE_JOURS).toBe(60);
  });
  it("jamais pendant la période", () => {
    expect(fenetreDeCreation(c, "2026-12-31")).toBe(false);
  });
  it("de la fin au lendemain de la date limite + 60 jours", () => {
    expect(fenetreDeCreation(c, "2027-01-01")).toBe(true);
    expect(fenetreDeCreation(c, "2027-04-02")).toBe(true);
    expect(fenetreDeCreation(c, "2027-05-31")).toBe(true); // 2027-04-01 + 60 jours
    expect(fenetreDeCreation(c, "2027-06-01")).toBe(false);
  });
});

describe("rattrapage du constat", () => {
  it("1. paiement du dernier jour saisi après le passage du lendemain : créé au passage suivant", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10, payeLe: null });
    h.e.paiements.set(f, null);
    await constaterChallenges(new Date("2027-04-01T05:00:00Z"));
    expect(h.e.primes).toHaveLength(0);
    h.e.paiements.set(f, new Date("2027-03-31T10:00:00Z")); // saisi en retard, daté du dernier jour permis
    await constaterChallenges(new Date("2027-04-02T05:00:00Z"));
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.primes[0]).toMatchObject({ apporteurId: A1, statut: "a_valider" });
  });

  it("2. interrupteur allumé 20 jours après la date limite : le premier passage crée les primes", async () => {
    commande(h.e, { apporteurId: A1, journees: 10, payeLe: "2027-02-10T10:00:00Z" });
    await constaterChallenges(new Date("2027-04-21T05:00:00Z"));
    expect(h.e.primes).toHaveLength(1);
  });

  it("3. une prime créée hors de la fenêtre normale déclenche UNE alerte de rattrapage", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-04-21T05:00:00Z"));
    const id = h.e.primes[0]!["id"];
    expect(h.e.alertes.filter((a) => a === `challenge-prime-rattrapage-${id}`)).toHaveLength(1);
    await constaterChallenges(new Date("2027-04-22T05:00:00Z"));
    expect(h.e.alertes.filter((a) => a === `challenge-prime-rattrapage-${id}`)).toHaveLength(1);
  });

  it("3 bis. une prime créée dans la fenêtre normale ne déclenche pas d'alerte de rattrapage", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-01-02T05:00:00Z"));
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.alertes.some((a) => a.startsWith("challenge-prime-rattrapage-"))).toBe(false);
  });

  it("4. au-delà du délai : aucune création, une alerte unique `challenge-rattrapage-clos`", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-06-01T05:00:00Z")); // 62 jours après le lendemain
    await constaterChallenges(new Date("2027-06-02T05:00:00Z"));
    expect(h.e.primes).toHaveLength(0);
    expect(h.e.alertes.filter((a) => a === `challenge_rattrapage_clos-${CH}`)).toHaveLength(1);
  });

  it("5. une Journée payée après la date limite ne compte toujours pas", async () => {
    commande(h.e, { apporteurId: A1, journees: 10, payeLe: "2027-04-05T10:00:00Z" });
    await constaterChallenges(new Date("2027-04-21T05:00:00Z"));
    expect(h.e.primes).toHaveLength(0);
  });

  it("6. deux constats simultanés : une seule prime, aucune alerte « refusée par la base »", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    commande(h.e, { apporteurId: A2, journees: 10 });
    await Promise.all([
      constaterChallenges(new Date("2027-01-02T05:00:00Z")),
      constaterChallenges(new Date("2027-01-02T05:00:01Z")),
    ]);
    expect(h.e.primes).toHaveLength(2);
    expect(h.e.alertes.some((a) => a.startsWith("challenge-prime-refusee"))).toBe(false);
  });

  it("une autre erreur de création reste signalée", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    h.e.refuserCreation = true;
    await constaterChallenges(new Date("2027-01-02T05:00:00Z"));
    expect(h.e.alertes.some((a) => a.startsWith("challenge-prime-refusee"))).toBe(true);
  });

  it("7 (bas niveau). le constat ne traite que le challenge demandé", async () => {
    const AUTRE = "6c1d8f1f-7a1f-4e68-8b75-1e0e7c2a5b21";
    h.e.challenges.push(challenge({ id: AUTRE }));
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-01-02T05:00:00Z"), { challengeId: AUTRE });
    expect(h.e.primes.every((p) => p["challengeId"] === AUTRE)).toBe(true);
    expect(h.e.primes.some((p) => p["challengeId"] === CH)).toBe(false);
  });
});
