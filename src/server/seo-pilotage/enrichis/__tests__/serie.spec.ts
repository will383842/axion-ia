import { describe, expect, it, vi } from "vitest";

import { attendusPourChemin, typeSuiviDepuisLibelle } from "../attendus";
import {
  CLE_SERIE_ENRICHIS,
  OCTETS_MAX,
  POINTS_MAX,
  agregerJour,
  ajouterPoint,
  tacheSerieEnrichis,
  type PointSerie,
} from "../serie";

const OUVERTES = new Set(["ouverte"]);
const res = (types: string[], erreurs: string[] = [], avertissements: string[] = []) => ({
  verdict: "PASS",
  types,
  erreurs,
  avertissements,
});

describe("table des types attendus", () => {
  it("accueil sans fil ; page indexable avec fil", () => {
    expect(attendusPourChemin("/fr", "indexable")).toEqual({ fil: false, offre: false });
    expect(attendusPourChemin("/fr/", "indexable")).toEqual({ fil: false, offre: false });
    expect(attendusPourChemin("/fr/a-propos", "indexable")).toEqual({ fil: true, offre: false });
  });
  it("vivier sans attendu (il porte une annonce) ; offre ouverte et devenir-commercial-ia attendues", () => {
    expect(attendusPourChemin("/fr/carrieres/vivier", "indexable", OUVERTES)?.offre).toBeNull();
    expect(attendusPourChemin("/fr/carrieres/ouverte", "indexable", OUVERTES)?.offre).toBe(true);
    expect(attendusPourChemin("/fr/devenir-commercial-ia", "indexable", OUVERTES)?.offre).toBe(
      true,
    );
  });
  it("noindex voulu : rien d'attendu ; état inconnu ou à classer : null (jamais de faux absent)", () => {
    expect(attendusPourChemin("/fr/faq/x", "noindex_voulu")).toEqual({ fil: false, offre: false });
    expect(attendusPourChemin("/fr/x", "a_classer")).toBeNull();
    expect(attendusPourChemin("/fr/x", undefined)).toBeNull();
  });
  it("libellés de Google", () => {
    expect(typeSuiviDepuisLibelle("Breadcrumbs")).toBe("fil");
    expect(typeSuiviDepuisLibelle("Job posting")).toBe("offre");
    expect(typeSuiviDepuisLibelle("FAQ")).toBeNull();
  });
});

describe("agrégation d'un jour", () => {
  const etat = new Map([
    ["/fr", "indexable"],
    ["/fr/a", "indexable"],
    ["/fr/b", "indexable"],
    ["/fr/c", "indexable"],
    ["/fr/carrieres/vivier", "indexable"],
  ]);
  it("présents, erreurs, avertissements, absents attendus, présents inattendus", () => {
    const p = agregerJour(
      "2026-12-09",
      [
        { chemin: "/fr/a", richResultsResult: res(["Breadcrumbs"]) },
        {
          chemin: "/fr/b",
          richResultsResult: res(["Breadcrumbs"], ["Breadcrumbs : Champ manquant"]),
        },
        { chemin: "/fr/c", richResultsResult: res([]) },
        { chemin: "/fr", richResultsResult: res(["Breadcrumbs"], [], ["Breadcrumbs : x"]) },
        { chemin: "/fr/carrieres/vivier", richResultsResult: res(["Job posting", "Breadcrumbs"]) },
      ],
      etat,
      OUVERTES,
    );
    expect(p[1]).toBe(5);
    expect(p[2]).toBe(0);
    // fil : 4 présents, 1 en erreur, 1 avec avertissement, 1 absent attendu (/fr/c), 1 inattendu (accueil)
    expect(p[3]).toEqual([4, 1, 1, 1, 1]);
    // offre : 1 présent (vivier), jamais compté « inattendu »
    expect(p[4]).toEqual([1, 0, 0, 0, 0]);
  });
  it("inconnu n'est jamais un zéro : lignes illisibles comptées à part, types null si rien de lisible", () => {
    const p = agregerJour(
      "2026-12-09",
      [
        { chemin: "/fr/a", richResultsResult: null },
        { chemin: "/fr/b", richResultsResult: "oups" },
        { chemin: "/fr/c", richResultsResult: { types: 3 } },
      ],
      etat,
    );
    expect(p).toEqual(["2026-12-09", 0, 3, null, null]);
  });
  it("sans inventaire : aucun attendu, donc aucun absent", () => {
    const p = agregerJour(
      "2026-12-09",
      [{ chemin: "/fr/a", richResultsResult: res([]) }],
      new Map(),
    );
    expect(p[3]).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("série bornée", () => {
  const pt = (j: string): PointSerie => [j, 12000, 300, [11000, 20, 5, 100, 3], [1, 0, 0, 0, 0]];
  it("remplace le point du même jour et reste triée", () => {
    const s1 = ajouterPoint(null, pt("2026-12-09"), new Date("2026-12-09T09:00:00Z"));
    const s2 = ajouterPoint(s1, [...pt("2026-12-08")] as unknown as PointSerie, new Date());
    const s3 = ajouterPoint(s2, ["2026-12-09", 1, 0, null, null], new Date());
    expect(s3.points.map((p) => p[0])).toEqual(["2026-12-08", "2026-12-09"]);
    expect(s3.points[1]![1]).toBe(1);
    expect(s3.echantillon).toBe(true);
  });
  it("120 points au plus et moins de 8 Ko, les plus anciens partent d'abord", () => {
    let s = null as ReturnType<typeof ajouterPoint> | null;
    for (let i = 0; i < 200; i += 1) {
      const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      s = ajouterPoint(s, pt(d), new Date());
    }
    expect(s!.points.length).toBeLessThanOrEqual(POINTS_MAX);
    expect(Buffer.byteLength(JSON.stringify(s))).toBeLessThanOrEqual(OCTETS_MAX);
    expect(s!.points.at(-1)![0]).toBe(new Date(Date.UTC(2026, 0, 200)).toISOString().slice(0, 10));
  });
});

describe("tâche", () => {
  function faux() {
    const upsert = vi.fn().mockResolvedValue({});
    const findUnique = vi.fn().mockResolvedValue(null);
    const findMany = vi.fn().mockResolvedValue([{ chemin: "/fr/a", etatAttendu: "indexable" }]);
    return {
      upsert,
      findMany,
      prisma: { contentGenConfig: { upsert, findUnique }, seoUrlConnue: { findMany } } as never,
    };
  }
  const ENV = { SEO_ENRICHIS_SERIE_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };
  it("éteinte par défaut : aucune lecture, aucune écriture", async () => {
    const { prisma, upsert, findMany } = faux();
    const lireLot = vi.fn();
    for (const env of [
      {},
      { SEO_ENRICHIS_SERIE_ENABLED: "true" },
      { CONTENT_PILOTAGE_SEO: "true" },
    ]) {
      expect(await tacheSerieEnrichis({ prisma, lireLot, env })).toEqual({
        issue: "saute",
        motif: "eteint",
      });
    }
    expect(lireLot).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });
  it("build stub : saute", async () => {
    const { prisma, upsert } = faux();
    const r = await tacheSerieEnrichis({
      prisma,
      env: { ...ENV, DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub" },
    });
    expect(r).toEqual({ issue: "saute", motif: "build_stub" });
    expect(upsert).not.toHaveBeenCalled();
  });
  it("allumée : écrit la série sous la clé dédiée, lots parcourus jusqu'au dernier", async () => {
    const { prisma, upsert } = faux();
    const lot1 = Array.from({ length: 500 }, (_, i) => ({
      chemin: `/fr/p${String(i).padStart(4, "0")}`,
      richResultsResult: res(["Breadcrumbs"]),
    }));
    const lot2 = [{ chemin: "/fr/z", richResultsResult: null }];
    const lireLot = vi.fn().mockResolvedValueOnce(lot1).mockResolvedValueOnce(lot2);
    const r = await tacheSerieEnrichis({
      prisma,
      lireLot,
      env: ENV,
      maintenant: () => new Date("2026-12-09T08:52:00Z"),
    });
    expect(r).toEqual({ issue: "fait", inspectees: 500, inconnues: 1 });
    expect(lireLot).toHaveBeenNthCalledWith(2, "/fr/p0499", 500);
    const arg = upsert.mock.calls[0]![0] as {
      where: { key: string };
      update: { value: { points: unknown[] } };
    };
    expect(arg.where.key).toBe(CLE_SERIE_ENRICHIS);
    expect(arg.update.value.points).toHaveLength(1);
  });
});
