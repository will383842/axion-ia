// Lot 5-E2 (scénarios R10 et R10 bis) : « Premiers pas ». Montants et personnes INVENTÉS.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, A3, CH, challenge, commande, type Etat, neuf } from "./challenge-constat-faux";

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
vi.mock("../primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (l: Array<{ id: string }>) => new Map(l.map((a) => [a.id, "autofacture"])),
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: { code: string }) => {
    h.e.alertes.push(a.code);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { avancementChallenge } from "../challenge-avancement";
import { constaterChallenges } from "../challenge-constat";
import { etapeAccueilPremiersPas, etapeConstatFranchissement } from "../challenge-premiers-pas";
import { empreinteChallenge } from "../challenge-regles";

const d = (j: string) => new Date(`${j}T00:00:00Z`);
const MONTANTS = [1_000, 3_000, 4_500, 7_000];
const DEMARRAGE = {
  titre: "Premiers pas",
  niveau: "demarrage",
  typeLigne: "etapes_passees",
  debutLe: d("2027-03-01"),
  finLe: d("2027-12-31"),
  paiementJusquAu: d("2028-02-14"),
  dureeIndividuelleJours: 120,
  departAuPlusTotLe: d("2027-03-01"),
  publieAt: d("2027-03-01"),
  seuil: 1,
  primeHtCents: MONTANTS[0],
};
/** Le challenge tel que la publication le laisse : son empreinte porte ses niveaux. */
const publie = (o: Record<string, unknown> = {}) => {
  const c = challenge({ ...DEMARRAGE, ...o });
  const jour = (v: unknown) => (v as Date).toISOString().slice(0, 10);
  const regle = {
    ...c,
    debutLe: jour(c["debutLe"]),
    finLe: jour(c["finLe"]),
    paiementJusquAu: jour(c["paiementJusquAu"]),
    affiche: undefined,
  } as unknown as Parameters<typeof empreinteChallenge>[0];
  const niveaux = MONTANTS.map((montantHtCents, i) => ({
    marche: i + 1,
    seuil: i + 1,
    montantHtCents,
  }));
  return { ...c, reglementSha256: empreinteChallenge(regle, niveaux) };
};
const fiche = (id: string, signeLe: string) => ({
  id,
  siren: "123456789",
  nom: "Fictif",
  email: "fictif@exemple.test",
  noteInterne: null,
  signeParSocieteAt: new Date(`${signeLe}T10:00:00Z`),
  resilieAt: null,
});
const vente = (apporteurId: string, jour: string, payeLe: string | null = jour, journees = 1) =>
  commande(h.e, {
    apporteurId,
    journees,
    emiseAt: `${jour}T10:00:00Z`,
    payeLe: payeLe ? `${payeLe}T12:00:00Z` : null,
  });
const midi = (j: string) => new Date(`${j}T07:00:00Z`);
const franchir = (le: string) => etapeConstatFranchissement(midi(le));
/** L'ordre du passage quotidien : « constat-primes », puis « constat-franchissement ». */
const passage = async (le: string) => {
  await constaterChallenges(midi(le));
  await franchir(le);
};
const primeDe = (id: string) => h.e.primes.find((p) => p["apporteurId"] === id);

beforeEach(() => {
  Object.assign(h.e, neuf(), {
    challenges: [publie()],
    paliers: MONTANTS.map((montantHtCents, i) => ({
      challengeId: CH,
      versionReglement: 1,
      rang: i + 1,
      seuilJournees: i + 1,
      montantHtCents,
    })),
    versements: [],
    garanties: [],
    clients: [],
    apporteurs: [fiche(A1, "2027-03-01"), fiche(A2, "2027-03-10"), fiche(A3, "2026-12-15")],
  });
  vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("éteint", () => {
  it("les anciens réglages allumés, les niveaux éteints : aucune prime, aucune alerte", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    h.e.challenges = [publie({ dureeIndividuelleJours: null })];
    vente(A1, "2027-03-05");
    await etapeAccueilPremiersPas(midi("2027-03-06"));
    expect(await franchir("2027-03-06")).toBe(0);
    expect(h.e.primes).toEqual([]);
    expect(h.e.alertes).toEqual([]);
  });

  it("primes éteintes : rien", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "");
    vente(A1, "2027-03-05");
    expect(await franchir("2027-03-06")).toBe(0);
  });
});

describe("la prime naît au niveau atteint (R10)", () => {
  it("créée à l'encaissement, pendant la période ; rien avant le paiement ; une seule fois", async () => {
    const id = vente(A1, "2027-04-20", null);
    expect(await franchir("2027-04-21")).toBe(0);
    h.e.paiements.set(id, d("2027-04-22"));
    expect(await franchir("2027-04-23")).toBe(1);
    expect(await franchir("2027-04-24")).toBe(0);
    expect(primeDe(A1)).toMatchObject({
      statut: "a_valider",
      palierRang: 1,
      montantHtCents: MONTANTS[0],
      fenetreDebutLe: d("2027-03-01"),
      fenetreFinLe: d("2027-06-29"),
      fenetrePaiementJusquAu: d("2027-08-13"),
    });
  });

  it("de une à quatre Journées : le montant en tout monte, sur la même prime", async () => {
    for (const [i, jour] of ["2027-03-05", "2027-03-12", "2027-03-19", "2027-03-26"].entries()) {
      vente(A1, jour);
      await passage(jour);
      expect(h.e.primes).toHaveLength(1);
      expect(primeDe(A1)).toMatchObject({ palierRang: i + 1, montantHtCents: MONTANTS[i] });
    }
  });

  it("refusée par le recompte seul, puis de nouveau atteinte : rouverte", async () => {
    vente(A1, "2027-03-05");
    await franchir("2027-03-06");
    Object.assign(primeDe(A1)!, { statut: "refusee", motif: "recompte sous le seuil" });
    await franchir("2027-03-07");
    expect(primeDe(A1)!["statut"]).toBe("a_valider");
    Object.assign(primeDe(A1)!, { statut: "refusee", motif: "refus d'une personne" });
    await franchir("2027-03-08");
    expect(primeDe(A1)!["statut"]).toBe("refusee");
  });

  it("payée après la période, avant la date limite : créée par le constat ordinaire", async () => {
    vente(A1, "2027-06-20", "2027-07-15");
    await passage("2027-07-16");
    expect(h.e.primes).toHaveLength(1);
    expect(primeDe(A1)!["palierRang"]).toBe(1);
  });
});

describe("ce qui ne fait naître aucune prime", () => {
  it("un dossier d'essai", async () => {
    h.e.apporteurs = [{ ...fiche(A1, "2027-03-01"), noteInterne: "ESSAI recette fictif" }];
    vente(A1, "2027-03-05");
    expect(await franchir("2027-03-06")).toBe(0);
    expect(h.e.primes).toEqual([]);
  });

  it("des niveaux changés depuis la publication", async () => {
    h.e.paliers!.find((p) => p["rang"] === 2)!["montantHtCents"] = 4_000;
    vente(A1, "2027-03-05");
    expect(await franchir("2027-03-06")).toBe(0);
  });

  it("un passage après la fin de la période : c'est au constat ordinaire", async () => {
    vente(A1, "2027-06-29");
    expect(await franchir("2027-06-30")).toBe(0);
  });

  it("une vente d'après l'archivage", async () => {
    h.e.challenges = [publie({ statut: "archive", archiveAt: new Date("2027-03-15T10:00:00Z") })];
    vente(A1, "2027-03-15");
    vente(A2, "2027-03-16");
    await franchir("2027-03-15");
    await franchir("2027-03-16");
    expect(h.e.primes.map((p) => p["apporteurId"])).toEqual([A1]);
    expect(primeDe(A1)!["fenetreFinLe"]).toEqual(d("2027-03-15"));
  });

  it("un refus décidé par une personne, même avec le motif du recompte", async () => {
    vente(A1, "2027-03-05");
    await franchir("2027-03-06");
    const refus = { statut: "refusee", motif: "recompte sous le seuil", decideePar: "adm-1" };
    Object.assign(primeDe(A1)!, refus);
    await franchir("2027-03-07");
    expect(primeDe(A1)!["statut"]).toBe("refusee");
  });
});

describe("la période de chacun (R10 bis)", () => {
  it("une Journée du 29/06 compte, une du 30/06 ne compte pas", async () => {
    vente(A1, "2027-06-29");
    vente(A3, "2027-06-30");
    await passage("2027-06-29");
    await passage("2027-06-30");
    expect(h.e.primes.map((p) => p["apporteurId"])).toEqual([A1]);
  });

  it("signé avant le départ : du 01/03 au 29/06 ; signé après : sa signature", async () => {
    vente(A3, "2027-02-20");
    await passage("2027-03-02");
    expect(h.e.primes).toEqual([]);
    vente(A2, "2027-07-08");
    vente(A3, "2027-03-01");
    await passage("2027-07-08");
    expect(primeDe(A3)!["nbJournees"]).toBe(1);
    expect(primeDe(A2)).toMatchObject({
      fenetreDebutLe: d("2027-03-10"),
      fenetreFinLe: d("2027-07-08"),
    });
  });
});

describe("l'accueil", () => {
  it("un réglage incomplet est signalé à l'équipe, et rien n'est compté au fil de l'eau", async () => {
    h.e.challenges = [publie({ dureeIndividuelleJours: null })];
    vente(A1, "2027-03-05");
    await etapeAccueilPremiersPas(midi("2027-03-06"));
    expect(h.e.alertes).toEqual(["challenge_premiers_pas_reglage"]);
    expect(await franchir("2027-03-06")).toBe(0);
  });
});

describe("la ligne d'avancement", () => {
  const lire = (id: string, le: string) => avancementChallenge(id, CH, midi(le));

  it("sa période, sa marche dès le franchissement, et rien d'une autre personne", async () => {
    vente(A2, "2027-03-15");
    await passage("2027-03-16");
    const r = await lire(A2, "2027-03-16");
    if (r.etat !== "ok") throw new Error(r.etat);
    expect(r.ligne.periode).toMatchObject({
      debutLe: "2027-03-10",
      finLe: "2027-07-08",
      close: false,
    });
    expect(r.ligne.marches).toMatchObject([{ marche: 1, etat: "en_cours" }]);
    expect(r.ligne.totalEnregistreHtCents).toBe(MONTANTS[0]);
    const autre = await lire(A1, "2027-03-16");
    if (autre.etat !== "ok") throw new Error(autre.etat);
    expect(autre.ligne).toMatchObject({ marches: [], prime: null, releve: { nombre: 0 } });
  });

  // Jamais la date limite de tous : 35 jours (65 après le rapport), ou le 10 du mois qui suit.
  it.each([
    ["rapport plus tardif", "2027-03-01", "2027-04-06", "2027-03-30", "2027-06-03", "2027-05-10"],
    ["paiement plus tardif", "2027-03-01", "2027-04-30", "2027-03-20", "2027-06-04", "2027-05-10"],
    [
      "rapport du mois d'après",
      "2027-03-01",
      "2027-04-06",
      "2027-04-05",
      "2027-06-09",
      "2027-06-10",
    ],
    ["publié après", "2027-05-10", "2027-04-06", "2027-03-30", "2027-06-14", "2027-06-10"],
  ])("versée au plus tard : %s", async (_cas, publieLe, payeLe, rapportLe, enJours, auDix) => {
    const attente = "La prime attend 30 jours après la remise du rapport de chaque Journée.";
    const mensuel = `${attente} Chaque niveau est versé au plus tard le 10 du mois qui suit le paiement.`;
    for (const [reglement, attendu] of [
      [attente, enJours],
      [mensuel, auDix],
    ] as const) {
      h.e.primes = [];
      h.e.factures = [];
      h.e.challenges = [publie({ reglement, publieAt: d(publieLe) })];
      const id = vente(A1, "2027-03-20", payeLe);
      const devisId = h.e.factures.find((f) => f["id"] === id)!["devisId"];
      h.e.devis.find((x) => x["id"] === devisId)!["clientId"] = "client-1";
      h.e.clients = [{ id: "client-1", raisonSociale: "Client fictif" }];
      h.e.garanties = [
        {
          clientId: "client-1",
          devisId,
          factureId: null,
          auditMissionId: null,
          dateJournee: d("2027-03-19"),
          rapportRemisLe: d(rapportLe),
          demandeRecueLe: null,
          decision: null,
          archiveLe: null,
        },
      ];
      await passage("2027-05-11");
      const r = await lire(A1, "2027-05-11");
      if (r.etat !== "ok") throw new Error(r.etat);
      expect(r.ligne.marches[0]!.verseeAuPlusTard).toBe(attendu);
    }
  });

  it("prime créée à la main sur une vente hors période : comptée, comme à la validation", async () => {
    const factureId = vente(A1, "2027-02-10");
    const { numero } = h.e.factures.find((f) => f["id"] === factureId)!;
    h.e.primes.push({
      id: "prime-a-la-main",
      challengeId: CH,
      apporteurId: A1,
      statut: "a_valider",
      creeePar: "adm-1",
      palierRang: 1,
      montantHtCents: MONTANTS[0],
      preuves: [{ factureId, numero, jourFacture: "2027-02-10", journees: 1 }],
    });
    h.e.apporteurs = [fiche(A1, "2027-02-01")];
    const r = await lire(A1, "2027-03-16");
    if (r.etat !== "ok") throw new Error(r.etat);
    expect(r.ligne).toMatchObject({ releve: { nombre: 1 }, prime: { etat: "enregistree" } });
  });

  it("entrant d'un mois : ses Journées d'après la fin publiée sont dites, comme au constat", async () => {
    h.e.challenges = [
      publie({
        niveau: "mensuel",
        typeLigne: null,
        finLe: d("2027-03-31"),
        paiementJusquAu: d("2027-05-15"),
        dureeIndividuelleJours: null,
        departAuPlusTotLe: null,
        entrantsDepuis: d("2027-03-01"),
        entrantsJusquAu: d("2027-04-30"),
      }),
    ];
    vente(A2, "2027-04-10");
    await constaterChallenges(midi("2027-05-02"));
    expect(primeDe(A2)).toMatchObject({ statut: "a_valider", montantHtCents: MONTANTS[0] });
    const r = await lire(A2, "2027-05-02");
    if (r.etat !== "ok") throw new Error(r.etat);
    expect(r.ligne).toMatchObject({ releve: { nombre: 1 }, prime: { etat: "enregistree" } });
  });

  it("challenge archivé avant sa signature : absent", async () => {
    h.e.challenges = [publie({ statut: "archive", archiveAt: new Date("2027-03-05T10:00:00Z") })];
    expect(await lire(A2, "2027-03-16")).toEqual({ etat: "absent" });
  });

  it("avant le début de SA période : absent", async () => {
    expect(await lire(A2, "2027-03-09")).toEqual({ etat: "absent" });
  });
});

it("l'ordre du passage quotidien", () => {
  const source = readFileSync("src/features/apporteurs-reseau/passage-quotidien.ts", "utf8");
  const rang = (nom: string) => source.indexOf(`["${nom}", `);
  const noms = [
    "accueil-premiers-pas",
    "commissions",
    "constat-primes",
    "constat-franchissement",
    "primes-sur-facture",
    "autofacturation",
  ];
  expect(noms.map(rang).every((r) => r > 0)).toBe(true);
  expect([...noms].sort((a, b) => rang(a) - rang(b))).toEqual(noms);
});
