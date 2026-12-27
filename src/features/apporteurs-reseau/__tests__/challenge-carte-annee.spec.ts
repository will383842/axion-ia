// Lot 5-E4 (scénario R53) : la « Carte de l'année ». Seuils, montants et personnes INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, CH, challenge, commande, type Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  const base = f.creerPrisma(h.e) as unknown as Record<string, unknown>;
  return { prisma: { ...base, challengeReglage: { findUnique: async () => null } } };
});
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null])),
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: { code: string }) => {
    h.e.alertes.push(a.code);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { ordreDePaiement } from "../challenge-carte-annee";
import { constaterChallenges, recompterPrime } from "../challenge-constat";
import { empreinteChallenge } from "../challenge-regles";

const d = (j: string) => new Date(`${j}T00:00:00Z`);
const NIVEAUX = [
  [1, 2, 1_000],
  [2, 4, 2_000],
  [3, 7, 4_000],
] as const;
const PALIERS = NIVEAUX.map(([marche, seuil, montantHtCents]) => ({
  marche,
  seuil,
  montantHtCents,
}));

const CARTE = {
  titre: "Carte d'essai",
  niveau: "annuel",
  debutLe: d("2027-01-01"),
  finLe: d("2027-12-31"),
  paiementJusquAu: d("2028-02-14"),
  publieAt: d("2027-01-20"),
  seuil: 2,
  primeHtCents: 1_000,
};
/** Le challenge tel que la publication le laisse : son empreinte porte ses niveaux. */
const publie = () => {
  const c = challenge(CARTE);
  const regle = {
    ...c,
    debutLe: "2027-01-01",
    finLe: "2027-12-31",
    paiementJusquAu: "2028-02-14",
    affiche: undefined,
  } as unknown as Parameters<typeof empreinteChallenge>[0];
  return { ...c, reglementSha256: empreinteChallenge(regle, PALIERS) };
};
const vente = (apporteurId: string, factureLe: string, payeLe: string | null, journees = 1) =>
  commande(h.e, {
    apporteurId,
    journees,
    emiseAt: `${factureLe}T10:00:00Z`,
    payeLe: payeLe ? `${payeLe}T12:00:00Z` : null,
  });
const constater = (le: string) => constaterChallenges(new Date(`${le}T07:00:00Z`));
const primeDe = (id: string) => h.e.primes.find((p) => p["apporteurId"] === id);

beforeEach(() => {
  Object.assign(h.e, neuf(), {
    challenges: [publie()],
    paliers: NIVEAUX.map(([rang, seuilJournees, montantHtCents]) => ({
      challengeId: CH,
      versionReglement: 1,
      rang,
      seuilJournees,
      montantHtCents,
    })),
    versements: [],
    garanties: [],
    clients: [],
  });
  vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("éteint", () => {
  it("les niveaux éteints : aucune prime avant la fin de l'année", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    vente(A1, "2027-03-05", "2027-03-06", 8);
    expect(await constater("2027-03-20")).toBe(0);
    expect(h.e.primes).toEqual([]);
    expect(h.e.alertes).toEqual([]);
  });
});

describe("la prime naît en cours d'année, niveau par niveau (R53)", () => {
  it("en mars au premier niveau, puis le total du niveau atteint, sur la même prime", async () => {
    vente(A1, "2027-03-02", "2027-03-03");
    const id = vente(A1, "2027-03-04", null);
    expect(await constater("2027-03-10")).toBe(0);
    h.e.paiements.set(id, d("2027-03-11"));
    expect(await constater("2027-03-12")).toBe(1);
    expect(await constater("2027-03-13")).toBe(0);
    expect(primeDe(A1)).toMatchObject({
      statut: "a_valider",
      palierRang: 1,
      montantHtCents: 1_000,
    });
    vente(A1, "2027-07-01", "2027-07-05", 2);
    await constater("2027-07-10");
    expect(primeDe(A1)).toMatchObject({ palierRang: 2, montantHtCents: 2_000 });
    vente(A1, "2027-11-02", "2027-11-20", 3);
    await constater("2027-11-25");
    expect(primeDe(A1)).toMatchObject({ palierRang: 3, montantHtCents: 4_000, nbJournees: 7 });
    expect(h.e.primes).toHaveLength(1);
  });

  it("le premier jour de l'année compte, et une vente d'avant la publication aussi", async () => {
    vente(A1, "2027-01-01", "2027-01-01", 2);
    expect(await constater("2027-01-01")).toBe(1);
  });

  it("deux apporteurs : chacun ses Journées", async () => {
    vente(A1, "2027-03-02", "2027-03-03", 4);
    vente(A2, "2027-03-02", "2027-03-03", 1);
    await constater("2027-03-10");
    expect(primeDe(A1)).toMatchObject({ palierRang: 2, nbJournees: 4 });
    expect(primeDe(A2)).toBeUndefined();
  });

  it("remboursement avant toute validation : le niveau redescend, puis la prime est refusée", async () => {
    vente(A1, "2027-03-02", "2027-03-03", 2);
    const seconde = vente(A1, "2027-04-02", "2027-04-03", 2);
    await constater("2027-04-10");
    expect(primeDe(A1)).toMatchObject({ palierRang: 2 });
    h.e.commissions.find((c) => c["factureId"] === seconde)!["statut"] = "annulee";
    await constater("2027-05-10");
    expect(primeDe(A1)).toMatchObject({ palierRang: 1, montantHtCents: 1_000 });
    h.e.commissions.forEach((c) => (c["statut"] = "annulee"));
    await constater("2027-06-10");
    expect(primeDe(A1)).toMatchObject({ statut: "refusee" });
  });

  it("facturée après le 31/12 ou payée après le 14/02 : ne compte pas", async () => {
    vente(A1, "2027-12-31", "2028-02-14");
    vente(A1, "2027-12-31", "2028-02-15");
    vente(A1, "2028-01-01", "2028-01-02");
    expect(await constater("2028-02-15")).toBe(0);
    vente(A1, "2027-12-30", "2028-02-01");
    expect(await constater("2028-02-16")).toBe(1);
    expect(primeDe(A1)).toMatchObject({ nbJournees: 2 });
  });
});

describe("les Journées se comptent dans l'ordre des paiements", () => {
  it("la facture la plus ancienne, payée tard, passe en dernier", async () => {
    vente(A1, "2027-02-01", "2027-06-01");
    vente(A1, "2027-03-01", "2027-03-05");
    vente(A1, "2027-04-01", "2027-04-05");
    await constater("2027-06-10");
    const preuves = primeDe(A1)!["preuves"] as Array<{ jourFacture: string }>;
    expect(preuves.map((p) => p.jourFacture)).toEqual(["2027-03-01", "2027-04-01", "2027-02-01"]);
    // Le niveau 1 est atteint par la vente d'avril, pas par celle de février.
    expect(primeDe(A1)!["atteintLe"]).toEqual(d("2027-04-01"));
    // Le recompte du clic range pareil.
    const c = h.e.challenges[0]! as unknown as Parameters<typeof recompterPrime>[0];
    const relu = await recompterPrime({ ...c, seuil: 2 }, A1);
    expect(relu.preuves.map((p) => p.jourFacture)).toEqual(preuves.map((p) => p.jourFacture));
  });

  it("même jour de paiement : la facture la plus ancienne d'abord", () => {
    const a = { payeeIntegralementLe: "2027-03-05", jourFacture: "2027-03-01", factureId: "b" };
    const b = { payeeIntegralementLe: "2027-03-05", jourFacture: "2027-03-02", factureId: "a" };
    expect([b, a].sort(ordreDePaiement)).toEqual([a, b]);
  });
});
