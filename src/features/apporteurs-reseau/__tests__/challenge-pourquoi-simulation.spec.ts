import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, commande, neuf, Etat } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({
  e: null as unknown as Etat,
  essais: [] as string[],
  signaler: vi.fn(),
  panne: false,
}));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) => {
    if (h.panne) throw new Error("panne");
    return new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null]));
  },
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("../signaler", () => ({ signalerErreurReseau: h.signaler }));
vi.mock("../dossiers-essai-lecture", () => ({
  idsDossiersEssai: async () => new Set(h.essais),
}));

import { prisma } from "@/lib/prisma";

import { constaterChallenges } from "../challenge-constat";
import {
  expliquerPrime,
  expliquerPrimePourApporteur,
  type ExplicationPrime,
} from "../challenge-pourquoi";
import {
  empreinteChallenge,
  MOTIF_REFUS_RECOMPTE,
  reglementExclutToutDecompte,
} from "../challenge-regles";
import { simulerChallenge } from "../challenge-simulation";

const APRES = new Date("2027-01-01T08:00:00Z"); // 1er janvier, Paris
const CONSOLE = "APPORTEUR_CHALLENGES_CONSOLE_ENABLED";
const PALIERS = "APPORTEUR_CHALLENGES_PALIERS_ENABLED";
// Un prix de client reconnaissable : il ne doit sortir d'aucun des deux objets.
const PRIX_CLIENT = 7_654_321;

beforeEach(() => {
  const v = neuf();
  h.e.challenges = v.challenges;
  h.e.commissions = [];
  h.e.factures = [];
  h.e.devis = [];
  h.e.paiements = new Map();
  h.e.primes = [];
  h.e.alertes = [];
  h.e.paliers = [];
  h.e.versements = [];
  h.e.origines = [];
  h.e.historique = [];
  h.e.refuserCreation = false;
  h.e.clients = [];
  h.e.apporteurs = [];
  h.essais = [];
  h.panne = false;
  h.signaler.mockClear();
  vi.stubEnv(CONSOLE, "true");
  vi.stubEnv(PALIERS, "true");
});

const idPrime = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;

/** Comme à la publication : l'empreinte porte la règle et ses niveaux. */
function sceller(): void {
  const c = h.e.challenges[0]!;
  if (c["version"] !== 1) return;
  const jour = (k: string) => (c[k] as Date | null)?.toISOString().slice(0, 10) ?? null;
  const regle = {
    ...c,
    debutLe: jour("debutLe"),
    finLe: jour("finLe"),
    paiementJusquAu: jour("paiementJusquAu"),
  };
  const paliers = h.e.paliers!.map((p) => ({
    marche: p["rang"] as number,
    seuil: p["seuilJournees"] as number,
    montantHtCents: p["montantHtCents"] as number,
  }));
  c["reglementSha256"] = empreinteChallenge(regle as never, paliers);
}

/** Le constat, puis des identifiants de prime au format de la base (le faux écrit « p1 »). */
async function constater(): Promise<void> {
  sceller();
  await constaterChallenges(APRES);
  h.e.primes.forEach((p, i) => {
    if (/^p\d+$/.test(p["id"] as string)) p["id"] = idPrime(i + 1);
  });
}

const challenge = () => h.e.challenges[0]!;
const idChallenge = () => challenge()["id"] as string;

async function expliquer(apporteurId: string): Promise<ExplicationPrime> {
  const prime = h.e.primes.find((p) => p["apporteurId"] === apporteurId)!;
  const r = await expliquerPrime(prime["id"] as string);
  if (!r.ok) throw new Error(r.code);
  return r.explication;
}

const lignes = async (quand = APRES) => {
  sceller();
  const r = await simulerChallenge(idChallenge(), quand);
  if (!r.ok) throw new Error(r.code);
  return r;
};

describe("réglages éteints", () => {
  it.each([CONSOLE, PALIERS])("sans %s : rien n'est lu ni rendu", async (nom) => {
    vi.stubEnv(nom, "false");
    expect(await simulerChallenge(idChallenge())).toEqual({ ok: false, code: "eteint" });
    expect(await expliquerPrime("x")).toEqual({ ok: false, code: "eteint" });
  });
});

describe("simulation « qui toucherait quoi » (R75)", () => {
  it("donne les mêmes montants que le constat, et n'écrit rien", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    commande(h.e, { apporteurId: A2, journees: 12 });
    const avant = JSON.stringify([h.e.primes, h.e.paliers, h.e.alertes]);
    const sim = await lignes();
    expect(JSON.stringify([h.e.primes, h.e.paliers, h.e.alertes])).toBe(avant);

    await constater();
    expect(h.e.primes).toHaveLength(sim.lignes.length);
    for (const l of sim.lignes) {
      const p = h.e.primes.find((x) => x["apporteurId"] === l.apporteurId)!;
      expect([p["nbJournees"], p["palierRang"], p["montantHtCents"]]).toEqual([
        l.nbJournees,
        l.palierRang,
        l.montantHtCents,
      ]);
    }
    expect(sim.totalHtCents).toBe(
      h.e.primes.reduce((n, p) => n + (p["montantHtCents"] as number), 0),
    );
  });

  it("un dossier d'essai et un compte sous le seuil n'y sont pas", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    commande(h.e, { apporteurId: A2, journees: 1 });
    h.essais = [A1];
    expect((await lignes()).lignes).toEqual([]);
  });

  it("une prime déjà décidée est montrée mais hors du total", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constater();
    h.e.primes[0]!["statut"] = "validee";
    const sim = await lignes();
    expect(sim.lignes[0]!.primeStatut).toBe("validee");
    expect(sim.totalHtCents).toBe(0);
  });
});

describe("« Pourquoi ce montant ? »", () => {
  it("Journées comptées de la photographie, écartées avec leur motif (R39)", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    const nonPayee = commande(h.e, { apporteurId: A1, journees: 1, payeLe: null });
    const axion = commande(h.e, { apporteurId: A1, journees: 1 });
    challenge()["reglement"] = "Une vente trouvée par Axion ne compte pas.";
    h.e.origines!.push({ factureId: axion, origine: "trouvee_par_axion", poseePar: "adm" });
    await constater();
    const x = await expliquer(A1);
    expect(x.comptees.map((c) => c.journees)).toEqual([10]);
    expect(x.comptees[0]!.origine).toMatchObject({
      origine: "trouvee_par_apporteur",
      confirmeeParUnePersonne: false,
    });
    const motifs = new Map(x.comparaison!.ecartees.map((e) => [e.factureId, e.motif]));
    expect(motifs.get(nonPayee)).toBe("pas_payee");
    expect(motifs.get(axion)).toBe("trouvee_par_axion");
    expect(x.comparaison!.ecart).toBe(false);
  });

  it("suspendu : une Journée payée après est écartée, avec son motif", async () => {
    commande(h.e, { apporteurId: A1, journees: 10, payeLe: "2026-12-10T10:00:00Z" });
    const apres = commande(h.e, { apporteurId: A1, journees: 2, payeLe: "2026-12-20T10:00:00Z" });
    challenge()["suspenduLe"] = new Date("2026-12-15T10:00:00Z");
    await constater();
    const x = await expliquer(A1);
    expect(x.comparaison).toMatchObject({ ecart: false, nbJourneesAujourdhui: 10 });
    expect(x.comparaison!.ecartees.map((e) => [e.factureId, e.motif])).toEqual([
      [apres, "apres_suspension"],
    ]);
  });

  it("la photographie ne change pas si l'origine est corrigée ensuite ; l'écart est signalé", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    challenge()["reglement"] = "Une vente trouvée par Axion ne compte pas.";
    await constater();
    h.e.origines!.push({ factureId: f, origine: "trouvee_par_axion", poseePar: "adm" });
    h.e.historique!.push({ objetType: "vente_origine", objetId: f, motif: "correction" });
    const x = await expliquer(A1);
    expect(x.comptees).toHaveLength(1);
    expect(x.comptees[0]!.origine.confirmeeParUnePersonne).toBe(true);
    expect(x.comparaison).toMatchObject({ ecart: true, nbJourneesAujourdhui: 0 });
  });

  it("deux apporteurs : aucun ne voit les ventes ni la prime de l'autre", async () => {
    const f1 = commande(h.e, { apporteurId: A1, journees: 10 });
    const f2 = commande(h.e, { apporteurId: A2, journees: 10 });
    const g2 = commande(h.e, { apporteurId: A2, journees: 1, payeLe: null });
    await constater();
    const x = await expliquer(A1);
    const rendu = JSON.stringify(x);
    expect(rendu).toContain(f1);
    for (const autre of [A2, `"${f2}"`, `"${g2}"`]) expect(rendu).not.toContain(autre);
    expect(await expliquerPrime(x.primeId, { apporteurId: A2 })).toEqual({
      ok: false,
      code: "inconnue",
    });
  });

  it("aucun prix de client dans les objets rendus", async () => {
    commande(h.e, { apporteurId: A1, journees: 10, montantHtCents: PRIX_CLIENT });
    commande(h.e, { apporteurId: A1, journees: 1, payeLe: null, montantHtCents: PRIX_CLIENT });
    await constater();
    const rendu = JSON.stringify([await expliquer(A1), await lignes()]);
    expect(rendu).not.toContain(String(PRIX_CLIENT));
    expect(rendu).not.toMatch(/netHtCents|netJournees|brutJournees|factureHtCents/);
  });
});

/** Trois niveaux : 2, 6 et 10 Journées. Montants inventés. */
function troisNiveaux(): void {
  Object.assign(challenge(), {
    version: 1,
    niveau: "mensuel",
    seuil: 2,
    primeHtCents: 11_100,
    critere: "facturees_dans_la_periode",
  });
  h.e.paliers = [
    [1, 2, 11_100],
    [2, 6, 33_300],
    [3, 10, 77_700],
  ].map(([rang, seuilJournees, montantHtCents]) => ({
    challengeId: idChallenge(),
    versionReglement: 1,
    rang,
    seuilJournees,
    montantHtCents,
  }));
}

/** Même personnes, mêmes nombres, mêmes montants que le constat. */
async function memeResultatQueLeConstat(): Promise<number> {
  const sim = await lignes();
  await constater();
  const deLaSim = sim.lignes.map((l) => [l.apporteurId, l.nbJournees, l.aValiderHtCents]);
  const duConstat = h.e.primes.map((p) => [p["apporteurId"], p["nbJournees"], p["montantHtCents"]]);
  expect(deLaSim).toEqual(duConstat.sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  return sim.totalHtCents;
}

/** La prime validée comme par la console : commission, et versement du premier niveau. */
function valider(): void {
  const p = h.e.primes[0]!;
  Object.assign(p, { statut: "validee", commissionId: "cp" });
  h.e.commissions.push({
    id: "cp",
    apporteurId: p["apporteurId"],
    factureId: p["id"],
    activite: "prime_challenge",
    parrainage: false,
    factureHtCents: 0,
    montantCents: p["montantHtCents"],
    statut: "versee",
  });
  h.e.versements!.push({
    id: "v1",
    primeId: p["id"],
    palierRang: p["palierRang"],
    montantHtCents: p["montantHtCents"],
    statut: "validee",
    commissionId: "cp",
    decideePar: "adm",
  });
}

describe("les conditions du règlement, comme au constat", () => {
  beforeEach(troisNiveaux);

  it("prix minimum, avoir partiel, propre entreprise, niveau haut", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "100000");
    challenge()["reglement"] =
      "Le prix net de chaque Journée est d'au moins 1 000 € HT. Une Journée commandée par vous ou votre entreprise ne compte pas.";
    commande(h.e, { apporteurId: A1, journees: 6 });
    const bas = commande(h.e, { apporteurId: A1, journees: 4, montantHtCents: 399_999 });
    const avoir = commande(h.e, { apporteurId: A1, journees: 1, avoirHtCents: 50_001 });
    const tout = commande(h.e, { apporteurId: A1, journees: 1, avoirHtCents: 150_000 });
    commande(h.e, { apporteurId: A2, journees: 10, montantHtCents: 1_000_000 });
    const propre = commande(h.e, { apporteurId: A1, journees: 4 });
    h.e.clients = [{ id: "cl", siren: "123456789" }];
    h.e.devis.at(-1)!["clientId"] = "cl";
    expect(await memeResultatQueLeConstat()).toBe(33_300 + 77_700);
    const motifs = new Map(
      (await expliquer(A1)).comparaison!.ecartees.map((e) => [e.factureId, e.motif]),
    );
    expect(motifs).toEqual(
      new Map([
        [bas, "prix_sous_minimum"],
        [avoir, "remboursee_en_partie"],
        [tout, "remboursee"],
        [propre, "auto_achat"],
      ]),
    );
  });

  it("niveaux changés depuis la publication : aucun chiffre, comme au constat", async () => {
    commande(h.e, { apporteurId: A1, journees: 6 });
    sceller();
    h.e.paliers![1]!["montantHtCents"] = 44_400;
    expect(await simulerChallenge(idChallenge(), APRES)).toEqual({ ok: false, code: "paliers" });
    await constaterChallenges(APRES);
    expect(h.e.primes).toEqual([]);
  });

  it("prix minimum copié sur le challenge : le réglage du serveur peut changer ensuite", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "120000");
    challenge()["reglement"] = "Le prix net de chaque Journée est d'au moins 1 000 € HT.";
    challenge()["prixNetMinimumCents"] = 100_000;
    commande(h.e, { apporteurId: A1, journees: 6 });
    expect(await memeResultatQueLeConstat()).toBe(33_300);
    expect((await expliquer(A1)).comparaison!.ecart).toBe(false);
  });

  it("formation cochée et apportée : comptée comme au constat, sans faux écart", async () => {
    challenge()["produitsEligibles"] = ["journee-ia", "formation"];
    commande(h.e, { apporteurId: A1, journees: 1 });
    for (let i = 0; i < 6; i += 1) {
      commande(h.e, { apporteurId: A1, journees: 1 });
      const devis = h.e.devis.at(-1)!;
      devis["journeeIa"] = false;
      devis["lignes"] = [{ offreCode: "formation-x", designation: "Formation", quantite: 1 }];
      // La dernière n'a pas d'origine écrite : le constat ne la compte pas.
      if (i < 5)
        h.e.origines!.push({
          factureId: h.e.factures.at(-1)!["id"],
          origine: "trouvee_par_apporteur",
        });
    }
    expect(await memeResultatQueLeConstat()).toBe(33_300);
    expect((await expliquer(A1)).comparaison).toMatchObject({
      nbJourneesAujourdhui: 6,
      ecart: false,
    });
  });

  it("liste des produits illisible : refus, comme au constat", async () => {
    challenge()["produitsEligibles"] = ["inconnu"];
    commande(h.e, { apporteurId: A1, journees: 3 });
    sceller();
    expect(await simulerChallenge(idChallenge(), APRES)).toEqual({ ok: false, code: "produits" });
    await constater();
    expect(h.e.primes).toEqual([]);
  });

  it("prime rétablie : l'avoir d'une commande mixte porte sur l'autre prestation", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "100000");
    challenge()["reglement"] = "Le prix net de chaque Journée est d'au moins 1 000 € HT.";
    commande(h.e, {
      apporteurId: A1,
      journees: 2,
      montantHtCents: 565_000,
      avoirHtCents: 265_000,
    });
    h.e.devis[0]!["lignes"] = [
      { offreCode: "journee-ia", designation: "J", quantite: 2, prixUnitaireHtCents: 150_000 },
      { offreCode: "formation", designation: "F", quantite: 1, prixUnitaireHtCents: 265_000 },
    ];
    // Sans la marque, le prorata ferait passer les Journées sous le prix minimum.
    expect((await lignes()).lignes).toEqual([]);
    h.e.primes = [
      {
        id: idPrime(1),
        apporteurId: A1,
        challengeId: idChallenge(),
        statut: "a_valider",
        nbJournees: 2,
        motif: "(rétablie)",
      },
    ];
    const sim = await lignes();
    expect(sim.lignes.map((l) => [l.nbJournees, l.aValiderHtCents])).toEqual([[2, 11_100]]);
    // L'explication relit la vente de la même façon : la Journée n'est pas dite « écartée ».
    expect((await expliquer(A1)).comparaison).toMatchObject({
      ecartees: [],
      nbJourneesAujourdhui: 2,
    });
  });

  it("commande passée sous contrat, facturée après sa fin : le complément reste dû", async () => {
    challenge()["reglement"] =
      "Votre contrat doit être en cours le jour où le client signe la commande.";
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    valider();
    h.e.apporteurs = [
      {
        id: A1,
        signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
        resilieAt: new Date("2026-12-05T10:00:00Z"),
      },
    ];
    commande(h.e, { apporteurId: A1, journees: 4 });
    for (const f of h.e.factures) f["devis"] = { acceptedAt: new Date("2026-12-02T10:00:00Z") };
    expect((await lignes()).totalHtCents).toBe(22_200);
    await constater();
    expect(h.e.versements!.at(-1)).toMatchObject({ statut: "a_valider", montantHtCents: 22_200 });
  });

  it("brouillon écarté, jamais publié : le constat ne le lit pas", async () => {
    Object.assign(challenge(), {
      statut: "archive",
      archiveAt: new Date("2026-12-12T10:00:00Z"),
      publieAt: null,
    });
    commande(h.e, { apporteurId: A1, journees: 2 });
    expect((await lignes()).creation).toBe("non_publie");
  });

  it("challenge archivé : les Journées d'après l'archivage ne comptent pas", async () => {
    Object.assign(challenge(), { statut: "archive", archiveAt: new Date("2026-12-12T10:00:00Z") });
    commande(h.e, { apporteurId: A1, journees: 2 });
    commande(h.e, { apporteurId: A1, journees: 8, emiseAt: "2026-12-15T10:00:00Z" });
    expect(await memeResultatQueLeConstat()).toBe(11_100);
  });

  it("prime validée, puis niveau plus haut : seule la différence est à valider", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    valider();
    h.e.apporteurs = [
      { id: A1, signeParSocieteAt: new Date("2026-01-02T10:00:00Z"), resilieAt: null },
    ];
    const f = commande(h.e, { apporteurId: A1, journees: 4 });
    expect((await lignes()).totalHtCents).toBe(22_200);
    await constater();
    expect(h.e.versements!.at(-1)).toMatchObject({ statut: "a_valider", montantHtCents: 22_200 });
    const c = (await expliquer(A1)).comparaison!;
    expect(c.nouvelles.map((n) => [n.factureId, n.journees])).toEqual([[f, 4]]);
    // Contrat fini avant : aucun complément.
    h.e.apporteurs[0]!["resilieAt"] = new Date("2026-12-02T10:00:00Z");
    expect((await lignes()).totalHtCents).toBe(0);
  });

  it("dit si le constat créerait une prime à cette date", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    const a = async (d: string) => {
      const r = await lignes(new Date(d));
      return [r.creation, r.totalHtCents];
    };
    expect(await a("2026-12-20T08:00:00Z")).toEqual(["periode_en_cours", 11_100]);
    expect(await a("2027-09-01T08:00:00Z")).toEqual(["fermee", 0]);
    challenge()["paiementJusquAu"] = null;
    expect(await a("2027-01-01T08:00:00Z")).toEqual(["sans_date_limite", 0]);
    challenge()["statut"] = "brouillon";
    expect((await a("2027-01-01T08:00:00Z"))[0]).toBe("non_publie");
  });

  it("une prime du même niveau couvre déjà la période : celle-ci ne se créerait pas", async () => {
    const autre = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a11";
    h.e.challenges.push({ ...challenge(), id: autre });
    commande(h.e, { apporteurId: A1, journees: 2 });
    h.e.primes = [{ id: "px", apporteurId: A1, challengeId: autre, statut: "a_valider" }];
    const r = await lignes();
    expect([r.totalHtCents, r.lignes[0]!.autrePrimeSurLaPeriode]).toEqual([0, true]);
    h.e.challenges[1]!["niveau"] = "temps_fort";
    expect((await lignes()).totalHtCents).toBe(11_100);
  });

  it("vente remboursée dont la commission est annulée : montrée ; preuve ancienne : aucun faux écart", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    const g = commande(h.e, { apporteurId: A1, journees: 1, statut: "annulee" });
    await constater();
    const p = h.e.primes[0]!;
    p["preuves"] = (p["preuves"] as Array<Record<string, unknown>>).map((x) => ({
      ...x,
      factureCleId: undefined,
    }));
    const c = (await expliquer(A1)).comparaison!;
    expect(c.ecartees.map((e) => [e.factureId, e.motif])).toEqual([[g, "commission_annulee"]]);
    expect(c.ecart).toBe(false);
  });

  it("règlement changé depuis : la prime garde les niveaux de SA version", async () => {
    commande(h.e, { apporteurId: A1, journees: 6 });
    await constater();
    Object.assign(challenge(), {
      version: 2,
      seuil: 1,
      primeHtCents: 5_500,
      reglementSha256: "b".repeat(64),
    });
    const x = await expliquer(A1);
    expect(x.palier).toEqual({ marche: 2, seuil: 6, montantHtCents: 33_300 });
    // L'empreinte portée par la prime, jamais celle de la version 2.
    expect(x.regle).toMatchObject({
      version: 1,
      empreinte: h.e.primes[0]!["empreinteReglement"],
      publieLe: null,
    });
    expect(x.regle.empreinte).not.toBe("b".repeat(64));
    // Le règlement qui fonde la prime n'est plus lisible : ni nombre pour l'apporteur, ni faux motif.
    expect([x.decompteInterdit, x.comparaison]).toEqual([true, null]);
  });
});

const primeDe = (apporteurId: string) => h.e.primes.find((p) => p["apporteurId"] === apporteurId)!;

async function espace(apporteurId: string) {
  const r = await expliquerPrimePourApporteur(primeDe(apporteurId)["id"] as string, apporteurId);
  if (!r.ok) throw new Error(r.code);
  return r.explication;
}

describe("espace de l'apporteur", () => {
  const INCONNUE = { ok: false, code: "inconnue" };

  beforeEach(async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constater();
  });

  it("identifiant absent ou vide : « inconnue », jamais la prime de quelqu'un", async () => {
    Object.assign(primeDe(A1), { statut: "validee" });
    const id = primeDe(A1)["id"] as string;
    for (const qui of [undefined, "", "abc", A2])
      expect(await expliquerPrimePourApporteur(id, qui as string)).toEqual(INCONNUE);
    expect(await expliquerPrime(id, { apporteurId: undefined as unknown as string })).toEqual(
      INCONNUE,
    );
  });

  it.each(["a_valider", "refusee", "reprise"])("statut %s : pas montré", async (statut) => {
    primeDe(A1)["statut"] = statut;
    expect(await expliquerPrimePourApporteur(primeDe(A1)["id"] as string, A1)).toEqual(INCONNUE);
  });

  it.each(["validee", "a_reprendre"])("statut %s : montré, sans décision ni auteur", async (st) => {
    Object.assign(primeDe(A1), { statut: st, decideePar: "admin-42", motif: "motif libre saisi" });
    h.e.versements!.push({
      id: "v9",
      primeId: primeDe(A1)["id"],
      palierRang: 2,
      montantHtCents: 100,
      statut: "refusee",
      decideePar: "admin-42",
    });
    h.e.origines!.push({
      factureId: h.e.factures[0]!["id"],
      origine: "trouvee_par_apporteur",
      poseePar: "admin-43",
    });
    const x = await espace(A1);
    expect(x.nbJournees).toBe(10);
    expect(x.comptees).toHaveLength(1);
    expect(x.versements).toEqual([]);
    const rendu = JSON.stringify(x);
    for (const interdit of ["admin-42", "admin-43", "motif libre", "decision", "poseePar", A1])
      expect(rendu).not.toContain(interdit);
  });

  it("règlement « aucun décompte » : aucun nombre de Journées", async () => {
    primeDe(A1)["statut"] = "validee";
    challenge()["reglement"] = "Axion-IA.com ne vous communique aucun\ndécompte de votre activité.";
    const x = await espace(A1);
    expect(x.comptees).toBeUndefined();
    expect(x.comparaison).toBeUndefined();
    expect(x.nbJournees).toBeUndefined();
    expect(x.palier).toEqual({ marche: 1, montantHtCents: expect.any(Number) });
    expect(JSON.stringify(x)).not.toMatch(/journees|seuil/i);
    expect((await expliquer(A1)).decompteInterdit).toBe(true);
  });

  it("identifiants mal formés : « inconnue / inconnu », sans lire la base", async () => {
    const lectures = [
      vi.spyOn(prisma.challengePrime, "findUnique"),
      vi.spyOn(prisma.challengeApporteur, "findUnique"),
    ];
    expect(await expliquerPrime("abc")).toEqual(INCONNUE);
    expect(await expliquerPrime("")).toEqual(INCONNUE);
    expect(await simulerChallenge("abc")).toEqual({ ok: false, code: "inconnu" });
    for (const l of lectures) expect(l).not.toHaveBeenCalled();
  });
});

describe("ventes écartées : ce qu'on montre et ce qu'on tait", () => {
  it("la vente non reconnue d'un autre apporteur n'apparaît pas", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    commande(h.e, { apporteurId: A2, journees: 10 });
    const g1 = commande(h.e, { apporteurId: A1, journees: 1, journeeIa: false });
    const g2 = commande(h.e, { apporteurId: A2, journees: 1, journeeIa: false });
    await constater();
    const x = await expliquer(A1);
    expect(x.comparaison!.ecartees.map((e) => [e.factureId, e.motif])).toEqual([
      [g1, "case_non_cochee"],
    ]);
    const rendu = JSON.stringify(x);
    expect(rendu).not.toContain(g2);
    expect(rendu).not.toContain(h.e.factures.find((f) => f["id"] === g2)!["numero"] as string);
  });

  it("payée trop tard : le motif le dit ; à plus de 31 jours de la période : absente", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    const tard = commande(h.e, { apporteurId: A1, journees: 1, payeLe: "2027-08-01T10:00:00Z" });
    const loin = commande(h.e, { apporteurId: A1, journees: 1, emiseAt: "2026-09-01T10:00:00Z" });
    await constater();
    const ecartees = (await expliquer(A1)).comparaison!.ecartees;
    expect(ecartees.map((e) => [e.factureId, e.motif])).toEqual([[tard, "payee_trop_tard"]]);
    expect(ecartees[0]!.etaitComptee).toBe(false);
    expect(JSON.stringify(ecartees)).not.toContain(loin);
  });

  it("commission retenue après le constat : la Journée reste expliquée", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    await constater();
    h.e.commissions.find((c) => c["factureId"] === f)!["statut"] = "retenue";
    const c = (await expliquer(A1)).comparaison!;
    expect(c.ecartees.map((e) => [e.factureId, e.motif])).toEqual([[f, "commission_annulee"]]);
    // Comptée au constat, plus aujourd'hui : l'espace ne la range pas avec les jamais comptées.
    expect(c.ecartees[0]!.etaitComptee).toBe(true);
  });

  it("commande en deux factures, annulée après le constat : même jour qu'à l'époque, vrai motif", async () => {
    const acompte = commande(h.e, { apporteurId: A1, journees: 10 });
    const f = h.e.factures.find((x) => x["id"] === acompte)!;
    const solde = `${acompte.slice(0, -4)}5e85`;
    h.e.factures.push({
      ...f,
      id: solde,
      numero: "SOLDE",
      emiseAt: new Date("2027-01-10T10:00:00Z"),
    });
    const c = h.e.commissions.find((x) => x["factureId"] === acompte)!;
    c["factureId"] = solde;
    h.e.paiements.set(solde, new Date("2027-01-12T10:00:00Z"));
    await constater();
    const comptee = (await expliquer(A1)).comptees[0]!;
    expect(comptee.factureId).toBe(acompte);
    c["statut"] = "annulee";
    const x = (await expliquer(A1)).comparaison!;
    expect(x.ecartees.map((e) => [e.jourFacture, e.motif, e.etaitComptee])).toEqual([
      [comptee.jourFacture, "commission_annulee", true],
    ]);
    // La porte de l'espace garde cette marque : l'écran range la vente sous « plus maintenant ».
    const p = primeDe(A1);
    p["statut"] = "validee";
    const r = await expliquerPrimePourApporteur(p["id"] as string, A1);
    expect(r.ok && r.explication.comparaison?.ecartees.map((e) => e.etaitComptee)).toEqual([true]);
  });

  it("comptée au constat, écartée depuis par la lecture : dite « comptée à l'époque »", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    challenge()["reglement"] = "Une vente trouvée par Axion ne compte pas.";
    await constater();
    h.e.origines!.push({ factureId: f, origine: "trouvee_par_axion", poseePar: "adm" });
    const x = (await expliquer(A1)).comparaison!;
    expect(x.ecartees.map((e) => [e.motif, e.etaitComptee])).toEqual([["trouvee_par_axion", true]]);
  });

  it("la porte de l'espace se sert de la lecture des ventes qu'on lui donne", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constater();
    const p = primeDe(A1);
    p["statut"] = "validee";
    const lire = vi.fn(async () => ({ lues: [], nonReconnues: [] }));
    await expliquerPrimePourApporteur(p["id"] as string, A1, lire);
    expect(lire).toHaveBeenCalledTimes(1);
  });

  it("prime de présentation : pas de compte en Journées", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constater();
    challenge()["niveau"] = "cooptation";
    expect(await expliquerPrime(primeDe(A1)["id"] as string)).toEqual({
      ok: false,
      code: "presentation",
    });
    expect(await simulerChallenge(idChallenge(), APRES)).toEqual({
      ok: false,
      code: "presentation",
    });
  });
});

describe("mêmes refus que le constat, un par un", () => {
  beforeEach(troisNiveaux);

  /** Le total simulé, puis ce que le constat laisse réellement à valider. */
  async function simulePuisConstate(): Promise<[number, number]> {
    const sim = (await lignes()).totalHtCents;
    await constater();
    const enAttente = [...h.e.primes, ...h.e.versements!].filter(
      (x) => x["statut"] === "a_valider",
    );
    return [sim, enAttente.reduce((n, x) => n + (x["montantHtCents"] as number), 0)];
  }

  const palier2 = (o: Record<string, unknown>) =>
    h.e.versements!.push({
      id: "v2",
      primeId: h.e.primes[0]!["id"],
      palierRang: 2,
      montantHtCents: 22_200,
      commissionId: null,
      decideePar: null,
      motif: null,
      ...o,
    });

  it.each<[string, number, () => void]>([
    ["aucun obstacle", 22_200, () => {}],
    [
      "refusé par une personne",
      0,
      () => palier2({ statut: "refusee", decideePar: "adm", motif: "non" }),
    ],
    [
      "personne effacée",
      0,
      () => (h.e.apporteurs![0]!["effaceLe"] = new Date("2026-12-28T10:00:00Z")),
    ],
    ["prime marquée effacée", 0, () => (h.e.primes[0]!["motif"] = "effacement RGPD")],
    ["prime à reprendre", 22_200, () => (h.e.primes[0]!["statut"] = "a_reprendre")],
    [
      "baissé par le constat avant versement",
      22_200,
      () => palier2({ statut: "reprise", motif: MOTIF_REFUS_RECOMPTE }),
    ],
    ["repris par une personne", 0, () => palier2({ statut: "reprise", motif: "non" })],
    [
      "commission de la prime annulée",
      0,
      () => (h.e.commissions.find((c) => c["id"] === "cp")!["statut"] = "annulee"),
    ],
  ])("complément, %s : %i centimes", async (_nom, attendu, obstacle) => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    valider();
    h.e.apporteurs = [
      { id: A1, signeParSocieteAt: new Date("2026-01-02T10:00:00Z"), resilieAt: null },
    ];
    commande(h.e, { apporteurId: A1, journees: 4 });
    obstacle();
    expect(await simulePuisConstate()).toEqual([attendu, attendu]);
  });

  it("prime refusée : rouverte si le constat l'avait refusée, jamais après une personne", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    const refus = { statut: "refusee", motif: MOTIF_REFUS_RECOMPTE };
    Object.assign(h.e.primes[0]!, refus, { decideePar: "adm" });
    expect(await simulePuisConstate()).toEqual([0, 0]);
    Object.assign(h.e.primes[0]!, refus, { decideePar: null });
    expect(await simulePuisConstate()).toEqual([11_100, 11_100]);
  });

  it("autre prime du même niveau : refusée, ou à d'autres dates, elle ne gêne pas", async () => {
    const autre = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a11";
    h.e.challenges.push({ ...challenge(), id: autre });
    commande(h.e, { apporteurId: A1, journees: 2 });
    h.e.primes = [{ id: "px", apporteurId: A1, challengeId: autre, statut: "refusee" }];
    expect((await lignes()).totalHtCents).toBe(11_100);
    h.e.primes[0]!["statut"] = "validee";
    expect((await lignes()).totalHtCents).toBe(0);
    Object.assign(h.e.challenges[1]!, {
      debutLe: new Date("2026-10-01T00:00:00Z"),
      finLe: new Date("2026-10-31T00:00:00Z"),
    });
    expect((await lignes()).totalHtCents).toBe(11_100);
  });

  it("prix minimum du serveur différent du règlement : refus, pas de montant", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "90000");
    challenge()["reglement"] = "Le prix net de chaque Journée est d'au moins 1 000 € HT.";
    commande(h.e, { apporteurId: A1, journees: 2 });
    sceller();
    expect(await simulerChallenge(idChallenge(), APRES)).toEqual({
      ok: false,
      code: "prix_minimum",
    });
  });

  it("lecture en panne : aucun chiffre, et l'erreur est signalée", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    h.panne = true;
    h.signaler.mockClear();
    expect(await simulerChallenge(idChallenge(), APRES)).toEqual({ ok: false, code: "source" });
    expect((await expliquer(A1)).comparaison).toBeNull();
    expect(h.signaler).toHaveBeenCalledTimes(2);
  });
});

describe("motifs et champs qui n'étaient gardés par aucun test", () => {
  it("vente annulée d'un AUTRE apporteur : ni identifiant ni numéro", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    const g1 = commande(h.e, { apporteurId: A1, journees: 1, statut: "annulee" });
    const g2 = commande(h.e, { apporteurId: A2, journees: 1, statut: "annulee" });
    await constater();
    const x = await expliquer(A1);
    expect(x.comparaison!.ecartees.map((e) => e.factureId)).toEqual([g1]);
    const numero = h.e.factures.find((f) => f["id"] === g2)!["numero"] as string;
    expect(JSON.stringify(x)).not.toContain(numero);
  });

  it("hors période : la date d'abord, et jamais « case non cochée »", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    const hors = { apporteurId: A1, journees: 1, emiseAt: "2026-11-25T10:00:00Z" };
    const annulee = commande(h.e, { ...hors, statut: "annulee" });
    commande(h.e, { ...hors, journeeIa: false });
    await constater();
    const ecartees = (await expliquer(A1)).comparaison!.ecartees;
    expect(ecartees.map((e) => [e.factureId, e.motif])).toEqual([[annulee, "hors_periode"]]);
  });

  it("sans prix minimum : remboursée en entier, ou en partie", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    const partie = commande(h.e, { apporteurId: A1, journees: 1, avoirHtCents: 100_000 });
    const tout = commande(h.e, { apporteurId: A1, journees: 1, avoirHtCents: 150_000 });
    await constater();
    const ecartees = (await expliquer(A1)).comparaison!.ecartees;
    expect(new Map(ecartees.map((e) => [e.factureId, e.motif]))).toEqual(
      new Map([
        [partie, "remboursee_en_partie"],
        [tout, "remboursee"],
      ]),
    );
  });

  it("virement : numéro d'autofacture et date, à la console comme dans l'espace", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constater();
    valider();
    const verseeAt = new Date("2027-01-20T10:00:00Z");
    Object.assign(h.e.commissions.at(-1)!, { autofactureNumero: "AF-7", verseeAt });
    const attendu = { autofactureNumero: "AF-7", verseeLe: verseeAt };
    expect((await expliquer(A1)).commissions).toEqual([expect.objectContaining(attendu)]);
    expect((await espace(A1)).commissions).toEqual([expect.objectContaining(attendu)]);
  });

  it("« aucun décompte » : majuscules, espaces et accents décomposés", () => {
    for (const t of ["Aucun  décompte n'est donné.", "ni aucun\ndécompte", "aucun décompte"])
      expect([
        reglementExclutToutDecompte(t),
        reglementExclutToutDecompte(t.normalize("NFD")),
      ]).toEqual([true, true]);
    expect(reglementExclutToutDecompte("Le décompte est dans votre espace.")).toBe(false);
  });
});

describe("garde : l'espace de l'apporteur n'appelle pas les fonctions de la console", () => {
  it("aucun fichier de src/app/apporteur n'importe la simulation ni `expliquerPrime`", () => {
    const racine = join(process.cwd(), "src/app/apporteur");
    const fichiers = readdirSync(racine, { recursive: true, encoding: "utf8" }).filter((f) =>
      /\.tsx?$/.test(f),
    );
    expect(fichiers.length).toBeGreaterThan(0);
    const fautifs = fichiers.filter((f) =>
      /challenge-simulation|simulerChallenge|\bexpliquerPrime\b/.test(
        readFileSync(join(racine, f), "utf8"),
      ),
    );
    expect(fautifs).toEqual([]);
  });

  it("ni par un fichier relais : hors de la console, personne ne les nomme", () => {
    const racine = join(process.cwd(), "src");
    const permis =
      /__tests__|\.spec\.|\(admin\)|components\/admin\/|-console\.ts$|challenge-(pourquoi|simulation)\.ts$/;
    const fautifs = readdirSync(racine, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !permis.test(f))
      .filter((f) =>
        /\bsimulerChallenge\b|\bexpliquerPrime\b/.test(readFileSync(join(racine, f), "utf8")),
      );
    expect(fautifs).toEqual([]);
  });
});
