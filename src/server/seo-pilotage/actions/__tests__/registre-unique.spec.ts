// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { lireDecisions } from "../../ecran/decisions";
import { signalerModificationsIndexNow } from "../../sources-site/indexnow";
import { tacheMesurePr, type BaseMesurePr } from "../../mesure-pr/tache";
import { CIBLES_HORS_PAGE, estModificationDePage } from "../registre";

const t0 = new Date("2026-12-01T10:00:00Z");

describe("registre unique (P-autonomie-8)", () => {
  it("les lignes PR et gabarit ne sont pas des modifications de page", () => {
    expect([...CIBLES_HORS_PAGE]).toEqual(["pr", "gabarit"]);
    expect(estModificationDePage("article")).toBe(true);
    expect(estModificationDePage("gabarit")).toBe(false);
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
      seoModification: {
        findMany: async (a: unknown) =>
          JSON.stringify(a).includes('"proposee"')
            ? []
            : [
                ligne("a", "article", { recette: "reecrire_meta", verdict: "amelioration" }),
                ligne("b", "pr"),
                ligne("c", "gabarit", { mesureApres: { final: true, verdict: "neutre" } }),
              ],
      },
    });
    expect(r?.enMesure.map((l) => [l.annulable, l.recette, l.verdict])).toEqual([
      [true, "reecrire_meta", "amelioration"],
      [false, null, null],
      [false, null, "neutre"],
    ]);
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
