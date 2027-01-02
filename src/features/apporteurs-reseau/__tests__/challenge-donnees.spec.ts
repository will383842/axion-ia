// Challenges d'apporteurs : la couche données est le SEUL endroit où la règle est figée (pas de
// déclencheur SQL). Prisma est bouchonné et enregistre les arguments. Données FICTIVES.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ligne: null as Record<string, unknown> | null,
  paliers: [] as Array<Record<string, unknown>>,
  publies: [] as Array<{
    niveau?: string | null;
    statut?: string;
    publieAt?: Date | null;
    archiveAt?: Date | null;
    debutLe: Date;
    finLe: Date;
    reglement?: string;
  }>,
  count: 1,
  updateMany: vi.fn(),
  findMany: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      updateMany: h.updateMany,
      findFirst: h.findFirst,
      findMany: h.findMany,
      findUnique: h.findUnique,
    },
    challengePalier: { findMany: async () => h.paliers, count: async () => 0 },
    $transaction: h.transaction,
  },
}));

import {
  lireChallengeDuMois,
  lireAfficheChallenge,
  lireAnnonceChallenge,
  lireEncartChallenge,
  lireReglementChallenge,
  listerReglementsPasses,
  modifierBrouillon,
  publierChallenge,
  archiverChallenge,
  deciderAnnonce,
} from "../challenge-donnees";
import { empreinteChallenge } from "../challenge-regles";

const MAJ = new Date("2026-11-20T10:00:00.000Z");
const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const j = (s: string) => new Date(`${s}T00:00:00.000Z`);
const OPTS = { aujourdhui: "2026-11-26", confirmeDejaCommence: false };
const brouillon = () => ({
  id: ID,
  titre: "Challenge de test",
  debutLe: j("2026-12-01"),
  finLe: j("2026-12-31"),
  paiementJusquAu: j("2027-01-15"),
  produit: "journee-ia",
  critere: "facturees_dans_la_periode",
  seuil: 10,
  primeHtCents: 200_000,
  version: null as number | null,
  niveau: null as string | null,
  reglement: "Rien n'est attendu de vous.",
  statut: "brouillon",
  majAt: MAJ,
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  h.ligne = brouillon();
  h.publies = [];
  h.paliers = [];
  h.count = 1;
  h.findUnique.mockImplementation(async () => h.ligne);
  h.findMany.mockImplementation(async () => h.publies);
  h.updateMany.mockImplementation(async () => ({ count: h.count }));
  h.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn({
      challengeApporteur: {
        findUnique: h.findUnique,
        findMany: h.findMany,
        updateMany: h.updateMany,
      },
      challengePalier: { count: async () => h.paliers.length, findMany: async () => h.paliers },
      challengeHistorique: { create: async () => undefined },
    }),
  );
});

describe("modification : brouillon seulement", () => {
  it("le filtre de l'update porte statut « brouillon »", async () => {
    await modifierBrouillon(
      ID,
      {
        titre: "T",
        debutLe: "2026-12-01",
        finLe: "2026-12-31",
        paiementJusquAu: null,
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 1,
        primeHtCents: 100,
        reglement: "R",
      },
      "a1",
    );
    expect(h.updateMany.mock.calls[0]![0].where).toEqual({ id: ID, statut: "brouillon" });
  });
  it("aucune ligne touchée (plus un brouillon) : refus", async () => {
    h.count = 0;
    const r = await modifierBrouillon(ID, {} as never, "a1");
    expect(r).toMatchObject({ ok: false, code: "pas_brouillon" });
  });
});

describe("publication", () => {
  it("🔴 sans date limite de paiement : refus « sans_date_limite », rien n'est écrit", async () => {
    h.ligne = { ...brouillon(), paiementJusquAu: null };
    const r = await publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS);
    expect(r).toMatchObject({ ok: false, code: "sans_date_limite" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("🔴 annuel, réglage des niveaux éteint : refusé, rien n'est écrit", async () => {
    h.ligne = { ...brouillon(), niveau: "annuel" } as never;
    const r = await publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS);
    expect(r).toMatchObject({ ok: false, code: "paliers_eteints" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it.each(["demarrage", "cooptation"])(
    "🔴 %s, réglage éteint : refusé, rien n'est écrit",
    async (niveau) => {
      h.ligne = { ...brouillon(), niveau } as never;
      const r = await publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS);
      expect(r).toMatchObject({ ok: false, code: "niveau_pas_pret" });
      expect(h.updateMany).not.toHaveBeenCalled();
    },
  );
  it("avec une date limite : publié", async () => {
    expect(await publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS)).toEqual({ ok: true });
  });
  const AVEC = "Une Journée compte si son prix net facturé est d’au moins 700 € HT.";
  const REGLAGE = "APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS";
  const publier = () => publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS);
  it("un prix que le calcul ne sait pas lire : refus « prix_non_lu », rien n'est écrit", async () => {
    h.ligne = { ...brouillon(), reglement: "Son prix est d'au moins 700 € HT." };
    expect(await publier()).toMatchObject({ ok: false, code: "prix_non_lu" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("prime saisie différente de celle du règlement : le refus le dit (M8)", async () => {
    h.ligne = { ...brouillon(), reglement: "Une prime de 111 € HT est versée." };
    expect(await publier()).toMatchObject({ ok: false, code: "montant_prime" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it.each(["", "700", "80000"])(
    "réglage « %s » différent du montant écrit : refus, rien n'est écrit",
    async (v) => {
      vi.stubEnv(REGLAGE, v);
      h.ligne = { ...brouillon(), reglement: AVEC };
      expect(await publier()).toMatchObject({ ok: false, code: "prix_minimum_non_regle" });
      expect(h.updateMany).not.toHaveBeenCalled();
      vi.unstubAllEnvs();
    },
  );
  it("réglage égal au montant écrit : publié", async () => {
    vi.stubEnv(REGLAGE, "70000");
    h.ligne = { ...brouillon(), reglement: AVEC };
    expect(await publier()).toEqual({ ok: true });
    vi.unstubAllEnvs();
  });
  it.each([
    ["La prime est versée 30 jours après la remise de son rapport.", "rapport_non_lu"],
    ["Une Journée commandée par vous-même ne compte pas.", "auto_achat_non_lu"],
  ])("une clause que le contrôle ne sait pas lire : refus, rien n'est écrit", async (t, code) => {
    h.ligne = { ...brouillon(), reglement: t };
    expect(await publier()).toMatchObject({ ok: false, code });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("les deux clauses écrites comme attendu : publié", async () => {
    h.ligne = {
      ...brouillon(),
      reglement:
        "Une Journée commandée par vous ou par votre propre entreprise ne compte pas. La vérification attend 30 jours après la remise du rapport.",
    };
    expect(await publier()).toEqual({ ok: true });
  });
  it("un brouillon sans date limite s'enregistre toujours", async () => {
    const r = await modifierBrouillon(ID, { paiementJusquAu: null } as never, "a1");
    expect(r).toEqual({ ok: true });
  });
  it("réussit, filtre le brouillon, fige l'empreinte de la règle complète", async () => {
    const r = await publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS);
    expect(r).toEqual({ ok: true });
    const appel = h.updateMany.mock.calls[0]![0];
    expect(appel.where).toEqual({ id: ID, statut: "brouillon" });
    expect(appel.data.statut).toBe("publie");
    expect(appel.data.publiePar).toBe("adm-1");
    expect(appel.data.reglementSha256).toBe(
      empreinteChallenge({
        titre: "Challenge de test",
        debutLe: "2026-12-01",
        finLe: "2026-12-31",
        paiementJusquAu: "2027-01-15",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 10,
        primeHtCents: 200_000,
        reglement: "Rien n'est attendu de vous.",
      }),
    );
  });
  it("la transaction est sérialisable", async () => {
    await publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS);
    expect(h.transaction.mock.calls[0]![1]).toEqual({ isolationLevel: "Serializable" });
  });
  it("refuse si la version relue ne correspond pas", async () => {
    const r = await publierChallenge(ID, "adm-1", "2026-11-19T10:00:00.000Z", OPTS);
    expect(r).toMatchObject({ ok: false, code: "modifie" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("refuse ce qui n'est pas un brouillon", async () => {
    h.ligne = { ...brouillon(), statut: "publie" };
    expect(await publierChallenge(ID, "a", MAJ.toISOString(), OPTS)).toMatchObject({
      ok: false,
      code: "pas_publiable",
    });
    h.ligne = null;
    expect(await publierChallenge(ID, "a", MAJ.toISOString(), OPTS)).toMatchObject({ ok: false });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("le contrôle de chevauchement porte sur les publiés ET archivés, sans filtre produit", async () => {
    await publierChallenge(ID, "a", MAJ.toISOString(), OPTS);
    expect(h.findMany.mock.calls[0]![0].where).toEqual({
      statut: { in: ["publie", "archive"] },
      publieAt: { not: null },
    });
  });
  const PUB = new Date("2026-11-10T10:00:00.000Z");
  it("refuse si un archivé APRÈS son début chevauche", async () => {
    h.publies = [
      {
        statut: "archive",
        publieAt: PUB,
        archiveAt: new Date("2026-12-10T10:00:00.000Z"),
        debutLe: j("2026-12-01"),
        finLe: j("2026-12-31"),
      },
    ];
    expect(await publierChallenge(ID, "a", MAJ.toISOString(), OPTS)).toMatchObject({
      ok: false,
      code: "chevauche",
    });
  });
  it("accepte si l'archivé qui chevauche a été arrêté AVANT son début", async () => {
    h.publies = [
      {
        statut: "archive",
        publieAt: PUB,
        archiveAt: new Date("2026-11-20T10:00:00.000Z"),
        debutLe: j("2026-12-01"),
        finLe: j("2026-12-31"),
      },
    ];
    expect(await publierChallenge(ID, "a", MAJ.toISOString(), OPTS)).toEqual({ ok: true });
  });
  it("refuse un publié d'un AUTRE produit sur la même période (non-cumul)", async () => {
    h.publies = [
      {
        statut: "publie",
        publieAt: PUB,
        archiveAt: null,
        debutLe: j("2026-12-01"),
        finLe: j("2026-12-31"),
        produit: "autre-produit",
      } as never,
    ];
    expect(await publierChallenge(ID, "a", MAJ.toISOString(), OPTS)).toMatchObject({
      ok: false,
      code: "chevauche",
    });
  });
  it.each([
    ["recouvre le début (borne incluse)", "2026-11-01", "2026-12-01"],
    ["recouvre la fin (borne incluse)", "2026-12-31", "2027-01-31"],
    ["inclus dedans", "2026-12-10", "2026-12-20"],
    ["englobant", "2026-11-01", "2027-01-31"],
  ])("refuse si un publié %s", async (_n, debut, fin) => {
    h.publies = [{ statut: "publie", publieAt: PUB, debutLe: j(debut), finLe: j(fin) }];
    const r = await publierChallenge(ID, "a", MAJ.toISOString(), OPTS);
    expect(r).toMatchObject({ ok: false, code: "chevauche" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it.each([
    ["finit la veille", "2026-11-01", "2026-11-30"],
    ["commence le lendemain", "2027-01-01", "2027-01-31"],
  ])("accepte un publié qui %s", async (_n, debut, fin) => {
    h.publies = [{ statut: "publie", publieAt: PUB, debutLe: j(debut), finLe: j(fin) }];
    expect(await publierChallenge(ID, "a", MAJ.toISOString(), OPTS)).toEqual({ ok: true });
  });
  it("refus si l'update ne touche aucune ligne (course)", async () => {
    h.count = 0;
    expect(await publierChallenge(ID, "a", MAJ.toISOString(), OPTS)).toMatchObject({
      ok: false,
      code: "modifie",
    });
  });
  it("refuse une période terminée, même avec la case cochée", async () => {
    const r = await publierChallenge(ID, "a", MAJ.toISOString(), {
      aujourdhui: "2027-01-01",
      confirmeDejaCommence: true,
    });
    expect(r).toMatchObject({ ok: false, code: "termine" });
  });
  it("le dernier jour est encore publiable (borne incluse)", async () => {
    const r = await publierChallenge(ID, "a", MAJ.toISOString(), {
      aujourdhui: "2026-12-31",
      confirmeDejaCommence: true,
    });
    expect(r).toEqual({ ok: true });
  });
  it("période commencée : exige la case, revérifiée ici", async () => {
    const commence = { aujourdhui: "2026-12-10", confirmeDejaCommence: false };
    expect(await publierChallenge(ID, "a", MAJ.toISOString(), commence)).toMatchObject({
      ok: false,
      code: "deja_commence",
    });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(
      await publierChallenge(ID, "a", MAJ.toISOString(), {
        ...commence,
        confirmeDejaCommence: true,
      }),
    ).toEqual({ ok: true });
  });
  it("le premier jour lui-même n'est pas « déjà commencé »", async () => {
    expect(
      await publierChallenge(ID, "a", MAJ.toISOString(), {
        aujourdhui: "2026-12-01",
        confirmeDejaCommence: false,
      }),
    ).toEqual({ ok: true });
  });
});

// Montants INVENTÉS.
describe("publication : la demande d'accord se lit dans le texte (lot 5-E1)", () => {
  const PHRASE = "Vous acceptez ce règlement dans votre espace avant le versement d’une prime.";
  const publier = () => publierChallenge(ID, "a", MAJ.toISOString(), OPTS);
  const ecrit = () => h.updateMany.mock.calls[0]![0].data as Record<string, unknown>;
  beforeEach(() => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  });
  afterEach(() => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
  });

  it("phrase connue : publié, et la demande est écrite avec l'empreinte", async () => {
    h.ligne = { ...brouillon(), reglement: PHRASE };
    expect(await publier()).toEqual({ ok: true });
    expect(ecrit()).toMatchObject({ acceptationRequise: true });
    expect(ecrit()["reglementSha256"]).toEqual(expect.any(String));
  });

  it("sans demande : la colonne n'est pas touchée ; un « oui » resté là repasse à « non »", async () => {
    expect(await publier()).toEqual({ ok: true });
    expect(ecrit()).not.toHaveProperty("acceptationRequise");
    h.updateMany.mockClear();
    h.ligne = { ...brouillon(), acceptationRequise: true };
    expect(await publier()).toEqual({ ok: true });
    expect(ecrit()).toMatchObject({ acceptationRequise: false });
  });

  it("acceptation écrite autrement : refus « accord_non_lu », rien n'est écrit", async () => {
    h.ligne = { ...brouillon(), reglement: "Vous devez accepter le règlement." };
    expect(await publier()).toMatchObject({ ok: false, code: "accord_non_lu" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it.each(["APPORTEUR_CHALLENGES_PALIERS_ENABLED", "APPORTEUR_CHALLENGES_ESPACE_ENABLED"])(
    "accord demandé mais %s éteint : refus « accord_eteint »",
    async (cle) => {
      delete process.env[cle];
      h.ligne = { ...brouillon(), reglement: PHRASE };
      expect(await publier()).toMatchObject({ ok: false, code: "accord_eteint" });
      expect(h.updateMany).not.toHaveBeenCalled();
    },
  );

  it("l'encart lit la demande : l'affiche ne dira pas « aucune inscription »", async () => {
    const ligne = {
      ...brouillon(),
      statut: "publie",
      reglement: PHRASE,
      publieAt: new Date("2026-11-21T10:00:00Z"),
      archiveAt: null,
    };
    h.findFirst.mockResolvedValue(ligne);
    // Niveaux allumés : l'encart lit tous les challenges en cours (`findMany`).
    h.publies = [ligne];
    expect(await lireEncartChallenge("2026-12-10", null)).toMatchObject({
      acceptationRequise: true,
    });
    expect(await lireAnnonceChallenge("2026-11-25", null)).toMatchObject({
      acceptationRequise: true,
    });
    expect(await lireAfficheChallenge(ID, "2026-12-10")).toMatchObject({
      acceptationRequise: true,
    });
    h.findFirst.mockResolvedValue({ ...ligne, reglement: "Sans inscription." });
    h.publies = [{ ...ligne, reglement: "Sans inscription." }];
    expect(await lireEncartChallenge("2026-12-10", null)).not.toHaveProperty("acceptationRequise");
    h.findFirst.mockReset();
  });
});

describe("publication d'un challenge à plusieurs niveaux", () => {
  const REGLEMENT =
    "Le montant dépend du nombre de Journées : 111 € HT en tout, 333 € HT en tout, 777 € HT en tout.";
  const publier = () => publierChallenge(ID, "a", MAJ.toISOString(), OPTS);
  const marche = (rang: number, seuilJournees: number, montantHtCents: number) => ({
    challengeId: ID,
    versionReglement: 1,
    rang,
    seuilJournees,
    montantHtCents,
  });
  const publie = (niveau: string | null) => ({
    statut: "publie",
    publieAt: MAJ,
    debutLe: j("2026-12-10"),
    finLe: j("2026-12-20"),
    niveau,
  });
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    h.ligne = {
      ...brouillon(),
      seuil: 2,
      primeHtCents: 11_100,
      niveau: "mensuel",
      version: 1,
      reglement: REGLEMENT,
    };
    h.paliers = [marche(1, 2, 11_100), marche(2, 4, 33_300), marche(3, 7, 77_700)];
  });
  afterEach(() => vi.unstubAllEnvs());

  it("les trois montants sont donnés au contrôle du prix : publié", async () => {
    expect(await publier()).toEqual({ ok: true });
  });
  it.each([
    ["son produit", { produit: "formation" }],
    ["sa liste de produits", { produitsEligibles: ["journee-ia", "formation"] }],
    ["une liste illisible", { produitsEligibles: "journee-ia" }],
    ["une liste vide", { produitsEligibles: [] }],
  ])("une formation dans %s : refus, rien n'est écrit", async (_nom, ajout) => {
    h.ligne = { ...h.ligne, ...ajout };
    expect(await publier()).toMatchObject({ ok: false, code: "formation" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("l'empreinte figée porte les trois niveaux", async () => {
    await publier();
    const { reglementSha256 } = h.updateMany.mock.calls[0]![0].data;
    const regle = {
      titre: "Challenge de test",
      debutLe: "2026-12-01",
      finLe: "2026-12-31",
      paiementJusquAu: "2027-01-15",
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: 2,
      primeHtCents: 11_100,
      reglement: REGLEMENT,
    };
    const niveaux = [
      { marche: 1, seuil: 2, montantHtCents: 11_100 },
      { marche: 2, seuil: 4, montantHtCents: 33_300 },
      { marche: 3, seuil: 7, montantHtCents: 77_700 },
    ];
    expect(reglementSha256).toBe(empreinteChallenge(regle, niveaux));
    expect(reglementSha256).not.toBe(empreinteChallenge(regle));
  });
  it("un montant du règlement qui n'est celui d'aucun niveau : refus", async () => {
    h.ligne = { ...h.ligne, reglement: `${REGLEMENT} Puis 222 € HT.` };
    expect(await publier()).toMatchObject({ ok: false, code: "prix_non_lu" });
  });
  it("niveaux éteints : refus, il ne paierait que le premier", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    expect(await publier()).toMatchObject({ ok: false, code: "paliers_eteints" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it.each([
    ["aucun", []],
    ["le premier manque", [marche(2, 4, 33_300), marche(3, 7, 77_700)]],
    ["le premier diffère du challenge", [marche(1, 3, 11_100), marche(2, 4, 33_300)]],
  ])("niveaux illisibles (%s) : refus, rien n'est écrit", async (_n, paliers) => {
    h.paliers = paliers;
    expect(await publier()).toMatchObject({ ok: false, code: "paliers_non_lus" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("niveaux éteints, niveau posé sans aucun palier : refus, rien n'est écrit", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    h.paliers = [];
    expect(await publier()).toMatchObject({ ok: false, code: "paliers_non_lus" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("challenge à un seuil, d'avant les niveaux : publié comme avant", async () => {
    h.ligne = brouillon();
    h.paliers = [];
    expect(await publier()).toEqual({ ok: true });
  });
  it.each([
    ["temps_fort", { ok: true }],
    ["mensuel", { ok: false, code: "chevauche" }],
    [null, { ok: false, code: "chevauche" }],
  ])("chevauche un publié de niveau %s", async (niveau, attendu) => {
    h.publies = [publie(niveau)];
    expect(await publier()).toMatchObject(attendu);
  });
  it("niveaux éteints : tout chevauchement est refusé, comme avant", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    h.ligne = brouillon();
    h.paliers = [];
    h.publies = [publie("temps_fort")];
    expect(await publier()).toMatchObject({ ok: false, code: "chevauche" });
  });
});

describe("A5 : la publication décide de l'annonce", () => {
  it("avec annoncer : a_envoyer, l'auteur et l'instant de la publication, dans la MÊME écriture", async () => {
    await publierChallenge(ID, "adm-1", MAJ.toISOString(), { ...OPTS, annoncer: true });
    const d = h.updateMany.mock.calls[0]![0].data;
    expect(d.annonceDecision).toBe("a_envoyer");
    expect(d.annonceDecideePar).toBe("adm-1");
    expect(d.annonceDecideeAt).toBeInstanceOf(Date);
    expect(d.annonceDecideeAt).toBe(d.publieAt);
  });
  it("sans annoncer (ou interrupteur éteint) : aucune décision n'est écrite", async () => {
    await publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS);
    const d = h.updateMany.mock.calls[0]![0].data;
    expect(Object.keys(d).filter((k) => k.startsWith("annonce"))).toEqual([]);
  });
});

describe("A6 : décider l'annonce d'un challenge déjà publié", () => {
  const publie = (o: Record<string, unknown> = {}) => ({
    id: ID,
    statut: "publie",
    annonceDecision: null,
    finLe: j("2026-12-31"),
    ...o,
  });
  it("écrit a_envoyer, avec garde atomique sur la décision vide", async () => {
    h.findUnique.mockResolvedValueOnce(publie());
    expect(await deciderAnnonce(ID, "adm-1", "2026-12-05")).toEqual({ ok: true });
    const a = h.updateMany.mock.calls[0]![0];
    expect(a.where).toEqual({ id: ID, statut: "publie", annonceDecision: null, suspenduLe: null });
    expect(a.data).toMatchObject({ annonceDecision: "a_envoyer", annonceDecideePar: "adm-1" });
    expect(a.data.annonceDecideeAt).toBeInstanceOf(Date);
  });
  it("décision déjà posée : refus, rien d'écrit", async () => {
    h.findUnique.mockResolvedValueOnce(publie({ annonceDecision: "envoyee" }));
    expect(await deciderAnnonce(ID, "adm-1", "2026-12-05")).toMatchObject({
      ok: false,
      code: "annonce_deja_decidee",
    });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("challenge terminé : refus, rien d'écrit", async () => {
    h.findUnique.mockResolvedValueOnce(publie());
    expect(await deciderAnnonce(ID, "adm-1", "2027-01-01")).toMatchObject({
      ok: false,
      code: "annonce_impossible",
    });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("brouillon, archivé ou inconnu : refus", async () => {
    for (const l of [publie({ statut: "brouillon" }), publie({ statut: "archive" }), null]) {
      h.findUnique.mockResolvedValueOnce(l);
      expect(await deciderAnnonce(ID, "a", "2026-12-05")).toMatchObject({ ok: false });
    }
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("double clic : la deuxième écriture ne touche rien, donc refus (une seule décision)", async () => {
    h.findUnique.mockResolvedValue(publie());
    h.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const [a, b] = await Promise.all([
      deciderAnnonce(ID, "adm-1", "2026-12-05"),
      deciderAnnonce(ID, "adm-1", "2026-12-05"),
    ]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
  });
});

describe("archivage et lectures", () => {
  it("archiver un challenge dont l'annonce est a_envoyer l'annule (annulee)", async () => {
    await archiverChallenge(ID, "a1");
    const b = h.updateMany.mock.calls[1]![0];
    expect(b.where).toEqual({ id: ID, annonceDecision: "a_envoyer" });
    expect(b.data).toEqual({ annonceDecision: "annulee" });
  });
  it("rien archivé : la décision n'est pas touchée", async () => {
    h.count = 0;
    await archiverChallenge(ID, "a1");
    expect(h.updateMany).toHaveBeenCalledTimes(1);
  });
  it("archive un publié seulement", async () => {
    await archiverChallenge(ID, "a1");
    const a = h.updateMany.mock.calls[0]![0];
    expect(a.where).toEqual({ id: ID, statut: "publie" });
    expect(a.data.statut).toBe("archive");
    expect(a.data.archiveAt).toBeInstanceOf(Date);
  });
  const ligne = (o: Record<string, unknown>) => ({
    titre: "T",
    reglement: "R",
    debutLe: j("2026-12-01"),
    finLe: j("2026-12-31"),
    statut: "publie",
    publieAt: new Date("2026-11-20T10:00:00.000Z"),
    archiveAt: null,
    ...o,
  });
  it("règlement : cherché PAR IDENTIFIANT, publié ou archivé, publication avérée", async () => {
    h.findFirst.mockResolvedValueOnce(ligne({}));
    const v = await lireReglementChallenge(ID, "2027-02-01");
    expect(v).toMatchObject({ titre: "T", reglement: "R", arreteLe: null });
    const a = h.findFirst.mock.calls[0]![0];
    expect(a.where.id).toBe(ID);
    expect(a.where.statut).toEqual({ in: ["publie", "archive"] });
    expect(a.where.publieAt).toEqual({ not: null });
    // Le premier jour n'est plus filtré par la requête : il est jugé en mémoire (P1).
    expect(a.where.debutLe).toBeUndefined();
    // plus aucun tri « le plus récent » : l'identifiant désigne le challenge
    expect(a.orderBy).toBeUndefined();
  });
  it("l'encart X donne le règlement X, même si un archivé a un début plus récent", async () => {
    const X = "11111111-1111-4111-8111-111111111111";
    const Y = "22222222-2222-4222-8222-222222222222";
    const base = [
      { id: X, ...ligne({ titre: "X publié", debutLe: j("2026-12-01") }) },
      {
        id: Y,
        ...ligne({
          titre: "Y archivé plus récent",
          debutLe: j("2027-01-01"),
          finLe: j("2027-01-31"),
          statut: "archive",
          archiveAt: new Date("2027-01-15T10:00:00.000Z"),
        }),
      },
    ];
    h.findFirst.mockImplementation(
      async (a: { where: { id: string } }) => base.find((l) => l.id === a.where.id) ?? null,
    );
    expect((await lireReglementChallenge(X, "2027-02-01"))?.titre).toBe("X publié");
    expect((await lireReglementChallenge(Y, "2027-02-01"))?.titre).toBe("Y archivé plus récent");
  });
  it("un archivé lisible porte la date d'arrêt (jour de Paris)", async () => {
    h.findFirst.mockResolvedValueOnce(
      ligne({ statut: "archive", archiveAt: new Date("2026-12-15T23:30:00.000Z") }),
    );
    expect((await lireReglementChallenge(ID, "2027-02-01"))?.arreteLe).toBe("2026-12-16");
  });
  it("un archivé le jour même de son début reste lisible (borne incluse)", async () => {
    h.findFirst.mockResolvedValueOnce(
      ligne({ statut: "archive", archiveAt: new Date("2026-12-01T09:00:00.000Z") }),
    );
    expect(await lireReglementChallenge(ID, "2027-02-01")).not.toBeNull();
  });
  it.each([
    [
      "archivé avant son début",
      { statut: "archive", archiveAt: new Date("2026-11-30T10:00:00.000Z") },
    ],
    ["archivé sans date d'archivage", { statut: "archive", archiveAt: null }],
    ["jamais publié", { publieAt: null }],
    ["brouillon", { statut: "brouillon" }],
  ])("%s : jamais lisible", async (_n, o) => {
    h.findFirst.mockResolvedValueOnce(ligne(o));
    expect(await lireReglementChallenge(ID, "2027-02-01")).toBeNull();
  });
  it("aucune ligne : null", async () => {
    h.findFirst.mockResolvedValueOnce(null);
    expect(await lireReglementChallenge(ID, "2027-02-01")).toBeNull();
  });
  it("liste des passés : tri, filtre, et seuls titre et période sortent", async () => {
    h.findMany.mockResolvedValueOnce([
      { id: "a", ...ligne({ titre: "Terminé", finLe: j("2026-12-31") }) },
      { id: "b", ...ligne({ titre: "En cours", finLe: j("2027-03-31") }) },
      {
        id: "c",
        ...ligne({
          titre: "Archivé ok",
          statut: "archive",
          archiveAt: new Date("2026-12-10T10:00:00Z"),
        }),
      },
      {
        id: "d",
        ...ligne({
          titre: "Archivé avant début",
          statut: "archive",
          archiveAt: new Date("2026-11-01T10:00:00Z"),
        }),
      },
    ]);
    const r = await listerReglementsPasses("2027-02-01", null);
    const a = h.findMany.mock.calls[0]![0];
    expect(a.where.statut).toEqual({ in: ["publie", "archive"] });
    expect(a.where.publieAt).toEqual({ not: null });
    // Le premier jour n'est plus filtré par la requête : il est jugé en mémoire (P1).
    expect(a.where.debutLe).toEqual({ lte: j("2027-02-01") });
    expect(a.orderBy).toEqual([{ debutLe: "desc" }, { publieAt: "desc" }]);
    expect(r.map((l) => l.titre)).toEqual(["Terminé", "Archivé ok"]);
    expect(Object.keys(r[0]!).sort()).toEqual(["debutLe", "finLe", "id", "titre"]);
  });
  it("encart : les publiés en cours seulement (jamais un archivé)", async () => {
    h.findFirst.mockResolvedValueOnce(null);
    expect(await lireEncartChallenge("2026-12-10", null)).toBeNull();
    expect(h.findFirst.mock.calls[0]![0].select.id).toBe(true);
    const w = h.findFirst.mock.calls[0]![0].where;
    expect(w.statut).toBe("publie");
    expect(w.debutLe).toEqual({ lte: j("2026-12-10") });
    expect(w.finLe).toEqual({ gte: j("2026-12-10") });
  });
  // Les bornes valent EXACTEMENT `deJour(aujourdhui)` : une mutation qui ignore le paramètre
  // (new Date()) est tuée par ces trois dates, dont les deux bornes inclusives.
  it.each([
    ["le premier jour (borne incluse)", "2026-12-01"],
    ["un jour courant", "2026-12-10"],
    ["le dernier jour (borne incluse)", "2026-12-31"],
  ])("challenge du mois : %s, bornes exactes de l'argument", async (_n, aujourdhui) => {
    h.findFirst.mockResolvedValueOnce(ligne({}));
    expect(await lireChallengeDuMois(aujourdhui)).toEqual({
      titre: "T",
      periode: "entre le 1er et le 31 décembre 2026",
      reglement: "R",
      premiersPas: null,
    });
    const w = h.findFirst.mock.calls[0]![0].where;
    expect(w.statut).toBe("publie");
    expect(w.debutLe).toEqual({ lte: j(aujourdhui) });
    expect(w.finLe).toEqual({ gte: j(aujourdhui) });
  });
});

describe("affiche : cartes figées avec la règle (B2)", () => {
  const REGLEMENT =
    "Rien n'est attendu de vous. Virement sous 30 jours. Une seule prime par apporteur.";
  const CARTES = {
    cartes: [
      { cle: "virement", params: { jours: 30, repere: "autofacture" } },
      { cle: "une-fois" },
    ],
  };
  const avecCartes = (extra: Record<string, unknown> = {}) => {
    h.ligne = { ...brouillon(), reglement: REGLEMENT, affiche: CARTES, ...extra };
  };

  it("modifier les cartes d'un challenge publié : refus pas_brouillon", async () => {
    h.count = 0;
    const r = await modifierBrouillon(
      ID,
      {
        titre: "T",
        debutLe: "2026-12-01",
        finLe: "2026-12-31",
        paiementJusquAu: null,
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 1,
        primeHtCents: 100,
        reglement: "R",
        affiche: { cartes: [{ cle: "une-fois" }] },
      },
      "a1",
    );
    expect(r).toMatchObject({ ok: false, code: "pas_brouillon" });
    expect(h.updateMany.mock.calls[0]![0].where).toEqual({ id: ID, statut: "brouillon" });
    expect(h.updateMany.mock.calls[0]![0].data.affiche).toEqual({
      cartes: [{ cle: "une-fois" }],
    });
  });
  it("sans carte, la colonne reçoit NULL SQL (Prisma.DbNull), jamais un JSON « null »", async () => {
    await modifierBrouillon(ID, { reglement: "R" } as never, "a1");
    const v = h.updateMany.mock.calls[0]![0].data.affiche;
    expect(v).not.toBeNull();
    expect(String(v)).toMatch(/DbNull/);
  });
  it("publication avec cartes sans la case : refus « cases », rien n'est écrit", async () => {
    avecCartes();
    const r = await publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS);
    expect(r).toMatchObject({ ok: false, code: "cases" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("publication avec cartes et la case : l'empreinte couvre les cartes", async () => {
    avecCartes();
    const r = await publierChallenge(ID, "adm-1", MAJ.toISOString(), {
      ...OPTS,
      confirmeAffiche: true,
    });
    expect(r).toEqual({ ok: true });
    expect(h.updateMany.mock.calls[0]![0].data.reglementSha256).toBe(
      empreinteChallenge({
        titre: "Challenge de test",
        debutLe: "2026-12-01",
        finLe: "2026-12-31",
        paiementJusquAu: "2027-01-15",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 10,
        primeHtCents: 200_000,
        reglement: REGLEMENT,
        affiche: CARTES as never,
      }),
    );
  });
  it("sans carte : la case n'est pas exigée et l'empreinte est celle d'aujourd'hui", async () => {
    h.ligne = { ...brouillon(), affiche: null };
    const r = await publierChallenge(ID, "adm-1", MAJ.toISOString(), OPTS);
    expect(r).toEqual({ ok: true });
  });
  it("🔴 le contrôle des cartes est rejoué dans la transaction : le règlement a pu changer", async () => {
    avecCartes({ reglement: "Rien n'est attendu de vous. Une seule prime." });
    const r = await publierChallenge(ID, "adm-1", MAJ.toISOString(), {
      ...OPTS,
      confirmeAffiche: true,
    });
    expect(r).toMatchObject({ ok: false, code: "affiche" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
});
