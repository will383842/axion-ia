// Lot 5-B3 : verser un palier, puis seulement son complément. Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, CH, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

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
    h.e.alertes.push(a.jobId);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "admin-1", role: "super_admin" } }),
}));
vi.mock("../annuaire", () => ({
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("../siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("../primes-contrat-en-vigueur", () => ({
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));
vi.mock("../commissions", () => ({
  demanderVigilance: vi.fn(),
  statutApresVigilance: async () => ({ statut: "due", demander: false }),
}));

import { refuserPrime, validerPrime } from "../actions-primes-console";
import { constaterChallenges } from "../challenge-constat";

const APRES = new Date("2027-01-01T08:00:00Z");
const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const TROIS = [
  [1, 2, 11_100],
  [2, 4, 33_300],
  [3, 7, 77_700],
] as const;

const commissions = () => h.e.commissions.filter((c) => c["activite"] === "prime_challenge");
const verse = () => commissions().reduce((n, c) => n + (c["montantCents"] as number), 0);
const prime = () => h.e.primes[0]!;
/** La prime du faux porte un identifiant court : la console exige un UUID. */
const constater = async () => {
  await constaterChallenges(APRES);
  if (h.e.primes[0]) h.e.primes[0]["id"] = PRIME;
};
const valider = () => validerPrime(PRIME, true);

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  Object.assign(h.e, neuf(), {
    traces: [],
    versements: [],
    paliers: TROIS.map(([rang, seuil, montant]) => ({
      challengeId: CH,
      versionReglement: 1,
      rang,
      seuilJournees: seuil,
      montantHtCents: montant,
    })),
    challenges: [challenge({ seuil: 2, primeHtCents: 11_100, version: null })],
    apporteurs: [
      {
        id: A1,
        siren: "123456789",
        nom: "Fictif",
        email: "fictif@exemple.test",
        noteInterne: null,
        signatureApporteur: null,
        signeParSocieteAt: new Date("2026-11-01T00:00:00Z"),
        resilieAt: null,
      },
    ],
  });
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("palier puis complément", () => {
  it("premier palier versé, puis la différence seulement, deux fois de suite", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(11_100);

    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    await constater();
    expect(h.e.versements!.filter((v) => v["statut"] === "a_valider")).toHaveLength(1);
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(33_300);

    commande(h.e, { apporteurId: A1, journees: 3 });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(77_700);
    expect(commissions()).toHaveLength(3);
    expect(prime()["montantHtCents"]).toBe(77_700);
  });

  it("deux clics : un seul versement", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    const r = await Promise.all([valider(), valider()]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    const r2 = await Promise.all([valider(), valider()]);
    expect(r2.filter((x) => x.ok)).toHaveLength(1);
    expect(verse()).toBe(33_300);
  });

  it("deux paliers sautés avant validation : le total du plus haut, une seule fois", async () => {
    commande(h.e, { apporteurId: A1, journees: 8 });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    await constater();
    expect(verse()).toBe(77_700);
    expect(h.e.versements!.filter((v) => v["statut"] === "a_valider")).toHaveLength(0);
  });

  it("un palier plus haut remplace le complément en attente", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    await valider();
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    commande(h.e, { apporteurId: A1, journees: 3 });
    await constater();
    const attente = h.e.versements!.filter((v) => v["statut"] === "a_valider");
    expect(attente).toHaveLength(1);
    expect(attente[0]).toMatchObject({ palierRang: 3, montantHtCents: 66_600 });
  });

  it("complément refusé par une personne : la prime reste validée, rien ne revient", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    await valider();
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(await refuserPrime(PRIME, "à revoir")).toEqual({ ok: true });
    await constater();
    expect(prime()["statut"]).toBe("validee");
    expect(h.e.versements!.filter((v) => v["statut"] === "a_valider")).toHaveLength(0);
    expect(verse()).toBe(11_100);
  });

  it("interrupteur éteint : aucun complément ni versement", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    commande(h.e, { apporteurId: A1, journees: 7 });
    await constater();
    expect(verse()).toBe(11_100);
    expect(h.e.versements).toEqual([]);
    expect(await valider()).toMatchObject({ ok: false, code: "deja_decidee" });
  });
});
