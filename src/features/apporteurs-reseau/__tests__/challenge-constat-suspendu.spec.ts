import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, CH, commande, neuf, Etat } from "./challenge-constat-faux";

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

import { constaterChallenges, recompterPrime } from "../challenge-constat";
import { empreinteChallenge } from "../challenge-regles";

// Suspension (CH-03) : ce qui a été facturé ET payé au plus tard ce jour-là reste dû ; rien d'autre.
const d = (s: string) => new Date(`${s}T08:00:00Z`);
const APRES = d("2027-01-01");

beforeEach(() => {
  Object.assign(h.e, neuf());
});
afterEach(() => {
  vi.unstubAllEnvs();
});
const suspendre = (jour = "2026-12-26") => {
  h.e.challenges[0]!["suspenduLe"] = d(jour);
};
const primes = () => h.e.primes.map((p) => [p["apporteurId"], p["statut"]]);

describe("conditions remplies avant la suspension", () => {
  it("témoin : sans suspension, rien pendant le mois, une prime le lendemain de la fin", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(d("2026-12-26"));
    expect(h.e.primes).toHaveLength(0);
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
  });

  it("facturé et payé avant la suspension : la prime est due", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(d("2026-12-26"));
    suspendre();
    for (const jour of ["2027-01-01", "2027-02-01", "2027-04-01"])
      await constaterChallenges(d(jour));
    expect(primes()).toEqual([[A1, "a_valider"]]);
  });

  it("payé après la suspension : aucune prime ; la reprise la crée dans le délai", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    suspendre("2026-12-15");
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(0);
    h.e.challenges[0]!["suspenduLe"] = null;
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
  });

  it("reprise après le délai de création : la prime créée pendant la suspension est là", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    suspendre();
    await constaterChallenges(d("2027-02-01"));
    h.e.challenges[0]!["suspenduLe"] = null;
    await constaterChallenges(d("2027-06-15"));
    expect(h.e.primes).toHaveLength(1);
  });

  it("une vente payée après la suspension n'ajoute aucune prime à celle déjà enregistrée", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
    suspendre("2027-01-01");
    commande(h.e, { apporteurId: A2, journees: 10, payeLe: "2027-01-05T10:00:00Z" });
    await constaterChallenges(d("2027-01-06"));
    expect(primes()).toEqual([[A1, "a_valider"]]);
  });

  it("le recompte au clic (validation, litige) compte comme le constat suspendu", async () => {
    commande(h.e, { apporteurId: A1, journees: 4 });
    commande(h.e, { apporteurId: A1, journees: 6, payeLe: "2027-01-10T10:00:00Z" });
    const c = h.e.challenges[0]!;
    const defi = {
      debutLe: c["debutLe"] as Date,
      finLe: c["finLe"] as Date,
      paiementJusquAu: c["paiementJusquAu"] as Date,
      seuil: 2,
      reglement: c["reglement"] as string,
      produit: "journee-ia",
      produitsEligibles: null,
    };
    expect((await recompterPrime({ ...defi, suspenduLe: null }, A1)).nbJournees).toBe(10);
    expect((await recompterPrime({ ...defi, suspenduLe: d("2026-12-26") }, A1)).nbJournees).toBe(4);
  });
});

describe("challenge à niveaux suspendu", () => {
  const N = [
    [2, 12300],
    [6, 45600],
    [10, 178900],
  ] as const;
  const montants = () => h.e.primes.map((x) => x["montantHtCents"]);
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    const c = h.e.challenges[0]!;
    Object.assign(c, {
      seuil: 2,
      primeHtCents: 12300,
      version: 1,
      niveau: "mensuel",
      critere: "facturees_dans_la_periode",
      affiche: null,
    });
    h.e.paliers = N.map(([seuil, montant], i) => ({
      challengeId: CH,
      versionReglement: 1,
      rang: i + 1,
      marche: i + 1,
      seuilJournees: seuil,
      montantHtCents: montant,
      typeRecompense: "argent",
      libelleRecompense: null,
    }));
    c["reglementSha256"] = empreinteChallenge(
      {
        titre: c["titre"] as string,
        debutLe: "2026-12-01",
        finLe: "2026-12-31",
        paiementJusquAu: "2027-03-31",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 2,
        primeHtCents: 12300,
        reglement: c["reglement"] as string,
        affiche: null,
      },
      N.map(([seuil, montantHtCents], i) => ({ marche: i + 1, seuil, montantHtCents })),
    );
  });

  it("niveau atteint avant la suspension : il est dû, même si le constat passe après", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    commande(h.e, { apporteurId: A1, journees: 4, payeLe: null });
    await constaterChallenges(APRES);
    expect(montants()).toEqual([12300]);
    for (const k of h.e.paiements.keys()) h.e.paiements.set(k, d("2027-01-10"));
    suspendre("2027-01-11");
    await constaterChallenges(d("2027-01-12"));
    expect(montants()).toEqual([45600]);
  });

  it("suspendu puis remboursement : la prime à valider redescend", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    const f = commande(h.e, { apporteurId: A1, journees: 4 });
    await constaterChallenges(APRES);
    suspendre("2027-01-02");
    h.e.paiements.set(f, null);
    await constaterChallenges(d("2027-01-03"));
    expect(montants()).toEqual([12300]);
  });
});
