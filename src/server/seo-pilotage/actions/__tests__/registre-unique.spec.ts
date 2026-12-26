// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { lireDecisions } from "../../ecran/decisions";
import { signalerModificationsIndexNow } from "../../sources-site/indexnow";
import { tacheMesurePr, type BaseMesurePr } from "../../mesure-pr/tache";
import { CIBLES_HORS_PAGE, exigerColonnesRegistre } from "../registre";

const t0 = new Date("2026-12-01T10:00:00Z");
const articleTranslation = { findMany: async () => [] };

describe("registre unique (P-autonomie-8)", () => {
  it("les lignes PR et gabarit ne sont pas des modifications de page", () => {
    expect([...CIBLES_HORS_PAGE]).toEqual(["pr", "gabarit"]);
  });

  it("écran : ni « annuler » hors page, recette et verdict rendus, vide = inconnu", async () => {
    const ligne = (id: string, cibleType: string, extra: object = {}) => ({
      id,
      cibleType,
      cibleId: "12:blog",
      url: null,
      champ: "blog",
      etat: "appliquee",
      appliqueeLe: t0,
      ...extra,
    });
    const r = await lireDecisions({
      articleTranslation,
      seoModification: {
        findMany: async (a: unknown) =>
          JSON.stringify(a).includes('"proposee"')
            ? []
            : [
                ligne("a", "article", { recette: "titre_meta", verdict: "amelioration" }),
                ligne("b", "pr"),
                ligne("c", "gabarit", { mesureApres: { final: true, verdict: "neutre" } }),
              ],
      },
    });
    expect(r?.enMesure.map((l) => [l.annulable, l.recette, l.verdict])).toEqual([
      [true, "titre_meta", "amelioration"],
      [false, null, null],
      [false, null, "neutre"],
    ]);
  });

  it("écran : « annuler » seulement pour un type que l'annulation sait traiter", async () => {
    const types = ["article", "plan", "page_statique", "faq", "redirection_301", "pr", "gabarit"];
    const r = await lireDecisions({
      articleTranslation,
      seoModification: {
        findMany: async (a: unknown) =>
          JSON.stringify(a).includes('"proposee"')
            ? []
            : types.map((cibleType) => ({
                id: cibleType,
                cibleType,
                cibleId: "x",
                champ: "c",
                appliqueeLe: t0,
              })),
      },
    });
    expect(r?.enMesure.filter((l) => l.annulable).map((l) => l.id)).toEqual(["article", "plan"]);
  });

  it("écran : verdict J+28 d'un ancien retrait du plan, jamais celui de J+14", async () => {
    const lire = async (mesureApres: unknown) =>
      (
        await lireDecisions({
          articleTranslation,
          seoModification: {
            findMany: async (a: unknown) =>
              JSON.stringify(a).includes('"proposee"')
                ? []
                : [{ id: "p", cibleType: "plan", cibleId: "x", appliqueeLe: t0, mesureApres }],
          },
        })
      )?.enMesure[0]?.verdict;
    expect(await lire({ j14: "nuisible", j28: "efficace" })).toBe("efficace");
    expect(await lire({ j14: "nuisible" })).toBeNull();
  });

  it("colonnes absentes : l'écran relit sans elles, rien n'est inventé", async () => {
    const r = await lireDecisions({
      articleTranslation,
      seoModification: {
        findMany: async (a: unknown) => {
          const { select } = a as { select?: Record<string, boolean> };
          if (!select || select["recette"])
            throw Object.assign(new Error("colonne"), { code: "P2022" });
          return [{ id: "a", cibleType: "article", cibleId: "x", appliqueeLe: t0 }];
        },
      },
    });
    expect(r?.enMesure[0]).toMatchObject({ annulable: true, recette: null, verdict: null });
  });

  it("colonnes absentes : les tâches qui les écrivent s'arrêtent avant tout effet", async () => {
    const absent = Object.assign(new Error("colonne"), { code: "P2022" });
    await expect(
      exigerColonnesRegistre({ seoModification: { findMany: async () => Promise.reject(absent) } }),
    ).rejects.toBe(absent);
    for (const f of [
      "../mesure-tache.ts",
      "../proposer-tache.ts",
      "../../mesure-pr/tache.ts",
      "../../plans-du-site/retraits-tache.ts",
    ])
      expect(readFileSync(join(__dirname, f), "utf8")).toContain("await exigerColonnesRegistre(");
  });

  it("valider, annuler et réécrire un corps ne lisent que des colonnes nommées", () => {
    const lire = (f: string) => readFileSync(join(__dirname, f), "utf8");
    for (const f of ["../annuler.ts", "../appliquer.ts"])
      expect(lire(f)).toMatch(/seoModification\.findUnique\(\{[^;]*select: \{/);
    expect(lire("../journal.ts")).toMatch(/seoModification\.create\(\{\s*select: \{ id: true \}/);
  });

  it("compteurs de changements de pages : les lignes PR et gabarit n'y entrent pas", () => {
    for (const f of [
      "../../rapport-mensuel/lecture.ts",
      "../../lecture-unique/calendrier-google.ts",
      "../../equipe/dossier.ts",
    ])
      expect(readFileSync(join(__dirname, f), "utf8")).toContain("notIn: [...CIBLES_HORS_PAGE]");
  });

  it("IndexNow : la requête écarte les lignes qui ne sont pas des pages", async () => {
    let where: unknown;
    await signalerModificationsIndexNow({
      env: { SOURCES_SITE_INDEXNOW_ENABLED: "true", INDEXNOW_KEY: "cle" },
      prisma: {
        contentGenConfig: { findUnique: async () => null },
        seoModification: {
          findMany: async (a: { where: unknown }) => {
            where = a.where;
            return [];
          },
        },
      } as never,
    });
    expect(where).toMatchObject({ cibleType: { notIn: ["pr", "gabarit"] } });
  });

  it("mesure des pages : images et « corrections à valider » écartent les mêmes lignes", () => {
    for (const f of ["../../ecran/valider-correction.ts", "../../images-videos/lecture.ts"])
      expect(readFileSync(join(__dirname, f), "utf8")).toContain("notIn: [...CIBLES_HORS_PAGE]");
  });

  it("mesure-pr : numéro de PR, sha en ligne et pool remplis à la création", async () => {
    const creees: Array<Record<string, unknown>> = [];
    await tacheMesurePr({
      env: { SEO_MESURE_PR_ENABLED: "true" },
      maintenant: () => new Date("2026-03-02T00:00:00Z"),
      fichiersPr: async () => ["src/app/[locale]/blog/page.tsx"],
      prisma: {
        seoDeploiement: {
          findMany: async () => [{ sha: "abcdef1", creeLe: new Date("2026-03-01"), prs: [42] }],
        },
        seoModification: {
          findMany: async () => [],
          createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
            creees.push(...data);
            return { count: data.length };
          },
        },
        contentGenConfig: { findUnique: async () => null, upsert: async () => ({}) },
      } as unknown as BaseMesurePr,
    });
    expect(creees.length).toBeGreaterThan(0);
    for (const l of creees) {
      expect(l).toMatchObject({ prNumero: 42, shaDeploye: "abcdef1", pool: l["champ"] });
    }
  });
});
