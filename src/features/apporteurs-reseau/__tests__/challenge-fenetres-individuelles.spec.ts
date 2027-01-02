// Lot 5-B6 (scénario R52) : chaque apporteur a SA fenêtre, la même à la création, à la validation et à
// la reprise. Montants, dates et personnes INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  alerteInterne: async (a: { code: string }) => {
    h.e.alertes.push(a.code);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { constaterChallenges, recompterPrime } from "../challenge-constat";
import {
  derniereFenetre,
  empreinteChallenge,
  fenetreDeLaPrime,
  fenetreIndividuelle,
  reunirFenetres,
} from "../challenge-regles";

const d = (j: string) => new Date(`${j}T00:00:00Z`);
const fiche = (id: string, signeLe: string | null) => ({
  id,
  siren: "123456789",
  nom: "Fictif",
  email: "fictif@exemple.test",
  noteInterne: null,
  signeParSocieteAt: signeLe ? new Date(`${signeLe}T10:00:00Z`) : null,
  resilieAt: null,
});
const vente = (apporteurId: string, jour: string) =>
  commande(h.e, {
    apporteurId,
    journees: 1,
    emiseAt: `${jour}T10:00:00Z`,
    payeLe: `${jour}T12:00:00Z`,
  });

/** Un démarrage de 100 jours, ouvert aux départs à partir du 1er mars 2027. */
const DEMARRAGE = {
  niveau: "demarrage",
  debutLe: d("2027-03-01"),
  finLe: d("2027-12-31"),
  paiementJusquAu: d("2028-02-14"),
  dureeIndividuelleJours: 100,
  departAuPlusTotLe: d("2027-03-01"),
  seuil: 1,
  primeHtCents: 1_000,
};

beforeEach(() => {
  Object.assign(h.e, neuf(), { traces: [], paliers: [], origines: [], historique: [] });
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  h.e.challenges = [challenge(DEMARRAGE)];
  h.e.paliers = [
    { challengeId: CH, versionReglement: 1, rang: 1, seuilJournees: 1, montantHtCents: 1_000 },
  ];
  // L'empreinte posée à la publication : le constat la vérifie avant de recompter.
  const c = h.e.challenges[0]!;
  const jour = (v: unknown) => (v as Date).toISOString().slice(0, 10);
  c["reglementSha256"] = empreinteChallenge({
    ...c,
    debutLe: jour(c["debutLe"]),
    finLe: jour(c["finLe"]),
    paiementJusquAu: jour(c["paiementJusquAu"]),
  } as never);
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("fenetreIndividuelle (pur)", () => {
  const base = {
    debutLe: "2027-03-01",
    finLe: "2027-12-31",
    paiementJusquAu: "2028-02-14",
    reserveApresId: null,
    reserveApres: null,
  };
  const duree = { ...base, dureeIndividuelleJours: 100, departAuPlusTotLe: "2027-03-01" };

  it("le départ est la contresignature, au plus tôt la date du challenge ; le paiement suit", () => {
    expect(fenetreIndividuelle(duree, "2027-01-10")).toEqual({
      debutLe: "2027-03-01",
      finLe: "2027-06-09",
      paiementJusquAu: "2027-07-24",
    });
    expect(fenetreIndividuelle(duree, "2027-04-01")?.finLe).toBe("2027-07-10");
  });

  it("la fenêtre s'arrête à la fin du challenge, avec sa date de paiement", () => {
    expect(fenetreIndividuelle(duree, "2027-11-01")).toEqual({
      debutLe: "2027-11-01",
      finLe: "2027-12-31",
      paiementJusquAu: "2028-02-14",
    });
  });

  it("jamais signé, ou hors des bornes de signature : le challenge ne lui est pas ouvert", () => {
    expect(fenetreIndividuelle(duree, null)).toBeNull();
    expect(
      fenetreIndividuelle({ ...duree, entrantsJusquAu: "2027-06-01" }, "2027-06-02"),
    ).toBeNull();
    expect(
      fenetreIndividuelle({ ...duree, entrantsDepuis: "2027-02-01" }, "2027-01-31"),
    ).toBeNull();
  });

  it("entrants d'un mois : seule leur fin recule, les autres gardent la période publiée", () => {
    const mois = {
      debutLe: "2026-12-01",
      finLe: "2026-12-31",
      paiementJusquAu: "2027-03-31",
      entrantsDepuis: "2026-12-01",
      entrantsJusquAu: "2027-01-31",
      reserveApresId: null,
      reserveApres: null,
    };
    expect(fenetreIndividuelle(mois, "2026-12-15")).toEqual({
      debutLe: "2026-12-01",
      finLe: "2027-01-31",
      paiementJusquAu: "2027-03-31",
    });
    for (const s of ["2026-11-30", "2027-01-02", null])
      expect(fenetreIndividuelle(mois, s)?.finLe).toBe("2026-12-31");
    expect(derniereFenetre(mois).finLe).toBe("2027-01-31");
  });

  it("une fenêtre acquise ne rétrécit jamais", () => {
    const a = { debutLe: "2027-03-01", finLe: "2027-06-09", paiementJusquAu: "2027-07-24" };
    const b = { debutLe: "2027-03-05", finLe: "2027-05-01", paiementJusquAu: "2027-06-15" };
    expect(reunirFenetres(a, b)).toEqual(a);
    expect(reunirFenetres(null, b)).toEqual(b);
  });
});

describe("R52 : le constat, la validation et la reprise lisent la même fenêtre", () => {
  it("crée après la fin de SA fenêtre, avant la fin du challenge, et l'écrit sur la prime", async () => {
    h.e.apporteurs = [fiche(A1, "2027-01-10"), fiche(A2, "2027-05-01")];
    vente(A1, "2027-04-10");
    vente(A2, "2027-05-10");
    expect(await constaterChallenges(new Date("2027-06-01T08:00:00Z"))).toBe(0);
    expect(await constaterChallenges(new Date("2027-07-01T08:00:00Z"))).toBe(1);
    const p = h.e.primes[0]!;
    expect(p["apporteurId"]).toBe(A1);
    expect(fenetreDeLaPrime(p as never)).toEqual({
      debutLe: "2027-03-01",
      finLe: "2027-06-09",
      paiementJusquAu: "2027-07-24",
    });
    expect(await constaterChallenges(new Date("2027-09-01T08:00:00Z"))).toBe(1);
  });

  it("une vente hors de sa fenêtre ne compte pas, même dans la période du challenge", async () => {
    h.e.apporteurs = [fiche(A1, "2027-01-10")];
    vente(A1, "2027-06-20");
    expect(await constaterChallenges(new Date("2027-09-01T08:00:00Z"))).toBe(0);
  });

  it("jamais contresigné : aucune prime", async () => {
    h.e.apporteurs = [fiche(A1, null)];
    vente(A1, "2027-04-10");
    expect(await constaterChallenges(new Date("2027-07-01T08:00:00Z"))).toBe(0);
  });

  it("le recompte au clic voit la même fenêtre, même si la contresignature a été corrigée", async () => {
    h.e.apporteurs = [fiche(A1, "2027-01-10")];
    vente(A1, "2027-03-02");
    await constaterChallenges(new Date("2027-07-01T08:00:00Z"));
    const enregistree = fenetreDeLaPrime(h.e.primes[0] as never);
    h.e.apporteurs = [fiche(A1, "2027-03-20")];
    const c = h.e.challenges[0] as never;
    expect(
      (await recompterPrime({ ...(c as object), fenetreEnregistree: enregistree } as never, A1))
        .nbJournees,
    ).toBe(1);
    expect((await recompterPrime(c, A1)).nbJournees).toBe(0);
    await constaterChallenges(new Date("2027-07-02T08:00:00Z"));
    expect(h.e.primes[0]!["statut"]).toBe("a_valider");
  });

  it("réglage éteint : un challenge à niveaux n'est pas constaté", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    h.e.apporteurs = [fiche(A1, "2027-01-10")];
    vente(A1, "2027-06-20");
    expect(await constaterChallenges(new Date("2028-01-02T08:00:00Z"))).toBe(0);
    expect(h.e.primes).toEqual([]);
  });

  it("réglage éteint : la durée n'est pas lue, le constat attend la fin du challenge", async () => {
    h.e.challenges = [challenge({ ...DEMARRAGE, niveau: null })];
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    h.e.apporteurs = [fiche(A1, "2027-01-10")];
    vente(A1, "2027-06-20");
    expect(await constaterChallenges(new Date("2027-07-01T08:00:00Z"))).toBe(0);
    expect(await constaterChallenges(new Date("2028-01-02T08:00:00Z"))).toBe(1);
    expect(h.e.primes[0]).not.toHaveProperty("fenetreDebutLe");
  });
});
