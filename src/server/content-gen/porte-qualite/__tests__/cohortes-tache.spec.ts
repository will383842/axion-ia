// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { SEMAINES_RECALCULEES, type InstantaneCohorte } from "../cohortes";
import { tacheInstantaneCohortes, type AccesCohortes } from "../cohortes-tache";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const P2021 = () => Object.assign(new Error("table absente"), { code: "P2021" });

const article = {
  pathRendered: "/fr/blog/mon-article",
  createdAt: d("2026-11-03"),
};

interface Options {
  routesPourSemaine?: Date | null;
  routesPersonnalisees?: ReadonlyArray<{ pathRendered: string | null; createdAt: Date }>;
  gscAbsente?: boolean;
  verdictsAbsents?: boolean;
  joursCollectes?: number;
  ecritureAbsente?: boolean;
}

function fauxAcces(opts: Options = {}) {
  const semaineArticle =
    opts.routesPourSemaine === null ? new Date(0) : (opts.routesPourSemaine ?? d("2026-11-02"));
  const acces: AccesCohortes = {
    routes: vi.fn(async (bornes: { debut: Date }) => {
      if (opts.routesPersonnalisees) return opts.routesPersonnalisees;
      return bornes.debut.getTime() === semaineArticle.getTime() ? [article] : [];
    }),
    inspections: vi.fn(async () => {
      if (opts.gscAbsente) throw P2021();
      return [{ chemin: article.pathRendered, inspecteLe: d("2026-11-10"), verdict: "PASS" }];
    }),
    joursGsc: vi.fn(async () => {
      if (opts.gscAbsente) throw P2021();
      return [
        { chemin: article.pathRendered, date: d("2026-11-03"), impressions: 12 },
        { chemin: article.pathRendered, date: d("2026-11-20"), impressions: 8 },
      ];
    }),
    joursCollectes: vi.fn(async () => {
      if (opts.gscAbsente) throw P2021();
      return opts.joursCollectes ?? SEMAINES_RECALCULEES * 10;
    }),
    verdicts: vi.fn(async () => {
      if (opts.verdictsAbsents) throw P2021();
      return [
        { note: 90, decidePar: null },
        { note: 80, decidePar: "will" },
      ];
    }),
    ecrire: vi.fn(async () => {
      if (opts.ecritureAbsente) throw P2021();
      return {};
    }),
  };
  return acces;
}

function cohorte(acces: AccesCohortes, semaine: string): InstantaneCohorte {
  const appele = (acces.ecrire as ReturnType<typeof vi.fn>).mock.calls.find(
    (c) => (c[0] as InstantaneCohorte).semaine.getTime() === d(semaine).getTime(),
  );
  if (!appele) throw new Error(`cohorte ${semaine} non écrite`);
  return appele[0] as InstantaneCohorte;
}

describe("tâche instantané des cohortes", () => {
  it("écrit une ligne par semaine complète, via l'accès idempotent", async () => {
    const a = fauxAcces();
    const b = await tacheInstantaneCohortes({
      acces: a,
      maintenant: () => d("2026-12-07"),
    });
    expect(b.semaines).toBe(SEMAINES_RECALCULEES);
    expect(b.ecrites).toBe(SEMAINES_RECALCULEES);
    expect(b.gscIndisponibles).toBe(0);
    expect(a.ecrire).toHaveBeenCalledTimes(SEMAINES_RECALCULEES);
    const semaines = (a.ecrire as ReturnType<typeof vi.fn>).mock.calls.map(
      (c) => (c[0] as InstantaneCohorte).semaine,
    );
    expect(semaines).toContainEqual(d("2026-11-02"));
    expect(semaines).not.toContainEqual(d("2026-12-07")); // semaine en cours exclue
  });

  it("la cohorte datée porte les mesures relues de Search Console et des verdicts", async () => {
    const a = fauxAcces();
    await tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-12-07") });
    expect(cohorte(a, "2026-11-02")).toMatchObject({
      publies: 1,
      indexes7j: 1,
      indexes14j: 1,
      indexes28j: 1,
      impressions: 20,
      noteMoyenne: 85,
      derogations: 1,
    });
  });

  it("semaine sans contenu : zéros réels, sans appel Search Console inutile", async () => {
    const a = fauxAcces({ routesPourSemaine: null });
    await tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-12-07") });
    expect(cohorte(a, "2026-11-02")).toMatchObject({
      publies: 0,
      indexes7j: 0,
      indexes14j: 0,
      indexes28j: 0,
      impressions: 0,
    });
    expect(a.inspections).not.toHaveBeenCalled();
  });

  it("tables Search Console absentes : la cohorte est écrite, les mesures restent null", async () => {
    const a = fauxAcces({ gscAbsente: true });
    const b = await tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-12-07") });
    expect(b.gscIndisponibles).toBe(1);
    expect(cohorte(a, "2026-11-02")).toMatchObject({
      publies: 1,
      indexes7j: null,
      indexes14j: null,
      indexes28j: null,
      impressions: null,
    });
  });

  it("fenêtre Search Console incomplète : impressions null, jamais un total partiel", async () => {
    const a = fauxAcces({ joursCollectes: 3 });
    await tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-12-07") });
    expect(cohorte(a, "2026-11-02").impressions).toBeNull();
  });

  it("frontière : fenêtre révolue le jour même et tous les jours collectés", async () => {
    // Fenêtre du contenu publié le 2026-11-03 : [2026-11-03, 2026-12-01), soit 28 jours.
    const a = fauxAcces({ joursCollectes: 28 });
    await tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-12-01") });
    expect(cohorte(a, "2026-11-02").impressions).toBe(20);
  });

  it("frontière : la veille de la fin de fenêtre, même tous les jours collectés", async () => {
    const a = fauxAcces({ joursCollectes: 28 });
    await tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-11-30") });
    expect(cohorte(a, "2026-11-02").impressions).toBeNull();
  });

  it("frontière : fenêtre révolue mais un jour non collecté", async () => {
    const a = fauxAcces({ joursCollectes: 27 });
    await tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-12-01") });
    expect(cohorte(a, "2026-11-02").impressions).toBeNull();
  });

  it("table des verdicts absente : note et dérogations null, la cohorte est écrite", async () => {
    const a = fauxAcces({ verdictsAbsents: true });
    await tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-12-07") });
    const c = cohorte(a, "2026-11-02");
    expect(c.publies).toBe(1);
    expect(c.noteMoyenne).toBeNull();
    expect(c.derogations).toBeNull();
  });

  it("table des cohortes absente : l'erreur remonte (le worker la traduit en saut)", async () => {
    const a = fauxAcces({ ecritureAbsente: true });
    await expect(
      tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-12-07") }),
    ).rejects.toMatchObject({ code: "P2021" });
  });

  it("ignore les pages d'index du blog", async () => {
    const a = fauxAcces({
      routesPersonnalisees: [
        { pathRendered: "/fr/blog/categorie/ia", createdAt: d("2026-11-03") },
        { pathRendered: "/fr/blog/tag", createdAt: d("2026-11-03") },
      ],
    });
    await tacheInstantaneCohortes({ acces: a, maintenant: () => d("2026-12-07") });
    expect(cohorte(a, "2026-11-02").publies).toBe(0);
  });
});
