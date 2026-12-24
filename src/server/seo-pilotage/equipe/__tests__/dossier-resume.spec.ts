import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { construireDossier, type Dossier } from "../dossier";
import { resumerDossier, TAILLE_MAX_RESUME, TOP_RESUME } from "../dossier-resume";
import { traiterDossier } from "../routes";

const gros = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    requete: `requête numéro ${i} ${"x".repeat(150)}`,
    impressions: 1000 - i,
    clics: i,
    position: 3.2,
  }));

/** Le dossier le plus gros que `construireDossier` puisse rendre : 200 requêtes, 100 pages, etc. */
function dossierLeGrosPossible(): Dossier {
  return {
    semaine: "2026-S50",
    genereLe: "2026-12-07T10:00:00.000Z",
    fenetre: { debut: "2026-11-10", fin: "2026-12-07" },
    sources: { requetes: "ok", pages: "ok", liens: "indisponible" },
    collecte: [{ statut: "ok", jours: 28 }],
    pages: {
      total: { pages: 4000, clics: 12345, impressions: 987654 },
      principales: gros(100).map((r) => ({ chemin: `/fr/${r.requete}`, ...r })),
    },
    requetes: { retirees: { lignes: 7 }, principales: gros(200) },
    inspections: Array.from({ length: 60 }, (_, i) => ({ verdict: `v${i}`, pages: i })),
    opportunites: gros(500),
    modifications: [],
    recettes: [],
    correcteur: { pr: [], ecartes: [] },
    sitemaps: "indisponible",
    ameliorations: {
      pagesAvecResultat: 900,
      parType: Array.from({ length: 50 }, (_, i) => ({ type: `t${i}`, pages: i, erreurs: 0 })),
    },
    sondes: { texte: "y".repeat(5000) },
    rum: "indisponible",
    exploration: "indisponible",
    hote: "indisponible",
    liens: "indisponible",
    geo: {
      panel: { parMoteur: [{ moteur: "claude", reponses: 30 }], urlsParType: gros(80) },
      robotsIa: gros(30),
      citabilite: { moyenne: 61, pages: 300, plusFaibles: gros(20) },
      bing: { total: { pages: 100 }, principales: gros(100) },
    },
    lectureManuelle: "indisponible",
    visitesIa: gros(100),
    objectifs: "indisponible",
    tronque: false,
  };
}

describe("résumé du dossier (L12)", () => {
  it("rend moins de 120 Ko sur le plus gros dossier possible, et bien moins que le dossier", () => {
    const d = dossierLeGrosPossible();
    const r = resumerDossier(d);
    expect(Buffer.byteLength(JSON.stringify(r))).toBeLessThanOrEqual(TAILLE_MAX_RESUME);
    expect(Buffer.byteLength(JSON.stringify(r))).toBeLessThan(
      Buffer.byteLength(JSON.stringify(d)) / 2,
    );
  });

  it("garde le top 20 de chaque section et note l'effectif d'origine", () => {
    const r = resumerDossier(dossierLeGrosPossible());
    const requetes = r["requetes"] as { principales: unknown[] };
    expect(requetes.principales).toHaveLength(TOP_RESUME);
    expect(r.coupes["requetes.principales"]).toBe(200);
    expect(r.coupes["pages.principales"]).toBe(100);
    expect((r["geo"] as { bing: { principales: unknown[] } }).bing.principales).toHaveLength(
      TOP_RESUME,
    );
    // les premiers (les mieux classés) restent, dans l'ordre
    expect((requetes.principales[0] as { impressions: number }).impressions).toBe(1000);
  });

  it("garde les totaux, et « indisponible » reste « indisponible » (jamais zéro)", () => {
    const r = resumerDossier(dossierLeGrosPossible());
    expect((r["pages"] as { total: unknown }).total).toEqual({
      pages: 4000,
      clics: 12345,
      impressions: 987654,
    });
    for (const s of ["sitemaps", "exploration", "hote", "liens", "lectureManuelle"])
      expect(r[s]).toBe("indisponible");
    expect(r["sources"]).toEqual({ requetes: "ok", pages: "ok", liens: "indisponible" });
    expect(r.format).toBe("resume");
  });

  it("un texte de plus de 300 caractères est coupé à 299 + « … » et noté dans coupes", () => {
    const r = resumerDossier(dossierLeGrosPossible());
    const texte = (r["sondes"] as { texte: string }).texte;
    expect(texte).toHaveLength(300);
    expect(texte.endsWith("…")).toBe(true);
    expect(r.coupes["sondes.texte"]).toBe(5000);
  });

  it("une section du dossier nommée format, coupes ou top n'écrase rien : elle est renommée", () => {
    const d = { ...dossierLeGrosPossible(), format: "x", coupes: [1], top: "y" };
    const r = resumerDossier(d as unknown as Dossier);
    expect(r.format).toBe("resume");
    expect(typeof r.coupes).toBe("object");
    expect(Array.isArray(r.coupes)).toBe(false);
    expect(typeof r.top).toBe("number");
    expect(r["dossier_format"]).toBe("x");
    expect(r["dossier_coupes"]).toEqual([1]);
    expect(r["dossier_top"]).toBe("y");
  });

  it("une section inconnue (suivi des corrections, budget restant) passe, réduite", () => {
    const d = { ...dossierLeGrosPossible(), suiviCorrections: { motifs: gros(60) }, budget: 12.5 };
    const r = resumerDossier(d as unknown as Dossier);
    expect((r["suiviCorrections"] as { motifs: unknown[] }).motifs).toHaveLength(TOP_RESUME);
    expect(r["budget"]).toBe(12.5);
  });

  it("si le top 20 ne suffit pas, le top diminue jusqu'à passer sous 120 Ko", () => {
    const d = dossierLeGrosPossible();
    (d as unknown as Record<string, unknown>)["enorme"] = Array.from({ length: 20 }, () =>
      Array.from({ length: 20 }, () => ({
        t: "z".repeat(290),
        u: "z".repeat(290),
        v: "z".repeat(290),
      })),
    );
    const r = resumerDossier(d);
    expect(r.top).toBeLessThan(TOP_RESUME);
    expect(Buffer.byteLength(JSON.stringify(r))).toBeLessThanOrEqual(TAILLE_MAX_RESUME);
  });

  it("le résumé du dossier vide d'une base muette tient et reste « indisponible »", async () => {
    const vide = {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      groupBy: vi.fn().mockResolvedValue([]),
    };
    const prisma = {
      gscImportRun: vide,
      gscPageJour: vide,
      gscRequete: vide,
      gscPageRequeteJour: vide,
      gscInspection: vide,
      seoOpportunite: vide,
      seoModification: vide,
      contentGenConfig: vide,
      geoPanelReponse: vide,
      robotIaJour: vide,
      bingPageSemaine: vide,
    };
    const d = await construireDossier(
      prisma as never,
      "2026-S50",
      new Date("2026-12-07T10:00:00Z"),
    );
    const r = resumerDossier(d);
    expect(r["sitemaps"]).toBe("indisponible");
    expect(r.coupes).toEqual({});
  });
});

describe("route dossier : ?format=resume", () => {
  const vide = {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(null),
    groupBy: vi.fn().mockResolvedValue([]),
  };
  const prisma = {
    gscImportRun: vide,
    gscPageJour: vide,
    gscRequete: vide,
    gscPageRequeteJour: vide,
    gscInspection: vide,
    seoOpportunite: vide,
    seoModification: vide,
    contentGenConfig: vide,
    geoPanelReponse: vide,
    robotIaJour: vide,
    bingPageSemaine: vide,
  };
  const appel = (query: string, auth: string | null = "Bearer s") =>
    traiterDossier(
      new Request(`https://x.test/d?semaine=2026-S50${query}`, {
        headers: auth ? { authorization: auth } : {},
      }),
      { prisma: prisma as never, jeton: "s" },
    );

  it("résumé sur demande, dossier complet sinon", async () => {
    const r = (await (await appel("&format=resume")).json()) as Record<string, unknown>;
    expect(r["format"]).toBe("resume");
    const c = (await (await appel("")).json()) as Record<string, unknown>;
    expect(c["format"]).toBeUndefined();
    expect(
      ((await (await appel("&format=complet")).json()) as Record<string, unknown>)["format"],
    ).toBeUndefined();
  });

  it("format inconnu ⇒ 400 ; sans jeton ⇒ 404 même avec format", async () => {
    expect((await appel("&format=zzz")).status).toBe(400);
    expect((await appel("&format=resume", null)).status).toBe(404);
  });
});

describe("le chef lit le résumé", () => {
  it("seo-chef.md demande format=resume", () => {
    const t = readFileSync(`${process.cwd()}/.claude/agents/seo-chef.md`, "utf8");
    expect(t).toContain("format=resume");
  });
});
