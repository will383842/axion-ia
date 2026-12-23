import { describe, expect, it, vi } from "vitest";

import { accesLignes, resumerResultatsEnrichis, TAILLE_MAX_ENRICHIS } from "../donnees";
import { champsDifferents, type LigneInspection } from "../rotation";
import { inspecterAvecEtat } from "../tache";

vi.mock("@/server/content-gen/seo/gsc-client", () => ({
  gscInspecterUrlDetaille: vi.fn(async () => ({
    etat: "ok",
    resultat: {
      indexStatusResult: {
        verdict: "PASS",
        robotsTxtState: "ALLOWED",
        pageFetchState: "SUCCESSFUL",
        indexingState: "INDEXING_ALLOWED",
      },
      richResultsResult: {
        verdict: "PARTIAL",
        detectedItems: [
          {
            richResultType: "Breadcrumbs",
            items: [
              { name: "x", issues: [{ issueMessage: "Champ manquant", severity: "WARNING" }] },
            ],
          },
          {
            richResultType: "FAQ",
            items: [{ issues: [{ issueMessage: "Erreur", severity: "ERROR" }] }],
          },
        ],
      },
    },
  })),
}));

describe("résumé des résultats enrichis", () => {
  it("retient types, erreurs et avertissements", () => {
    const r = resumerResultatsEnrichis({
      verdict: "PARTIAL",
      detectedItems: [
        { richResultType: "FAQ", items: [{ issues: [{ issueMessage: "e", severity: "ERROR" }] }] },
        {
          richResultType: "Breadcrumbs",
          items: [{ issues: [{ issueMessage: "w", severity: "WARNING" }] }],
        },
      ],
    });
    expect(r).toMatchObject({ verdict: "PARTIAL", types: ["FAQ", "Breadcrumbs"] });
    expect(r?.erreurs).toEqual(["FAQ : e"]);
    expect(r?.avertissements).toEqual(["Breadcrumbs : w"]);
  });
  it("rend null sans résultat", () => {
    expect(resumerResultatsEnrichis(undefined)).toBeNull();
  });
  it("borne le JSON à 8 Ko en tronquant proprement", () => {
    const issues = Array.from({ length: 500 }, (_, i) => ({
      issueMessage: `problème ${i} ${"x".repeat(100)}`,
      severity: "ERROR",
    }));
    const r = resumerResultatsEnrichis({
      verdict: "FAIL",
      detectedItems: [{ richResultType: "Course", items: [{ issues }] }],
    });
    expect(Buffer.byteLength(JSON.stringify(r))).toBeLessThanOrEqual(TAILLE_MAX_ENRICHIS);
    expect(r?.tronque).toBe(true);
    expect(JSON.parse(JSON.stringify(r))).toBeTruthy();
  });
});

describe("tâche : états enregistrés", () => {
  it("enregistre robots, fetch, indexation et enrichis", async () => {
    const r = await inspecterAvecEtat("https://axion-ia.com/fr/a");
    if (r.etat !== "ok") throw new Error("attendu ok");
    expect(r.resultat).toMatchObject({
      robotsTxtState: "ALLOWED",
      pageFetchState: "SUCCESSFUL",
      indexingState: "INDEXING_ALLOWED",
    });
    expect(r.resultat.resultatsEnrichis?.types).toEqual(["Breadcrumbs", "FAQ"]);
  });
});

describe("compatibilité des anciennes lignes", () => {
  const base = {
    verdict: "PASS",
    couverture: "c",
    canoniqueGoogle: null,
    canoniqueDeclaree: null,
    dernierPassageRobot: null,
  };
  it("une ancienne ligne (sans les nouveaux champs) reste lisible et se compare", () => {
    const ancienne: Omit<LigneInspection, "chemin"> = base;
    expect(champsDifferents(ancienne, { ...base })).toBe(false);
    expect(champsDifferents(ancienne, { ...base, robotsTxtState: "ALLOWED" })).toBe(true);
    expect(champsDifferents({ ...base, robotsTxtState: null }, { ...base })).toBe(false);
  });
  it("un changement d'enrichis est détecté", () => {
    const a = {
      ...base,
      resultatsEnrichis: { verdict: "PASS", types: ["FAQ"], erreurs: [], avertissements: [] },
    };
    const b = { ...a, resultatsEnrichis: { ...a.resultatsEnrichis, types: ["FAQ", "Course"] } };
    expect(champsDifferents(a, a)).toBe(false);
    expect(champsDifferents(a, b)).toBe(true);
  });
  it("la relecture jsonb (clés réordonnées par Postgres) n'est pas vue comme un changement", () => {
    const calcule = {
      ...base,
      resultatsEnrichis: {
        verdict: "PASS",
        types: ["FAQ"],
        erreurs: ["e"],
        avertissements: ["a"],
        tronque: true,
      },
    };
    // Ordre renvoyé par jsonb : clés les plus courtes d'abord, puis ordre des octets.
    const relu = {
      ...base,
      resultatsEnrichis: {
        types: ["FAQ"],
        erreurs: ["e"],
        verdict: "PASS",
        tronque: true,
        avertissements: ["a"],
      },
    };
    expect(champsDifferents(relu, calcule)).toBe(false);
    expect(
      champsDifferents(relu, {
        ...calcule,
        resultatsEnrichis: { ...calcule.resultatsEnrichis, avertissements: [] },
      }),
    ).toBe(true);
  });
  it("la lecture ramène les nouvelles colonnes (null sur une ancienne ligne) et l'écriture les pose", async () => {
    const findFirst = vi.fn().mockResolvedValue({
      ...base,
      robotsTxtState: null,
      pageFetchState: null,
      indexingState: null,
      richResultsResult: null,
    });
    const create = vi.fn();
    const acces = accesLignes({ gscInspection: { findFirst, create } } as never, { hset: vi.fn() });
    const l = await acces.derniereLigne("/fr/a");
    expect(l?.resultatsEnrichis ?? null).toBeNull();
    expect(findFirst.mock.calls[0]?.[0].select).toMatchObject({
      richResultsResult: true,
      indexingState: true,
    });
    await acces.ecrireLigne({
      chemin: "/fr/a",
      ...base,
      robotsTxtState: "ALLOWED",
      resultatsEnrichis: { verdict: "PASS", types: [], erreurs: [], avertissements: [] },
    });
    const data = create.mock.calls[0]?.[0].data;
    expect(data.robotsTxtState).toBe("ALLOWED");
    expect(data.richResultsResult).toMatchObject({ verdict: "PASS" });
    expect(data).not.toHaveProperty("resultatsEnrichis");
  });
});
