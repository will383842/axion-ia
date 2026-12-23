// CRM10 partie 1 : calcul des ventes par apporteur. Aucune donnée réelle.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    apporteurs: [] as Ligne[],
    commissions: [] as Ligne[],
    factures: [] as Ligne[],
    devis: [] as Ligne[],
    appels: [] as { table: string; where: Ligne }[],
    erreur: null as unknown,
  };

  function vrai(v: unknown, filtre: unknown): boolean {
    if (filtre === null || typeof filtre !== "object" || filtre instanceof Date)
      return v === filtre;
    const f = filtre as Ligne;
    if ("not" in f) return v !== f["not"];
    if ("in" in f) return (f["in"] as unknown[]).includes(v);
    if ("notIn" in f) return !(f["notIn"] as unknown[]).includes(v);
    return false;
  }
  const correspond = (l: Ligne, where: Ligne): boolean =>
    Object.entries(where).every(([cle, filtre]) =>
      cle === "OR"
        ? (filtre as Ligne[]).some((w) => correspond(l, w))
        : vrai(l[cle] ?? null, filtre),
    );
  // La doublure respecte `select` : une colonne non demandée ne sort pas.
  const table = (nom: "apporteurs" | "commissions" | "factures" | "devis") => ({
    findMany: async (args: { where?: Ligne; select?: Ligne } = {}) => {
      etat.appels.push({ table: nom, where: args.where ?? {} });
      if (etat.erreur) throw etat.erreur;
      return etat[nom]
        .filter((l) => correspond(l, args.where ?? {}))
        .map((l) =>
          args.select
            ? Object.fromEntries(Object.keys(args.select).map((k) => [k, l[k] ?? null]))
            : { ...l },
        );
    },
  });
  const prisma = {
    apporteurReseau: table("apporteurs"),
    commissionApporteur: table("commissions"),
    factureFormation: table("factures"),
    devis: table("devis"),
    $queryRaw: async () => [],
  };
  return { etat, prisma };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));

import { recompterPrime } from "@/features/apporteurs-reseau/challenge-constat";
import { oublierGesteCommercialDisponible } from "@/features/apporteurs-reseau/geste-commercial";

import {
  CA_MAX_CENTIMES_PAR_JOUR,
  JOURS_MAX,
  calculerVentesReseau,
  jourDeLaVente,
  validerVentes,
  type ResultatVentes,
} from "../ventes-reseau";

const A = "apporteur-a";

function apporteur(id: string, extra: Record<string, unknown> = {}) {
  h.etat.apporteurs.push({
    id,
    adresse: null,
    parrainId: null,
    statut: "signe",
    signeParSocieteAt: new Date("2026-01-05T10:00:00Z"),
    ...extra,
  });
}

function facture(id: string, extra: Record<string, unknown> = {}) {
  h.etat.factures.push({
    id,
    devisId: null,
    numero: `F-${id}`,
    lignes: [],
    statut: "payee",
    avoirDeId: null,
    montantHtCents: 100_000,
    emiseAt: new Date("2026-03-01T10:00:00Z"),
    paidAt: new Date("2026-03-10T10:00:00Z"),
    gesteCommercial: false,
    ...extra,
  });
}

const avoir = (id: string, de: string, montant: number, extra: Record<string, unknown> = {}) =>
  facture(id, {
    avoirDeId: de,
    montantHtCents: -montant,
    statut: "emise",
    paidAt: null,
    ...extra,
  });

function devis(id: string, total: number, extra: Record<string, unknown> = {}) {
  h.etat.devis.push({ id, montantTotalHtCents: total, lignes: [], journeeIa: false, ...extra });
}

function commission(factureId: string, extra: Record<string, unknown> = {}) {
  h.etat.commissions.push({
    apporteurId: A,
    factureId,
    parrainage: false,
    activite: "formation",
    statut: "due",
    palier: null,
    factureHtCents: 100_000,
    montantCents: 4_242,
    tauxBps: 1_234,
    ...extra,
  });
}

async function un(id = A): Promise<ResultatVentes> {
  const r = await calculerVentesReseau([id]);
  return r.get(id)!;
}

async function ventesDe(id = A) {
  const r = await un(id);
  if ("anomalie" in r) throw new Error(r.anomalie);
  return r.ventes;
}

beforeEach(() => {
  for (const t of ["apporteurs", "commissions", "factures", "devis", "appels"] as const)
    h.etat[t].length = 0;
  h.etat.erreur = null;
  oublierGesteCommercialDisponible();
  apporteur(A);
});

describe("ventes réseau : commandes et montants", () => {
  it("acompte + solde + avoir partiel : une vente, CA net, jour du solde", async () => {
    devis("d1", 100_000);
    facture("acompte", {
      devisId: "d1",
      montantHtCents: 30_000,
      paidAt: new Date("2026-03-05T10:00:00Z"),
    });
    facture("solde", {
      devisId: "d1",
      montantHtCents: 70_000,
      paidAt: new Date("2026-04-20T10:00:00Z"),
    });
    avoir("av", "solde", 10_000);
    commission("solde");
    commission("acompte", { statut: "versee" });
    expect(await ventesDe()).toEqual([{ jour: "2026-04-20", nombre: 1, ca_centimes: 90_000 }]);
  });

  it("acompte seul payé, solde non facturé : rien", async () => {
    devis("d1", 100_000);
    facture("acompte", { devisId: "d1", montantHtCents: 30_000 });
    commission("acompte");
    expect(await ventesDe()).toEqual([]);
  });

  it("acompte payé, solde émis non payé : rien", async () => {
    devis("d1", 100_000);
    facture("acompte", { devisId: "d1", montantHtCents: 30_000 });
    facture("solde", { devisId: "d1", montantHtCents: 70_000, statut: "emise", paidAt: null });
    commission("acompte");
    expect(await ventesDe()).toEqual([]);
  });

  it("avoir total : rien", async () => {
    facture("f1");
    avoir("av", "f1", 100_000);
    commission("f1");
    expect(await ventesDe()).toEqual([]);
  });

  it("facture sans devis avec avoir : montant net", async () => {
    facture("f1");
    avoir("av", "f1", 25_000);
    commission("f1");
    expect(await ventesDe()).toEqual([{ jour: "2026-03-10", nombre: 1, ca_centimes: 75_000 }]);
  });

  it("avoir de geste commercial : ne réduit rien", async () => {
    facture("f1");
    avoir("av", "f1", 25_000, { gesteCommercial: true });
    commission("f1");
    expect((await ventesDe())[0]!.ca_centimes).toBe(100_000);
  });

  it("cooptation, prime, complément et reprise de palier, statuts écartés : non comptés", async () => {
    for (const id of ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8"]) facture(id);
    commission("f1", { parrainage: true });
    commission("f2", { activite: "prime_challenge" });
    commission("f3", { palier: "complement-de:x" });
    commission("f4", { palier: "reprise-de:x" });
    commission("f5", { statut: "annulee" });
    commission("f6", { statut: "reprise" });
    commission("f7", { statut: "retenue" });
    commission("f8", { factureHtCents: 0 });
    expect(await ventesDe()).toEqual([]);
  });

  it.each([
    ["été", "2026-07-14T23:30:00Z", "2026-07-15"],
    ["hiver", "2026-01-14T23:30:00Z", "2026-01-15"],
  ])("paiement à 23 h 30 UTC (%s) : jour de Paris", async (_s, instant, attendu) => {
    facture("f1", { paidAt: new Date(instant) });
    commission("f1");
    expect((await ventesDe())[0]!.jour).toBe(attendu);
  });

  it("deux commandes le même jour additionnées, jours triés", async () => {
    facture("f3", { paidAt: new Date("2026-05-02T09:00:00Z"), montantHtCents: 5_000 });
    facture("f1");
    facture("f2", { paidAt: new Date("2026-03-10T15:00:00Z"), montantHtCents: 50_000 });
    for (const id of ["f3", "f2", "f1"]) commission(id);
    expect(await ventesDe()).toEqual([
      { jour: "2026-03-10", nombre: 2, ca_centimes: 150_000 },
      { jour: "2026-05-02", nombre: 1, ca_centimes: 5_000 },
    ]);
  });
});

describe("ventes réseau : anomalies, jamais un zéro silencieux", () => {
  it("facture payée sans date de paiement, même si l'acompte est daté", async () => {
    devis("d1", 100_000);
    facture("acompte", { devisId: "d1", montantHtCents: 30_000 });
    facture("solde", { devisId: "d1", montantHtCents: 70_000, paidAt: null });
    commission("solde");
    expect(await un()).toEqual({ anomalie: "paiement_sans_date" });
  });

  it("une anomalie ne rend aucune donnée, et n'atteint pas les autres apporteurs", async () => {
    apporteur("b");
    facture("f1", { paidAt: null });
    facture("f2");
    facture("f3");
    commission("f1");
    commission("f2");
    commission("f3", { apporteurId: "b" });
    const r = await calculerVentesReseau([A, "b"]);
    expect(r.get(A)).toEqual({ anomalie: "paiement_sans_date" });
    expect(r.get("b")).toMatchObject({ ventes: [{ nombre: 1 }] });
  });

  it("facture de commission introuvable : lecture incomplète", async () => {
    commission("absente");
    expect(await un()).toEqual({ anomalie: "lecture_incomplete" });
  });

  it("devis introuvable : lecture incomplète", async () => {
    facture("f1", { devisId: "perdu" });
    commission("f1");
    expect(await un()).toEqual({ anomalie: "lecture_incomplete" });
  });

  it("requête en échec : lecture incomplète pour tous", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    h.etat.erreur = new Error("base");
    expect(await un()).toEqual({ anomalie: "lecture_incomplete" });
    vi.restoreAllMocks();
  });

  it("apporteur inconnu", async () => {
    expect(await un("inconnu")).toEqual({ anomalie: "apporteur_inconnu" });
  });

  it("montant hors bornes", async () => {
    facture("f1", { montantHtCents: CA_MAX_CENTIMES_PAR_JOUR });
    facture("f2", { montantHtCents: 1 });
    commission("f1");
    commission("f2");
    expect(await un()).toEqual({ anomalie: "montant_hors_bornes" });
  });

  it("validerVentes : plus de 3660 jours, montant non entier, jour en double", () => {
    const v = (jour: string, ca = 1) => ({ jour, nombre: 1, ca_centimes: ca });
    const jours = Array.from({ length: JOURS_MAX + 1 }, (_, i) =>
      v(new Date(Date.UTC(2010, 0, 1 + i)).toISOString().slice(0, 10)),
    );
    expect(JOURS_MAX).toBe(3660);
    expect(validerVentes(jours)).toBe("trop_de_jours");
    expect(validerVentes(jours.slice(1))).toBeNull();
    expect(validerVentes([v("2026-01-01", 1.5)])).toBe("montant_hors_bornes");
    expect(validerVentes([v("2026-01-01", 0)])).toBe("montant_hors_bornes");
    expect(validerVentes([v("2026-01-01"), v("2026-01-01")])).toBe("jour_en_double");
  });

  it("jourDeLaVente : sans date connue, null", () => {
    expect(jourDeLaVente(new Map([["f", null]]), "f")).toBeNull();
    expect(jourDeLaVente(new Map(), "f")).toBeNull();
  });
});

describe("ventes réseau : département, cooptations, confidentialité", () => {
  it("cooptations : filleuls contresignés, signés ou résiliés", async () => {
    apporteur("s", { parrainId: A });
    apporteur("r", { parrainId: A, statut: "resilie" });
    apporteur("x", { parrainId: A, statut: "a_verifier" });
    apporteur("n", { parrainId: A, signeParSocieteAt: null });
    expect(await un()).toEqual({ departement: null, cooptations: 2, ventes: [] });
  });

  it("département tiré de l'adresse ; adresse, IBAN, commission, taux et palier absents", async () => {
    h.etat.apporteurs.length = 0;
    apporteur(A, {
      adresse: "12 rue Sentinelle, 74000 Annecy",
      iban: "FR76SENTINELLEIBAN",
    });
    const journal = [
      vi.spyOn(console, "error"),
      vi.spyOn(console, "warn"),
      vi.spyOn(console, "log"),
    ];
    facture("f1");
    commission("f1", { palier: "palier-sentinelle" });
    const r = await un();
    expect(r).toMatchObject({ departement: "74" });
    const texte = JSON.stringify([r, journal.map((j) => j.mock.calls)]);
    for (const interdit of [
      "Sentinelle",
      "SENTINELLE",
      "sentinelle",
      "Annecy",
      "4242",
      "1234",
      "montantCents",
      "taux",
      "palier",
      "adresse",
      "iban",
    ])
      expect(texte).not.toContain(interdit);
    vi.restoreAllMocks();
  });

  it("lectures groupées : le nombre de requêtes ne dépend pas du nombre de commandes", async () => {
    const compter = async (n: number) => {
      h.etat.factures.length = 0;
      h.etat.devis.length = 0;
      h.etat.commissions.length = 0;
      for (let i = 0; i < n; i += 1) {
        devis(`d${i}`, 100_000);
        facture(`f${i}`, { devisId: `d${i}` });
        commission(`f${i}`);
      }
      h.etat.appels.length = 0;
      await un();
      return h.etat.appels.length;
    };
    expect(await compter(20)).toBe(await compter(1));
  });
});

describe("ventes réseau : mêmes filtres que le constat des challenges", () => {
  it("la requête des commissions est celle de lireJournees, restreinte aux apporteurs", async () => {
    await recompterPrime(
      {
        debutLe: new Date("2026-01-01"),
        finLe: new Date("2026-12-31"),
        paiementJusquAu: null,
        seuil: 1,
      },
      A,
    );
    const duConstat = h.etat.appels.find((a) => a.table === "commissions")!.where;
    h.etat.appels.length = 0;
    await un();
    const { apporteurId, ...miens } = h.etat.appels.find((a) => a.table === "commissions")!.where;
    expect(apporteurId).toEqual({ in: [A] });
    expect(miens).toEqual(duConstat);
  });

  it("les filtres en mémoire sont recopiés à l'identique", () => {
    const lire = (f: string) => readFileSync(resolve(__dirname, "../../..", f), "utf8");
    const bloc = (source: string) =>
      /const reelles = commissions\.filter\(([\s\S]*?)\n\s*\);/
        .exec(source)?.[1]
        ?.replace(/\s/g, "");
    const origine = bloc(lire("features/apporteurs-reseau/challenge-constat.ts"));
    expect(origine).toContain("factureHtCents");
    expect(bloc(lire("server/crm-sync/ventes-reseau.ts"))).toBe(origine);
  });
});

describe("ventes réseau : compatible worker", () => {
  it("aucun import, même indirect, de server-only", () => {
    const src = resolve(__dirname, "../../..");
    const vus = new Set<string>();
    const fautifs: string[] = [];
    const resoudre = (base: string) =>
      [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), base].find(
        (c) => existsSync(c) && statSync(c).isFile(),
      );
    const visiter = (fichier: string) => {
      if (vus.has(fichier)) return;
      vus.add(fichier);
      const code = readFileSync(fichier, "utf8");
      for (const m of code.matchAll(
        /^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/gm,
      )) {
        const cible = (m[1] ?? m[2])!;
        if (cible === "server-only") fautifs.push(fichier);
        const base = cible.startsWith("@/")
          ? join(src, cible.slice(2))
          : cible.startsWith(".")
            ? resolve(dirname(fichier), cible)
            : null;
        const suivant = base && resoudre(base);
        if (suivant) visiter(suivant);
      }
    };
    visiter(join(src, "server/crm-sync/ventes-reseau.ts"));
    expect(vus.size).toBeGreaterThan(5);
    expect(fautifs).toEqual([]);
  });
});
