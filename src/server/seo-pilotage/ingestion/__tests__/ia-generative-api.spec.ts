// P-gsc-2 : relevé quotidien « IA générative » de la Search Console.
import { describe, expect, it, vi } from "vitest";
import type { GscLotResultat, GscSearchAnalyticsParams } from "@/server/content-gen/seo/gsc-client";
import {
  CLE_IA_GENERATIVE_API,
  LIGNES_MAX_IA,
  tacheIaGenerativeApi,
  type ValeurIaApi,
} from "../ia-generative-api";

const ALLUME = { SEO_GSC_IA_GENERATIVE_ENABLED: "true" };
const MAINTENANT = () => new Date("2026-12-23T12:00:00Z");

const ligne = (cle: string, impressions: number, clics = 0) => ({
  keys: [cle],
  impressions,
  clicks: clics,
  ctr: 0,
  position: 0,
});
const ok = (rows: ReturnType<typeof ligne>[], extra: Partial<GscLotResultat> = {}) =>
  ({ etat: "ok", rows, complet: true, ...extra }) as GscLotResultat;

function reponses(p: GscSearchAnalyticsParams): GscLotResultat {
  if (p.dimensions[0] === "page")
    return ok([
      ligne("https://axion-ia.com/fr/a?x=1", 4, 1),
      ligne("https://axion-ia.com/fr/a", 6),
    ]);
  return p.scope === "GENERATIVE_AI"
    ? ok([ligne("2026-12-21", 5, 1)], { premierJourIncomplet: "2026-12-22" })
    : ok([ligne("2026-12-21", 50, 4), ligne("2026-12-22", 20, 2)]);
}

function monde() {
  let valeur: unknown = null;
  const prisma = {
    contentGenConfig: {
      upsert: vi.fn(async (a: { where: { key: string }; create: { value: unknown } }) => {
        expect(a.where.key).toBe(CLE_IA_GENERATIVE_API);
        valeur = a.create.value;
        return {};
      }),
    },
  };
  return { prisma: prisma as never, ecrit: () => valeur as ValeurIaApi, p: prisma };
}

describe("tâche gsc-ia-generative", () => {
  it("éteinte : aucun appel", async () => {
    const recherche = vi.fn();
    for (const env of [{}, { SEO_GSC_IA_GENERATIVE_ENABLED: "TRUE" }]) {
      expect(await tacheIaGenerativeApi({ prisma: monde().prisma, recherche, env })).toEqual({
        issue: "saute",
        motif: "eteinte",
      });
    }
    expect(recherche).not.toHaveBeenCalled();
  });

  it("relève jours et pages ; total demandé sans scope ; rien d'autre n'est écrit", async () => {
    const m = monde();
    const appels: GscSearchAnalyticsParams[] = [];
    const r = await tacheIaGenerativeApi({
      prisma: m.prisma,
      env: ALLUME,
      maintenant: MAINTENANT,
      recherche: async (p) => (appels.push(p), reponses(p)),
    });
    expect(r).toEqual({ issue: "fait", sections: 2, indisponibles: 0 });
    expect(appels).toHaveLength(3);
    expect(appels.filter((a) => a.scope === undefined)).toHaveLength(1);
    expect(appels.every((a) => a.dataState === "all")).toBe(true);
    expect(appels[0]).toMatchObject({ startDate: "2026-11-26", endDate: "2026-12-23" });
    expect(appels.find((a) => a.dimensions[0] === "page")?.rowLimit).toBe(LIGNES_MAX_IA);
    const v = m.ecrit();
    expect(v.jours).toEqual({
      etat: "ok",
      tronque: false,
      lignes: [
        {
          jour: "2026-12-21",
          impressions: 5,
          clics: 1,
          totalImpressions: 50,
          totalClics: 4,
          recent: false,
        },
        {
          jour: "2026-12-22",
          impressions: 0,
          clics: 0,
          totalImpressions: 20,
          totalClics: 2,
          recent: true,
        },
      ],
    });
    expect(v.pages).toMatchObject({ lignes: [{ chemin: "/fr/a", impressions: 10, clics: 1 }] });
  });

  it("les requêtes ne sont plus demandées : « non fourni par Google », le reste continue", async () => {
    const m = monde();
    const recherche = vi.fn(async (p: GscSearchAnalyticsParams) => reponses(p));
    await tacheIaGenerativeApi({
      prisma: m.prisma,
      env: ALLUME,
      recherche,
      maintenant: MAINTENANT,
    });
    expect(recherche.mock.calls.some(([p]) => p.dimensions.includes("query"))).toBe(false);
    expect(m.ecrit().requetes).toEqual({ etat: "indisponible", raison: "Non fourni par Google." });
    expect(m.ecrit().pages.etat).toBe("ok");
    expect(m.ecrit().jours.etat).toBe("ok");
  });

  it("400 sur les jours IA : les jours sont « indisponibles », jamais à zéro", async () => {
    const m = monde();
    await tacheIaGenerativeApi({
      prisma: m.prisma,
      env: ALLUME,
      maintenant: MAINTENANT,
      recherche: async (p) =>
        p.scope === "GENERATIVE_AI"
          ? { etat: "erreur", rows: [], complet: false, statut: 400 }
          : reponses(p),
    });
    expect(m.ecrit().jours.etat).toBe("indisponible");
    expect(m.ecrit().pages.etat).toBe("indisponible");
  });

  it("quota, refus d'accès ou panne : saut, rien n'est écrit", async () => {
    for (const etat of ["quota", "refus", "identifiants_absents", "erreur"] as const) {
      const m = monde();
      const recherche = vi.fn(async () => ({ etat, rows: [], complet: false }));
      expect(await tacheIaGenerativeApi({ prisma: m.prisma, env: ALLUME, recherche })).toEqual({
        issue: "saute",
        motif: etat,
      });
      expect(recherche).toHaveBeenCalledTimes(1);
      expect(m.p.contentGenConfig.upsert).not.toHaveBeenCalled();
    }
  });
});
