import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { regrouperParRecette, lireVerdictsParRecette } from "../../actions/verdict-recette";
import { tacheMesureEffets, type BaseMesure } from "../../actions/mesure-tache";
import { estAnnulable, estMesure } from "../../actions/types-mesures";
import { enJour } from "../../ingestion/dates";
import { lireRegistreRecettes, REGISTRE_RECETTES } from "../registre";
import { tacheRegistreRecettes, type BaseRegistreRecettes } from "../tache";

const MAINTENANT = new Date("2026-12-24T09:00:00.000Z");
const ALLUME = { SEO_REGISTRE_RECETTES_ENABLED: "true" };
const PAGE = "/fr/a-propos";

const VALIDE = {
  cause: "absente_du_plan",
  pages: [PAGE],
  pr: 5001,
  misEnLigneLe: "2026-12-01",
};

type Ligne = Record<string, unknown>;

function faux(initiales: Ligne[] = []) {
  const lignes: Ligne[] = [...initiales];
  const lectures = vi.fn();
  const prisma = {
    seoModification: {
      findMany: async (a: { where?: { cibleType?: unknown } }) => {
        lectures();
        const type = a.where?.cibleType;
        return typeof type === "string" ? lignes.filter((l) => l["cibleType"] === type) : lignes;
      },
      create: vi.fn(async (a: { data: Ligne }) => {
        lignes.push(a.data);
        return a.data;
      }),
    },
  } as unknown as BaseRegistreRecettes;
  const passer = (registre: unknown, env: Record<string, string> = ALLUME) =>
    tacheRegistreRecettes({ prisma, registre, env, maintenant: () => MAINTENANT });
  return { prisma, lignes, lectures, passer };
}

describe("registre des recettes : lecture", () => {
  it("le registre versionné est livré VIDE", () => {
    expect(REGISTRE_RECETTES).toEqual([]);
    expect(
      JSON.parse(readFileSync("src/server/seo-pilotage/registre-recettes/registre.json", "utf8")),
    ).toEqual([]);
  });

  it("cause inconnue refusée, sans_recette comprise", () => {
    for (const cause of ["inventee", "sans_recette", ""]) {
      const r = lireRegistreRecettes([{ ...VALIDE, cause }]);
      expect(r.entrees).toEqual([]);
      expect(r.ignorees).toBe(1);
    }
  });

  it("entrée invalide ignorée et comptée, sans lever ; la valide reste", () => {
    const mauvaises = [
      { ...VALIDE, pages: [] },
      { ...VALIDE, pages: ["https://exemple.org/fr/x"] },
      { ...VALIDE, pages: ["//exemple.org/fr/x"] },
      { ...VALIDE, pages: ["/en/about"] },
      { ...VALIDE, pages: [`/fr/${"a".repeat(200)}`] },
      { ...VALIDE, pages: ["/fr/../admin"] },
      { ...VALIDE, pages: ["/fr/contact?utm=1"] },
      { ...VALIDE, pages: ["/fr/contact%0a"] },
      { ...VALIDE, pages: ["/fr/con tact"] },
      { ...VALIDE, pages: ["/fr/contact\u0000"] },
      { ...VALIDE, pages: [PAGE, "/fr/contact#ancre"] },
      // Au-delà de la colonne `pr_numero` : l'écriture ferait échouer toute la tâche.
      { ...VALIDE, pr: 2_147_483_648 },
      { ...VALIDE, pr: 0 },
      { ...VALIDE, misEnLigneLe: "2026-02-31" },
      { ...VALIDE, enPlus: true },
      null,
      "x",
    ];
    const r = lireRegistreRecettes([...mauvaises, VALIDE]);
    expect(r.entrees).toHaveLength(1);
    expect(r.ignorees).toBe(mauvaises.length);
  });

  it("un registre qui n'est pas une liste est signalé", () => {
    expect(lireRegistreRecettes({}).ignorees).toBe(1);
  });
});

describe("registre des recettes : tâche", () => {
  it("éteint (absent ou autre que « true ») : aucune lecture, aucune écriture", async () => {
    for (const env of [{}, { SEO_REGISTRE_RECETTES_ENABLED: "1" }]) {
      const f = faux();
      expect((await f.passer([VALIDE], env)).issue).toBe("saute");
      expect(f.lectures).not.toHaveBeenCalled();
      expect(f.prisma.seoModification.create).not.toHaveBeenCalled();
    }
  });

  it("allumé, registre vide : aucune lecture", async () => {
    const f = faux();
    await f.passer([]);
    expect(f.lectures).not.toHaveBeenCalled();
  });

  it("écrit la ligne d'origine recette:<cause>, et deux passages n'en font qu'une", async () => {
    const f = faux();
    await f.passer([VALIDE]);
    const second = await f.passer([VALIDE]);
    expect(f.lignes).toHaveLength(1);
    expect(second).toMatchObject({ creees: 0, dejaLa: 1 });
    expect(f.lignes[0]).toMatchObject({
      cibleType: "page_corrigee",
      cibleId: `${PAGE}#absente_du_plan`,
      url: PAGE,
      champ: "correction",
      origine: "recette:absente_du_plan",
      recette: "absente_du_plan",
      etat: "appliquee",
      prNumero: 5001,
      indicateur: "indexation",
      appliqueeLe: new Date("2026-12-01T00:00:00.000Z"),
    });
  });

  it("une page une seule fois, même si une seconde PR reprend la même cause", async () => {
    const f = faux();
    await f.passer([VALIDE]);
    await f.passer([VALIDE, { ...VALIDE, pr: 5002, misEnLigneLe: "2026-12-20" }]);
    expect(f.lignes).toHaveLength(1);
  });

  it("page déjà en mesure (autre ligne ouverte) : pas de seconde mesure", async () => {
    const ouverte = {
      cibleType: "page_statique",
      cibleId: `${PAGE}#title#2026-11-25`,
      url: `https://axion-ia.com${PAGE}`,
      etat: "appliquee",
      appliqueeLe: new Date("2026-11-25T00:00:00.000Z"),
      mesureApres: null,
    };
    const f = faux([ouverte]);
    expect(await f.passer([VALIDE])).toMatchObject({ creees: 0, enMesure: 1 });
    expect(f.lignes).toHaveLength(1);
  });

  it("proposition ouverte, ancienne mesure non finie ou modification proche : on n'écrit pas", async () => {
    const base = { cibleType: "article", cibleId: "a1", url: PAGE };
    const cas = [
      { ...base, etat: "proposee", appliqueeLe: null, mesureApres: null },
      {
        ...base,
        etat: "appliquee",
        appliqueeLe: new Date("2026-10-15T00:00:00.000Z"),
        mesureApres: { releves: [], final: false },
      },
      {
        ...base,
        etat: "mesuree",
        appliqueeLe: new Date("2026-11-15T00:00:00.000Z"),
        mesureApres: { final: true },
      },
    ];
    for (const l of cas) {
      const f = faux([l]);
      expect(await f.passer([VALIDE])).toMatchObject({ creees: 0, enMesure: 1 });
    }
  });

  it("une mesure finie et ancienne, ou annulée, ne bloque pas", async () => {
    const base = { cibleType: "article", cibleId: "a1", url: PAGE };
    const f = faux([
      {
        ...base,
        etat: "mesuree",
        appliqueeLe: new Date("2026-10-15T00:00:00.000Z"),
        mesureApres: { final: true },
      },
      { ...base, etat: "annulee", appliqueeLe: new Date("2026-11-30T00:00:00.000Z") },
    ]);
    expect(await f.passer([VALIDE])).toMatchObject({ creees: 1 });
  });

  it("deux causes proches sur la même page : aucune des deux, l'effet serait inattribuable", async () => {
    const f = faux();
    const r = await f.passer([VALIDE, { ...VALIDE, cause: "page_orpheline", pr: 5002 }]);
    expect(f.lignes).toEqual([]);
    expect(r).toMatchObject({ creees: 0, confondues: 2 });
  });

  it("date future : attend ; plus de 90 jours : jamais mesurable, écartée", async () => {
    const f = faux();
    const r = await f.passer([
      { ...VALIDE, misEnLigneLe: "2026-12-30" },
      { ...VALIDE, pages: ["/fr/contact"], misEnLigneLe: "2026-09-01" },
    ]);
    expect(f.lignes).toEqual([]);
    expect(r).toMatchObject({ enAttente: 1, tropAnciennes: 1 });
  });

  it("page source d'une 301 active, ou touchée par une 301 proche même annulée : pas de ligne", async () => {
    const r301 = (o: Ligne) => ({
      cibleType: "redirection_301",
      cibleId: "h",
      url: "/fr/blog/arrivee",
      etat: "appliquee",
      appliqueeLe: new Date("2026-12-10T00:00:00.000Z"),
      mesureApres: { final: true },
      avant: { source: PAGE, cible: null },
      ...o,
    });
    const ancienne = new Date("2026-05-01T00:00:00.000Z");
    for (const l of [
      r301({}),
      r301({ appliqueeLe: ancienne }),
      r301({ etat: "annulee" }),
      r301({ etat: "annulee", url: PAGE, avant: { source: "/fr/blog/x" } }),
    ]) {
      const f = faux([l]);
      expect(await f.passer([VALIDE])).toMatchObject({ creees: 0, enMesure: 1 });
    }
    for (const l of [
      r301({ etat: "annulee", appliqueeLe: ancienne }),
      r301({ avant: { source: "/fr/blog/x" } }),
      r301({ avant: null }),
    ]) {
      const f = faux([l]);
      expect(await f.passer([VALIDE])).toMatchObject({ creees: 1 });
    }
  });

  it("deux passages en même temps : l'index unique refuse la seconde ligne, sans erreur", async () => {
    const f = faux();
    const doublon = Object.assign(new Error("unique"), { code: "P2002" });
    (f.prisma.seoModification.create as ReturnType<typeof vi.fn>).mockRejectedValueOnce(doublon);
    expect(await f.passer([VALIDE])).toMatchObject({ creees: 0, dejaLa: 1 });
  });

  it("signale les entrées ignorées", async () => {
    const alerte = vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = faux();
    expect(await f.passer([{ ...VALIDE, cause: "inventee" }])).toMatchObject({ ignorees: 1 });
    expect(alerte).toHaveBeenCalledWith(expect.stringContaining("1 entrée(s) invalide(s)"));
    alerte.mockRestore();
  });
});

describe("registre des recettes : mesure et verdict", () => {
  const inspection = (chemin: string, jours: number, couverture: string) => {
    // Hors de toute mise à jour de Google (sinon « perturbé »).
    const appliqueeLe = new Date("2026-09-28T00:00:00.000Z");
    return {
      chemin,
      inspecteLe: new Date(appliqueeLe.getTime() + jours * 864e5),
      couverture,
      canoniqueGoogle: null,
      canoniqueDeclaree: null,
      robotsTxtState: "ALLOWED",
      pageFetchState: "SUCCESSFUL",
      indexingState: "INDEXING_ALLOWED",
      dernierPassageRobot: new Date(appliqueeLe.getTime() + (jours - 1) * 864e5),
      richResultsResult: null,
    };
  };

  it("le type est mesuré, jamais annulable", () => {
    expect(estMesure("page_corrigee")).toBe(true);
    expect(estAnnulable("page_corrigee")).toBe(false);
  });

  it("verdict lu : trois pages corrigées puis indexées rendent la recette « efficace »", async () => {
    const pages = ["/fr/a", "/fr/b", "/fr/c"];
    const f = faux();
    await f.passer([{ ...VALIDE, pages, misEnLigneLe: "2026-09-28" }]);
    const inspections = pages.flatMap((p) => [
      inspection(p, -2, "Crawled - currently not indexed"),
      inspection(p, 30, "Submitted and indexed"),
    ]);
    const prisma = {
      seoModification: { findMany: vi.fn().mockResolvedValue(f.lignes) },
      gscInspection: { findMany: vi.fn().mockResolvedValue(inspections) },
    };
    const v = await lireVerdictsParRecette(prisma as never, MAINTENANT);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({
      recette: "absente_du_plan",
      pages: 3,
      concluants: 3,
      verdict: "efficace",
    });
    expect(regrouperParRecette([], [], MAINTENANT)).toEqual([]);
  });

  it("page partie en 301 : l'exclusion vue ensuite ne condamne pas la recette", async () => {
    const pages = ["/fr/blog/a", "/fr/blog/b", "/fr/blog/c"];
    const f = faux();
    await f.passer([{ ...VALIDE, pages, misEnLigneLe: "2026-09-28" }]);
    const redirections = pages.map((source) => ({
      cibleType: "redirection_301",
      appliqueeLe: new Date("2026-10-20T00:00:00.000Z"),
      avant: { source, cible: null },
    }));
    const inspections = pages.flatMap((p) => [
      inspection(p, -2, "Submitted and indexed"),
      inspection(p, 30, "Page with redirect"),
    ]);
    const prisma = {
      seoModification: {
        findMany: vi.fn(async (a: { where: { cibleType: unknown } }) =>
          a.where.cibleType === "page_corrigee"
            ? f.lignes
            : a.where.cibleType === "redirection_301"
              ? redirections
              : [],
        ),
      },
      gscInspection: { findMany: vi.fn().mockResolvedValue(inspections) },
    };
    const v = await lireVerdictsParRecette(prisma as never, MAINTENANT);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ pages: 3, concluants: 0, verdict: "non_concluant" });
  });

  /** Une page corrigée le 1er novembre, mesurée le 24 décembre ; `apres` = clics par jour ensuite. */
  async function mesurer(apres: number, recue301 = false) {
    const f = faux();
    await f.passer([{ ...VALIDE, misEnLigneLe: "2026-11-01" }]);
    const mod: Ligne = { id: "r1", mesureAvant: null, mesureApres: null, ...f.lignes[0] };
    const temoins = Array.from({ length: 200 }, (_, i) => `/fr/blog/page-${i}`);
    const prisma = {
      contentGenConfig: { findUnique: async () => ({ value: true }) },
      seoModification: {
        findMany: async () => [mod],
        findFirst: async () => (recue301 ? { id: "r301" } : null),
        update: async (a: { data: Ligne }) => Object.assign(mod, a.data),
      },
      gscInspection: {
        findFirst: async (a: { where: { dernierPassageRobot: { gte: Date } } }) => ({
          dernierPassageRobot: a.where.dernierPassageRobot.gte,
        }),
      },
      gscPageJour: {
        groupBy: async (a: {
          where: { date: { gte: Date; lte: Date }; chemin?: { in: string[] } };
        }) =>
          (a.where.chemin?.in ?? [PAGE, ...temoins]).map((chemin) => {
            let c = 0;
            let i = 0;
            let ps = 0;
            for (let t = a.where.date.gte.getTime(); t <= a.where.date.lte.getTime(); t += 864e5) {
              const change = chemin === PAGE && enJour(new Date(t)) >= "2026-11-01";
              c += change ? apres : 10;
              i += 100;
              ps += 100 * (change ? (apres < 10 ? 9 : 2) : 5);
            }
            return { chemin, _sum: { clics: c, impressions: i, positionSum: ps } };
          }),
      },
    } as unknown as BaseMesure;
    const annuler = vi.fn().mockResolvedValue({ ok: true });
    const alerter = vi.fn().mockResolvedValue(undefined);
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler, alerter });
    return { mod, annuler, alerter };
  }

  it("perte confirmée, retour_auto vrai : JAMAIS d'annulation, marquée « à revenir »", async () => {
    const { mod, annuler, alerter } = await mesurer(2);
    expect(annuler).not.toHaveBeenCalled();
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(mod["verdict"]).toBe("degradation_confirmee");
    expect((mod["mesureApres"] as { retour: string }).retour).toBe("a_revenir");
  });

  it("page d'arrivée d'une 301 : une hausse ne prouve pas la recette, une baisse reste une baisse", async () => {
    expect((await mesurer(30)).mod["verdict"]).toBe("amelioration");
    expect((await mesurer(30, true)).mod["verdict"]).toBe("non_concluant");
    expect((await mesurer(2, true)).mod["verdict"]).toBe("degradation_confirmee");
  });
});
