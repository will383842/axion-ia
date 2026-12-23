import { describe, expect, it, vi } from "vitest";
import {
  alertesChuteTypes,
  composerVueTypes,
  imagesVideosActif,
  lireImagesVideos,
  releveModifications,
  type EntreeTypes,
} from "../lecture";

const LE = new Date("2026-12-23T00:00:00Z");

const jours = (fin: string, n: number): string[] =>
  Array.from({ length: n }, (_, i) =>
    new Date(Date.parse(`${fin}T00:00:00Z`) - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );

/** 14 jours réussis pour `type`, avec `avant` puis `apres` affichages par jour. */
function entree(type: string, avant: number, apres: number, fin = "2026-12-20"): EntreeTypes {
  const j = jours(fin, 14);
  return {
    runs: j.map((jour) => ({ jour, type, statut: "reussi" })),
    lignes: j.map((jour, i) => ({
      jour,
      type,
      chemin: "/fr/a",
      clics: 1,
      impressions: i < 7 ? avant : apres,
    })),
  };
}

describe("alerte de chute par type de recherche", () => {
  it("−30 % : alerte ; −29 % : rien", () => {
    expect(alertesChuteTypes(entree("image", 100, 70), LE)).toHaveLength(1);
    expect(alertesChuteTypes(entree("image", 100, 71), LE)).toEqual([]);
  });

  it("type sans données, sous le plancher ou jours manquants : rien", () => {
    expect(alertesChuteTypes({ runs: [], lignes: [] }, LE)).toEqual([]);
    expect(alertesChuteTypes(entree("video", 2, 0), LE)).toEqual([]);
    const e = entree("discover", 100, 10);
    expect(alertesChuteTypes({ ...e, runs: e.runs.slice(3) }, LE)).toEqual([]);
  });

  it("la clé porte le type, sans texte libre", () => {
    expect(alertesChuteTypes(entree("discover", 100, 10), LE)[0]?.cle).toBe("chute-type-discover");
  });
});

describe("vue des types", () => {
  it("un type sans relevé est « absent », jamais zéro ; les autres sont comptés", () => {
    const v = composerVueTypes(entree("image", 100, 50));
    expect(v.find((t) => t.type === "image")).toMatchObject({
      etat: "ok",
      courant: { impressions: 350, clics: 7 },
      precedent: { impressions: 700 },
      pagesAvecAffichage: 1,
    });
    expect(v.find((t) => t.type === "webMultimodal")).toMatchObject({
      etat: "absent",
      courant: null,
      precedent: null,
      pagesAvecAffichage: null,
    });
  });
});

describe("relevé J+14 et J+28 par type", () => {
  it("compare 7 jours avant à la semaine qui finit à J+14 ; J+28 pas encore écoulé = null", () => {
    const j = jours("2026-12-22", 22);
    const e: EntreeTypes = {
      runs: j.map((jour) => ({ jour, type: "image", statut: "reussi" })),
      lignes: j.map((jour) => ({
        jour,
        type: "image",
        chemin: "/fr/a",
        clics: 0,
        impressions: jour < "2026-12-08" ? 10 : 30,
      })),
    };
    const r = releveModifications(
      [{ chemin: "/fr/a", appliqueeLe: new Date("2026-12-08T10:00:00Z") }],
      e,
    );
    expect(r).toEqual([
      {
        chemin: "/fr/a",
        jour: "2026-12-08",
        type: "image",
        avant: 70,
        j14: 210,
        j28: null,
      },
    ]);
  });
});

describe("interrupteur", () => {
  it("éteint par défaut : aucune lecture", async () => {
    const groupBy = vi.fn();
    expect(imagesVideosActif({ SEO_IMAGES_VIDEOS_ENABLED: "1" })).toBe(false);
    expect(await lireImagesVideos({ gscPageJour: { groupBy } } as never, {})).toBeUndefined();
    expect(groupBy).not.toHaveBeenCalled();
  });

  it("lecture en panne : null (jamais un zéro)", async () => {
    const prisma = {
      gscImportRun: { findMany: vi.fn().mockRejectedValue(new Error("x")) },
    } as never;
    expect(await lireImagesVideos(prisma, { SEO_IMAGES_VIDEOS_ENABLED: "true" })).toBeNull();
  });
});

describe("relecture 377", () => {
  it("Lens sans aucune ligne rendue par Google : « absent », pas un zéro", () => {
    const e = entree("webMultimodal", 0, 0);
    const v = composerVueTypes({ ...e, lignes: [] });
    expect(v.find((t) => t.type === "webMultimodal")).toMatchObject({
      etat: "absent",
      courant: null,
    });
  });

  it("relevés arrêtés depuis longtemps : plus d'alerte sur une vieille semaine", () => {
    const e = entree("image", 100, 10, "2026-12-01");
    expect(alertesChuteTypes(e, new Date("2026-12-05T00:00:00Z"))).toHaveLength(1);
    expect(alertesChuteTypes(e, new Date("2026-12-23T00:00:00Z"))).toEqual([]);
  });

  it("modifications : chemin normalisé comme à l'import, sans doublon, assez anciennes", async () => {
    const j = jours("2026-12-20", 40);
    const findMany = vi.fn().mockResolvedValue([
      {
        url: "https://axion-ia.com/fr/A/",
        appliqueeLe: new Date("2026-11-20T10:00:00Z"),
      },
      { url: "/fr/a", appliqueeLe: new Date("2026-11-20T08:00:00Z") },
    ]);
    const prisma = {
      gscImportRun: {
        findMany: vi.fn().mockResolvedValue(
          j.map((jour) => ({
            jour: new Date(`${jour}T00:00:00Z`),
            typeRecherche: "image",
            statut: "reussi",
          })),
        ),
      },
      gscPageJour: {
        groupBy: vi.fn().mockResolvedValue(
          j.map((jour) => ({
            date: new Date(`${jour}T00:00:00Z`),
            typeRecherche: "image",
            chemin: "/fr/a",
            _sum: { clics: 0, impressions: 10 },
          })),
        ),
      },
      seoModification: { findMany },
    } as never;
    const vue = await lireImagesVideos(
      prisma,
      { SEO_IMAGES_VIDEOS_ENABLED: "true" },
      new Date("2026-12-23T00:00:00Z"),
    );
    expect(vue?.releves).toEqual([
      { chemin: "/fr/a", jour: "2026-11-20", type: "image", avant: 70, j14: 70, j28: 70 },
    ]);
    // Les modifications trop récentes pour J+14 n'occupent pas les places du relevé.
    expect(findMany.mock.calls[0]?.[0].where.appliqueeLe.lte).toEqual(
      new Date("2026-12-09T00:00:00Z"),
    );
  });
});
