import { describe, expect, it, vi } from "vitest";

import {
  CLE_CONFIG_FAMILLES,
  TAILLE_ECHANTILLON,
  etatDePage,
  familleDe,
  inspectionFamillesActive,
  ouvrirSemaine,
  semaineDe,
  tacheEchantillonFamilles,
  tauxDe,
  tirerEchantillon,
  wilson,
  type EtatFamilles,
} from "../echantillon-familles";
import { magasinQuotaRedis } from "../quota";

const MAINTENANT = () => new Date("2026-12-16T08:12:00Z");
const ENV = { INSPECTION_FAMILLES_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };

/** Magasin de quota en mémoire, au plafond d'usage et au plafond total (mêmes règles que le Lua). */
function magasinMemoire() {
  const h: Record<string, number> = {};
  return {
    h,
    m: {
      reserver: vi.fn(async (_c: string, usage: string, n: number, pu: number, pt: number) => {
        const total = Object.values(h).reduce((a, b) => a + b, 0);
        const ok = Math.max(0, Math.min(n, pu - (h[usage] ?? 0), pt - total));
        h[usage] = (h[usage] ?? 0) + ok;
        return ok;
      }),
    },
  };
}

const chemins = (prefixe: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${prefixe}-${i}`);

function prismaFaux(lignes: string[], etat: unknown = null) {
  const upsert = vi.fn().mockResolvedValue({});
  return {
    upsert,
    prisma: {
      seoUrlConnue: { findMany: vi.fn().mockResolvedValue(lignes.map((chemin) => ({ chemin }))) },
      contentGenConfig: {
        findUnique: vi.fn().mockResolvedValue(etat ? { value: etat } : null),
        upsert,
      },
    } as never,
  };
}

const PASS = { etat: "ok", resultat: { verdict: "PASS", couverture: "Indexed" } } as const;
const NON_INDEXEE = {
  etat: "ok",
  resultat: {
    verdict: "NEUTRAL",
    couverture: "Crawled - currently not indexed",
    dernierPassageRobot: new Date("2026-12-01T00:00:00Z"),
  },
} as const;

describe("P-dc-7 · fonctions pures", () => {
  it("interrupteur : seul « true » exact, et le pilotage SEO allumé", () => {
    expect(inspectionFamillesActive(ENV)).toBe(true);
    for (const v of [undefined, "1", "TRUE", " true"]) {
      expect(inspectionFamillesActive({ ...ENV, INSPECTION_FAMILLES_ENABLED: v as string })).toBe(
        false,
      );
    }
    expect(inspectionFamillesActive({ INSPECTION_FAMILLES_ENABLED: "true" })).toBe(false);
  });

  it("familles par motif d'URL", () => {
    expect(familleDe("/fr/connaissances/kb-fact-123-fr")).toBe("kb_fact");
    expect(familleDe("/fr/glossaire/llm")).toBe("glossaire");
    expect(familleDe("/fr/audit/par-ville/lyon")).toBe("service_ville");
    expect(familleDe("/fr/tarifs")).toBeNull();
  });

  it("tirage : 30 par famille, stable, indépendant de l'ordre, change avec la semaine", () => {
    const toutes = chemins("/fr/glossaire/m", 200);
    const a = tirerEchantillon(toutes, "2026-12-14", "glossaire");
    const b = tirerEchantillon([...toutes].reverse(), "2026-12-14", "glossaire");
    expect(a).toHaveLength(TAILLE_ECHANTILLON);
    expect(b).toEqual(a);
    expect(tirerEchantillon(toutes, "2026-12-21", "glossaire")).not.toEqual(a);
    expect(tirerEchantillon(chemins("/x", 5), "s", "f")).toHaveLength(5);
  });

  it("semaine = lundi", () => {
    expect(semaineDe(new Date("2026-12-16T08:00:00Z"))).toBe("2026-12-14");
    expect(semaineDe(new Date("2026-12-20T23:00:00Z"))).toBe("2026-12-14");
  });

  it("états de couverture", () => {
    expect(etatDePage("PASS", "Submitted and indexed")).toBe("indexee");
    expect(etatDePage("NEUTRAL", "Crawled - currently not indexed")).toBe("exploree_non_indexee");
    expect(etatDePage("NEUTRAL", "Explorée, actuellement non indexée")).toBe(
      "exploree_non_indexee",
    );
    expect(etatDePage("NEUTRAL", "Discovered - currently not indexed")).toBe("autre_non_indexee");
    expect(etatDePage(null, null)).toBe("inconnu");
  });

  it("Wilson : valeurs de référence, bornes dans [0, 1], null sans inspection", () => {
    const w = wilson(15, 30)!;
    expect(w.bas).toBeCloseTo(0.332, 2);
    expect(w.haut).toBeCloseTo(0.668, 2);
    expect(wilson(0, 30)!.bas).toBe(0);
    expect(wilson(30, 30)!.haut).toBe(1);
    expect(wilson(0, 0)).toBeNull();
    expect(tauxDe([]).taux).toBeNull();
  });

  it("bascule de semaine : la précédente rejoint l'historique", () => {
    const prec: EtatFamilles = {
      semaine: "2026-12-07",
      familles: {
        faq: {
          tires: ["/fr/faq/a"],
          releves: [
            {
              chemin: "/fr/faq/a",
              etat: "exploree_non_indexee",
              inspecteLe: "x",
              dernierPassage: null,
            },
          ],
        },
      },
      historique: [],
    };
    const n = ouvrirSemaine(prec, "2026-12-14");
    expect(n.familles).toEqual({});
    expect(n.historique[0]!.familles["faq"]!.taux).toBe(1);
    expect(ouvrirSemaine(prec, "2026-12-07")).toBe(prec);
  });
});

describe("P-dc-7 · tâche", () => {
  const deps = (over: Partial<Parameters<typeof tacheEchantillonFamilles>[0]> = {}) => ({
    attendre: async () => undefined,
    maintenant: MAINTENANT,
    env: ENV,
    ...over,
  });

  it("éteinte : saute avant toute lecture", async () => {
    const { prisma } = prismaFaux([]);
    const inspecter = vi.fn();
    const r = await tacheEchantillonFamilles({
      prisma,
      magasinQuota: magasinMemoire().m,
      inspecter,
      ...deps({ env: {} }),
    });
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(
      (prisma as never as { seoUrlConnue: { findMany: () => void } }).seoUrlConnue.findMany,
    ).not.toHaveBeenCalled?.();
    expect(inspecter).not.toHaveBeenCalled();
  });

  it("inspecte l'échantillon sous le quota « familles » (50) et le range dans la clé de la tâche", async () => {
    const { prisma, upsert } = prismaFaux([
      ...chemins("/fr/glossaire/m", 100),
      ...chemins("/fr/faq/q", 100),
      "/fr/tarifs",
    ]);
    const { m, h } = magasinMemoire();
    const inspecter = vi.fn().mockResolvedValue(PASS);
    const r = await tacheEchantillonFamilles({ prisma, magasinQuota: m, inspecter, ...deps() });
    // 60 adresses à relever, mais le quota du jour est de 50 : le reste attend demain.
    expect(r).toMatchObject({ issue: "fait", inspectees: 50, restantes: 10, arret: "quota_jour" });
    expect(h["familles"]).toBe(50);
    expect(inspecter).toHaveBeenCalledTimes(50);
    expect(
      inspecter.mock.calls.every(([u]) => String(u).startsWith("https://axion-ia.com/fr/")),
    ).toBe(true);
    const arg = upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ key: CLE_CONFIG_FAMILLES });
    expect(arg.update.value.semaine).toBe("2026-12-14");
    expect(arg.update.value.familles["glossaire"].tires).toHaveLength(30);
  });

  it("le lendemain, reprend l'échantillon de la semaine sans rien réinspecter", async () => {
    const lignes = [...chemins("/fr/glossaire/m", 100), ...chemins("/fr/faq/q", 100)];
    const un = prismaFaux(lignes);
    const m1 = magasinMemoire();
    await tacheEchantillonFamilles({
      prisma: un.prisma,
      magasinQuota: m1.m,
      inspecter: vi.fn().mockResolvedValue(PASS),
      ...deps(),
    });
    const etat1 = un.upsert.mock.calls[0]![0].update.value;
    const deux = prismaFaux(lignes, etat1);
    const inspecter2 = vi.fn().mockResolvedValue(NON_INDEXEE);
    const r = await tacheEchantillonFamilles({
      prisma: deux.prisma,
      magasinQuota: magasinMemoire().m,
      inspecter: inspecter2,
      ...deps({ maintenant: () => new Date("2026-12-17T08:12:00Z") }),
    });
    expect(r).toMatchObject({ issue: "fait", inspectees: 10, restantes: 0, arret: "fini" });
    const etat2 = deux.upsert.mock.calls[0]![0].update.value;
    for (const nom of ["glossaire", "faq"]) {
      expect(etat2.familles[nom].releves).toHaveLength(30);
      expect(
        new Set(etat2.familles[nom].releves.map((x: { chemin: string }) => x.chemin)).size,
      ).toBe(30);
    }
    // Le `lastCrawlTime` est gardé pour juger une correction (O §11.4).
    const non = Object.values<{ releves: Array<{ etat: string; dernierPassage: string | null }> }>(
      etat2.familles,
    )
      .flatMap((f) => f.releves)
      .find((x) => x.etat === "exploree_non_indexee");
    expect(non?.dernierPassage).toBe("2026-12-01T00:00:00.000Z");
  });

  it("quota Google épuisé ou erreurs de suite : arrêt net, état enregistré", async () => {
    const { prisma, upsert } = prismaFaux(chemins("/fr/faq/q", 40));
    const r = await tacheEchantillonFamilles({
      prisma,
      magasinQuota: magasinMemoire().m,
      inspecter: vi.fn().mockResolvedValue({ etat: "quota" }),
      ...deps(),
    });
    expect(r).toMatchObject({ issue: "fait", inspectees: 0, arret: "quota_google" });
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it("des adresses toujours refusées ne bloquent pas la suite de la semaine", async () => {
    const lignes = chemins("/fr/faq/q", 40);
    const refusees = new Set(tirerEchantillon(lignes, "2026-12-14", "faq").slice(0, 6));
    const inspecter = vi.fn(async (u: string) =>
      refusees.has(new URL(u).pathname) ? ({ etat: "erreur" } as const) : PASS,
    );
    const un = prismaFaux(lignes);
    const passer = (prisma: never) =>
      tacheEchantillonFamilles({ prisma, magasinQuota: magasinMemoire().m, inspecter, ...deps() });
    expect(await passer(un.prisma)).toMatchObject({ inspectees: 0, arret: "erreurs_de_suite" });
    const deux = prismaFaux(lignes, un.upsert.mock.calls[0]![0].create.value);
    expect(await passer(deux.prisma)).toMatchObject({ inspectees: 24 });
  });

  it("le quota réel Redis : la part « familles » est bornée à 50 par jour", async () => {
    const h: Record<string, number> = {};
    const redis = {
      eval: vi.fn(
        async (
          _s: string,
          _k: number,
          _c1: string,
          _c2: string,
          usage: string,
          n: number,
          pu: number,
          pt: number,
        ) => {
          const total = Object.values(h).reduce((a, b) => a + b, 0);
          const ok = Math.max(0, Math.min(n, pu - (h[usage] ?? 0), pt - total));
          h[usage] = (h[usage] ?? 0) + ok;
          return ok;
        },
      ),
    };
    const m = magasinQuotaRedis(redis as never);
    const { reserverInspections } = await import("../quota");
    expect(
      await reserverInspections(m, "familles", 500, MAINTENANT(), { famillesActif: true }),
    ).toBe(50);
    expect(await reserverInspections(m, "familles", 1, MAINTENANT(), { famillesActif: true })).toBe(
      0,
    );
  });
});
