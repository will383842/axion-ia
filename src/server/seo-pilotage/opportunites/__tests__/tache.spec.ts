import { describe, expect, it } from "vitest";

import { ajouterJours, enDate } from "../../ingestion/dates";
import { lundiDe, tacheOpportunites, type BaseOpportunites } from "../tache";

// Jeudi 2026-12-03 : la fenêtre finit le mercredi 2026-12-02 ; lundi de la semaine = 2026-11-30.
const MAINTENANT = new Date("2026-12-03T09:00:00.000Z");
const FIN = "2026-12-02";

interface Ligne {
  chemin: string;
  requeteId: number;
  jour: string;
  clics: number;
  impressions: number;
  position: number;
}

function faux(opts: {
  lignes: Ligne[];
  textes: Record<number, string>;
  joursReussis?: number;
  /** Le worker est coupé après N écritures. */
  coupeApres?: number;
}) {
  const runs = Array.from({ length: opts.joursReussis ?? 120 }, (_, i) => ({
    jour: enDate(ajouterJours(FIN, -i)),
  }));
  const stock = new Map<
    string,
    {
      semaine: Date;
      detecteur: string;
      cible: string;
      etat: string;
      priorite: number;
      details: unknown;
    }
  >();
  let ecritures = 0;
  const table = (ou: typeof stock) => ({
    upsert: async (a: {
      where: { semaine_detecteur_cible: { semaine: Date; detecteur: string; cible: string } };
      update: { priorite: number; details: unknown };
      create: {
        semaine: Date;
        detecteur: string;
        cible: string;
        priorite: number;
        details: unknown;
      };
    }) => {
      if (ecritures === opts.coupeApres) throw new Error("worker coupé");
      ecritures++;
      const w = a.where.semaine_detecteur_cible;
      const k = `${w.semaine.toISOString()}|${w.detecteur}|${w.cible}`;
      const cur = ou.get(k);
      if (cur) Object.assign(cur, a.update);
      else ou.set(k, { ...a.create, etat: "ouverte" });
    },
  });
  const prisma = {
    // Comme PostgreSQL : seul ce qui passe par `tx` est annulé quand la transaction est coupée.
    $transaction: async (f: (tx: unknown) => Promise<unknown>): Promise<unknown> => {
      const brouillon = new Map([...stock].map(([k, v]) => [k, { ...v }]));
      const r = await f({ ...prisma, seoOpportunite: table(brouillon) });
      for (const [k, v] of brouillon) stock.set(k, v);
      return r;
    },
    gscImportRun: {
      findMany: async () => runs,
      findFirst: async () => ({ jour: runs[runs.length - 1]!.jour }),
    },
    gscPageRequeteJour: {
      groupBy: async (a: { where: { date: { gte: Date; lte: Date } } }) => {
        const m = new Map<
          string,
          { chemin: string; requeteId: number; c: number; i: number; p: number }
        >();
        for (const l of opts.lignes) {
          const d = enDate(l.jour).getTime();
          if (d < a.where.date.gte.getTime() || d > a.where.date.lte.getTime()) continue;
          const k = `${l.chemin}|${l.requeteId}`;
          const cur = m.get(k) ?? { chemin: l.chemin, requeteId: l.requeteId, c: 0, i: 0, p: 0 };
          cur.c += l.clics;
          cur.i += l.impressions;
          cur.p += l.position * l.impressions;
          m.set(k, cur);
        }
        return [...m.values()].map((v) => ({
          chemin: v.chemin,
          requeteId: v.requeteId,
          _sum: { clics: v.c, impressions: v.i, positionSum: v.p },
        }));
      },
    },
    gscPageJour: {
      groupBy: async (a: { where: { date: { gte: Date; lte: Date } } }) => {
        const m = new Map<string, { c: number; i: number; p: number }>();
        for (const l of opts.lignes) {
          const d = enDate(l.jour).getTime();
          if (d < a.where.date.gte.getTime() || d > a.where.date.lte.getTime()) continue;
          const cur = m.get(l.chemin) ?? { c: 0, i: 0, p: 0 };
          cur.c += l.clics;
          cur.i += l.impressions;
          cur.p += l.position * l.impressions;
          m.set(l.chemin, cur);
        }
        return [...m].map(([chemin, v]) => ({
          chemin,
          _sum: { clics: v.c, impressions: v.i, positionSum: v.p },
        }));
      },
    },
    gscRequete: {
      findMany: async (a: { where: { id: { in: number[] } } }) =>
        a.where.id.in
          .filter((id) => opts.textes[id] !== undefined)
          .map((id) => ({ id, texte: opts.textes[id]! })),
    },
    siteRoute: { findMany: async () => [] },
    seoOpportunite: table(stock),
  };
  return { prisma: prisma as unknown as BaseOpportunites, stock, ecritures: () => ecritures };
}

/** Une requête en position 8, vue chaque semaine : « quasi gagnante » (détecteur a). */
function quasiGagnante(): Ligne[] {
  const l: Ligne[] = [];
  for (let i = 0; i < 28; i++) {
    l.push({
      chemin: "/fr/blog/exemple",
      requeteId: 1,
      jour: ajouterJours(FIN, -i),
      clics: 0,
      impressions: 20,
      position: 8,
    });
  }
  return l;
}

describe("tâche opportunités", () => {
  it("lundiDe : lundi de la semaine ISO", () => {
    expect(lundiDe("2026-12-03")).toBe("2026-11-30");
    expect(lundiDe("2026-11-30")).toBe("2026-11-30");
    expect(lundiDe("2026-12-06")).toBe("2026-11-30");
  });

  it("écrit une opportunité, sans le texte de la requête", async () => {
    const f = faux({ lignes: quasiGagnante(), textes: { 1: "texte secret de requête" } });
    const r = await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    expect(r.issue).toBe("fait");
    expect(f.stock.size).toBeGreaterThan(0);
    for (const [k, v] of f.stock) {
      expect(k).toContain("2026-11-30");
      expect(JSON.stringify(v)).not.toContain("texte secret");
      expect(v.cible.startsWith("/fr/blog/exemple")).toBe(true);
      expect((v.details as Record<string, unknown>)["requeteId"]).toBe(1);
    }
  });

  it("une page dont l'adresse cite Grenoble (siège) est enregistrée comme les autres", async () => {
    const chemin = "/fr/blog/exemple-grenoble";
    const lignes = quasiGagnante().map((l) => ({ ...l, chemin }));
    const f = faux({ lignes, textes: { 1: "formation ia grenoble" } });
    await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    expect([...f.stock.values()].some((v) => v.cible.startsWith(chemin))).toBe(true);
  });

  it("idempotence : deux passages la même semaine = les mêmes lignes", async () => {
    const f = faux({ lignes: quasiGagnante(), textes: { 1: "requête" } });
    await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    const avant = JSON.stringify([...f.stock]);
    await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    expect(JSON.stringify([...f.stock])).toBe(avant);
    expect(f.ecritures()).toBe(2 * f.stock.size);
  });

  it("passage coupé en route : rien de la semaine n'est écrit, l'écran garde la semaine d'avant", async () => {
    const lignes = ["/fr/blog/a", "/fr/blog/b"].flatMap((chemin, n) =>
      quasiGagnante().map((l) => ({ ...l, chemin, requeteId: n + 1 })),
    );
    const f = faux({ lignes, textes: { 1: "formation ia", 2: "audit ia" }, coupeApres: 1 });
    await expect(
      tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT }),
    ).rejects.toThrow("worker coupé");
    expect(f.ecritures()).toBe(1);
    expect(f.stock.size).toBe(0);
  });

  it("le recalcul ne rouvre pas une décision humaine (etat conservé)", async () => {
    const f = faux({ lignes: quasiGagnante(), textes: { 1: "requête" } });
    await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    for (const v of f.stock.values()) v.etat = "ecartee";
    await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    expect([...f.stock.values()].every((v) => v.etat === "ecartee")).toBe(true);
  });

  it("une autre semaine ajoute des lignes, sans toucher à celles de la précédente", async () => {
    const f = faux({ lignes: quasiGagnante(), textes: { 1: "requête" } });
    await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    const n = f.stock.size;
    await tacheOpportunites({
      prisma: f.prisma,
      maintenant: () => new Date("2026-12-03T09:00:00.000Z"),
    });
    expect(f.stock.size).toBe(n);
  });

  it("historique incomplet : saute, aucune écriture", async () => {
    const f = faux({ lignes: quasiGagnante(), textes: { 1: "requête" }, joursReussis: 10 });
    const r = await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    expect(r).toEqual({ issue: "saute", motif: "historique_incomplet" });
    expect(f.ecritures()).toBe(0);
  });

  it("aucune ligne assez visible : saute", async () => {
    const f = faux({ lignes: [], textes: {} });
    const r = await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    expect(r).toEqual({ issue: "saute", motif: "aucune_ligne" });
    expect(f.ecritures()).toBe(0);
  });

  it("requête dont le texte a été purgé : ignorée, jamais écrite sans identifiant", async () => {
    const f = faux({ lignes: quasiGagnante(), textes: {} });
    const r = await tacheOpportunites({ prisma: f.prisma, maintenant: () => MAINTENANT });
    expect(f.stock.size).toBe(0);
    expect(r.issue).toBe("saute");
  });
});
