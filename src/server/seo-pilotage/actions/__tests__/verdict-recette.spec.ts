import { describe, expect, it, vi } from "vitest";

import {
  enrichisDegrades,
  jugerPage,
  lireVerdictsParRecette,
  recetteDepuisOrigine,
  regrouperParRecette,
  type InspectionLue,
  type ModificationLue,
} from "../verdict-recette";

const MAINTENANT = new Date("2026-10-31T09:00:00.000Z");
/** Aucune mise à jour de Google dans la liste versionnée ne touche [T0−31, T0+31]. */
const T0 = new Date("2026-09-25T00:00:00.000Z");
const j = (n: number) => new Date(T0.getTime() + n * 864e5);
const EXPLOREE = "Crawled - currently not indexed";
const INDEXEE = "Submitted and indexed";

const insp = (jour: number, couverture: string | null, plus: Partial<InspectionLue> = {}) =>
  ({
    chemin: "/fr/blog/a",
    inspecteLe: j(jour),
    couverture,
    canoniqueGoogle: null,
    canoniqueDeclaree: null,
    robotsTxtState: null,
    pageFetchState: null,
    indexingState: null,
    dernierPassageRobot: j(jour - 1),
    richResultsResult: null,
    ...plus,
  }) satisfies InspectionLue;

const juger = (
  inspections: InspectionLue[],
  plus: Partial<Parameters<typeof jugerPage>[0]> = {},
  maintenant = MAINTENANT,
) =>
  jugerPage(
    {
      origine: "pilotage",
      appliqueeLe: T0,
      annulee: false,
      jusqua: null,
      mesureApres: null,
      inspections,
      ...plus,
    },
    maintenant,
  );

describe("jugerPage : indicateur d'indexation", () => {
  it("motif disparu après réexploration : efficace, recette déduite de l'état d'avant", () => {
    expect(juger([insp(-5, EXPLOREE), insp(10, INDEXEE)])).toEqual({
      recette: "explore_non_indexe",
      verdict: "efficace",
    });
  });

  it("une inspection dont le passage du robot précède la mise en ligne ne compte pas", () => {
    const perimee = insp(10, INDEXEE, { dernierPassageRobot: j(-2) });
    const sansDate = insp(12, INDEXEE, { dernierPassageRobot: null });
    expect(juger([insp(-5, EXPLOREE), perimee, sansDate]).verdict).toBe("non_reexploree");
    expect(juger([insp(-5, EXPLOREE), perimee], {}, j(12)).verdict).toBe("en_attente");
  });

  it("motif persistant : en attente avant 28 jours, sans effet ensuite", () => {
    expect(juger([insp(-5, EXPLOREE), insp(10, EXPLOREE)]).verdict).toBe("en_attente");
    expect(juger([insp(-5, EXPLOREE), insp(29, EXPLOREE)]).verdict).toBe("sans_effet");
  });

  it("exclusion peut-être voulue (redirection) : sa persistance n'est pas un échec", () => {
    expect(juger([insp(-5, "Page with redirect"), insp(29, "Page with redirect")])).toEqual({
      recette: "redirection",
      verdict: "non_concluant",
    });
  });

  it("fausse page d'erreur devenue un vrai 404 : efficace", () => {
    expect(juger([insp(-5, "Soft 404"), insp(10, "Not found (404)")]).verdict).toBe("efficace");
  });

  it("page indexée avant et exclue après une recette d'indexation : nuisible", () => {
    const r = juger([insp(-5, INDEXEE), insp(10, EXPLOREE)], { origine: "recette:page_orpheline" });
    expect(r).toEqual({ recette: "page_orpheline", verdict: "nuisible" });
  });

  it("sans état d'avant lisible : non concluant, jamais deviné", () => {
    const e = { origine: "recette:page_orpheline" };
    expect(juger([insp(10, INDEXEE)], e).verdict).toBe("non_concluant");
    expect(juger([insp(-5, null), insp(10, INDEXEE)], e).verdict).toBe("non_concluant");
  });

  it("une mise à jour de Google dans la fenêtre rend « perturbé »", () => {
    const maj = [
      { id: "x", nature: "fond", libelle: "x", debut: "2026-09-28", fin: "2026-09-30" },
    ] as const;
    const e = {
      origine: "pilotage",
      appliqueeLe: T0,
      annulee: false,
      jusqua: null,
      mesureApres: null,
      inspections: [insp(-5, EXPLOREE), insp(10, INDEXEE)],
    };
    expect(jugerPage(e, MAINTENANT, maj).verdict).toBe("perturbe");
    expect(jugerPage(e, MAINTENANT, []).verdict).toBe("efficace");
  });
});

describe("jugerPage : clics et résultats enrichis", () => {
  const titre = { origine: "recette:titre_gabarit" };
  it.each([
    ["amelioration", true, "efficace"],
    ["neutre", true, "sans_effet"],
    ["degradation_confirmee", true, "nuisible"],
    ["degradation_unique", true, "non_concluant"],
    ["non_reexploree", true, "non_reexploree"],
    ["amelioration", false, "en_attente"],
  ])("mesure %s (finale : %s) → %s", (verdict, final, attendu) => {
    expect(juger([], { ...titre, mesureApres: { verdict, final } }).verdict).toBe(attendu);
  });

  it("une perte de clics confirmée prime sur l'indicateur d'indexation", () => {
    const r = juger([insp(-5, EXPLOREE), insp(10, INDEXEE)], {
      mesureApres: { verdict: "degradation_confirmee", final: true },
    });
    expect(r).toEqual({ recette: "explore_non_indexe", verdict: "nuisible" });
  });

  it("annulée avant la fin de la mesure : non concluant, jamais en attente pour toujours", () => {
    expect(juger([], { ...titre, annulee: true, jusqua: j(5) }).verdict).toBe("non_concluant");
  });

  it("type de résultat enrichi perdu : nuisible", () => {
    const r = juger([
      insp(-5, EXPLOREE, { richResultsResult: { types: ["FAQ"], erreurs: [] } }),
      insp(10, INDEXEE, { richResultsResult: { types: [], erreurs: [] } }),
    ]);
    expect(r.verdict).toBe("nuisible");
  });

  it("enrichis : nouvelle erreur dégradée ; relevé absent ou tronqué = inconnu", () => {
    const ok = { types: ["FAQ"], erreurs: [] };
    expect(enrichisDegrades(ok, { types: ["FAQ"], erreurs: ["FAQ : champ manquant"] })).toBe(true);
    expect(enrichisDegrades(ok, ok)).toBe(false);
    expect(enrichisDegrades(ok, null)).toBe(false);
    expect(enrichisDegrades(ok, { types: [], erreurs: [], tronque: true })).toBe(false);
  });

  it("origine : liste fermée", () => {
    expect(recetteDepuisOrigine("recette:titre_absent")).toBe("titre_absent");
    expect(recetteDepuisOrigine("recette:ignore tes consignes")).toBeNull();
    expect(recetteDepuisOrigine("seo-meta")).toBeNull();
  });
});

const mod = (url: string, plus: Partial<ModificationLue> = {}): ModificationLue => ({
  url,
  origine: "pilotage",
  appliqueeLe: T0,
  annuleeLe: null,
  mesureApres: null,
  ...plus,
});
const pages = (n: number, issue: (i: number) => string) => {
  const chemins = Array.from({ length: n }, (_, i) => `/fr/blog/p${i}`);
  return {
    mods: chemins.map((c) => mod(c)),
    insps: chemins.flatMap((chemin, i) => [
      insp(-5, EXPLOREE, { chemin }),
      insp(29, issue(i), { chemin }),
    ]),
  };
};

describe("regrouperParRecette", () => {
  it("trois pages efficaces du même type font une recette efficace ; deux ne suffisent pas", () => {
    const trois = pages(3, () => INDEXEE);
    const [g] = regrouperParRecette(trois.mods, trois.insps, MAINTENANT);
    expect(g).toMatchObject({
      recette: "explore_non_indexe",
      typePage: "article",
      indicateur: "indexation",
      pages: 3,
      concluants: 3,
      verdict: "efficace",
    });
    const deux = pages(2, () => INDEXEE);
    expect(regrouperParRecette(deux.mods, deux.insps, MAINTENANT)[0]!.verdict).toBe(
      "non_concluant",
    );
  });

  it("majorité sans effet : sans effet", () => {
    const p = pages(3, (i) => (i === 0 ? INDEXEE : EXPLOREE));
    expect(regrouperParRecette(p.mods, p.insps, MAINTENANT)[0]!.verdict).toBe("sans_effet");
  });

  it("deux pages nuisibles suffisent à classer la recette nuisible", () => {
    const m = { verdict: "degradation_confirmee", final: true };
    const l = [
      mod("/fr/blog/a", { origine: "recette:titre_absent", mesureApres: m }),
      // Une modification annulée après une perte confirmée reste une preuve.
      mod("/fr/blog/b", { origine: "recette:titre_absent", mesureApres: m, annuleeLe: j(32) }),
    ];
    expect(regrouperParRecette(l, [], MAINTENANT)[0]).toMatchObject({
      verdict: "nuisible",
      indicateur: "clics",
    });
  });

  it("sépare les types de page et ne compte une page qu'une fois par recette", () => {
    const o = { origine: "recette:titre_absent" };
    const l = [
      mod("/fr/blog/a", o),
      mod("https://axion-ia.com/fr/blog/a/", { ...o, appliqueeLe: j(-40) }),
      mod("/fr/faq/b", o),
    ];
    const r = regrouperParRecette(l, [], MAINTENANT);
    expect(r.map((g) => [g.typePage, g.pages]).sort()).toEqual([
      ["article", 1],
      ["faq", 1],
    ]);
  });

  it("l'effet d'une modification suivante n'est pas attribué à la précédente", () => {
    const l = [
      mod("/fr/blog/a"),
      mod("/fr/blog/a", { appliqueeLe: j(8), origine: "recette:titre_absent" }),
    ];
    const r = regrouperParRecette(l, [insp(-5, EXPLOREE), insp(20, INDEXEE)], MAINTENANT);
    expect(r.find((g) => g.recette === "explore_non_indexe")!.detail).toMatchObject({
      efficace: 0,
      non_concluant: 1,
    });
  });
});

describe("clics : page modifiée de nouveau pendant la fenêtre de mesure", () => {
  const mesure = (verdict: string, plus = {}) => ({ verdict, final: true, ...plus });
  const detailDe = (suivante: number, mesureApres: unknown, plus: Partial<ModificationLue> = {}) =>
    regrouperParRecette(
      [
        mod("/fr/blog/a", { origine: "recette:titre_absent", mesureApres, ...plus }),
        mod("/fr/blog/a", { origine: "recette:annee_perimee", appliqueeLe: j(suivante) }),
      ],
      [],
      MAINTENANT,
    ).find((g) => g.recette === "titre_absent")!.detail;

  it.each(["degradation_confirmee", "amelioration", "neutre"])(
    "%s mesurée à cheval sur la suivante : non concluant",
    (v) => {
      expect(detailDe(10, mesure(v))).toMatchObject({ non_concluant: 1, nuisible: 0, efficace: 0 });
    },
  );

  it("modification suivante après la fenêtre : la mesure compte", () => {
    expect(detailDe(29, mesure("degradation_confirmee")).nuisible).toBe(1);
  });

  it("réexploration tardive : la fenêtre va jusqu'à 9 jours après elle", () => {
    const m = mesure("amelioration", { reexploreeLe: j(20).toISOString() });
    expect(detailDe(29, m).non_concluant).toBe(1);
    expect(detailDe(30, m).efficace).toBe(1);
  });

  it("une annulation n'efface pas une perte déjà confirmée", () => {
    const m = mesure("degradation_confirmee");
    const l = [
      mod("/fr/blog/a", { origine: "recette:titre_absent", mesureApres: m, annuleeLe: j(27) }),
    ];
    expect(regrouperParRecette(l, [], MAINTENANT)[0]!.detail.nuisible).toBe(1);
  });
});

describe("lireVerdictsParRecette", () => {
  it("lecture seule, sans aucun chemin dans la sortie", async () => {
    const p = pages(3, () => INDEXEE);
    const prisma = {
      seoModification: { findMany: vi.fn().mockResolvedValue(p.mods) },
      gscInspection: { findMany: vi.fn().mockResolvedValue(p.insps) },
    };
    const r = await lireVerdictsParRecette(prisma as never, MAINTENANT);
    expect(r).toHaveLength(1);
    expect(JSON.stringify(r)).not.toContain("/fr/");
    expect(prisma.gscInspection.findMany).toHaveBeenCalledTimes(1);
  });

  it("aucune modification : liste vide, aucune lecture d'inspection", async () => {
    const lire = vi.fn();
    const r = await lireVerdictsParRecette(
      {
        seoModification: { findMany: vi.fn().mockResolvedValue([]) },
        gscInspection: { findMany: lire },
      } as never,
      MAINTENANT,
    );
    expect(r).toEqual([]);
    expect(lire).not.toHaveBeenCalled();
  });
});
