import { describe, expect, it, vi } from "vitest";

import { enJour } from "../../ingestion/dates";
import { annulerModification, type TxAnnulation } from "../annuler";
import { tacheMesureEffets, type BaseMesure } from "../mesure-tache";
import { estAnnulable, estMesure, TYPES_ANNULABLES, TYPES_MESURES } from "../types-mesures";

const MAINTENANT = new Date("2026-12-04T09:00:00.000Z");
const ilYa = (jours: number) => new Date(MAINTENANT.getTime() - jours * 24 * 3600 * 1000);
const PAGE = "/fr/faq";
const AUTRES = Array.from({ length: 200 }, (_, i) => `/fr/blog/page-${i}`);

interface Mod {
  id: string;
  cibleType: string;
  cibleId: string;
  url: string | null;
  champ: string;
  etat: string;
  appliqueeLe: Date | null;
  mesureAvant: unknown;
  mesureApres: unknown;
  groupe: string | null;
}

/** `reexploree` : jours après T0 du premier passage du robot (null = jamais repassé). */
function faux(mods: Mod[], reexploree: number | null, perte = false) {
  const ecritures: Array<{ id: string; data: Record<string, unknown> }> = [];
  const fenetres: Array<{ debut: string; fin: string }> = [];
  const prisma = {
    contentGenConfig: { findUnique: async () => ({ value: true }) },
    gscInspection: {
      findFirst: async () =>
        reexploree === null
          ? null
          : { dernierPassageRobot: new Date(mods[0]!.appliqueeLe!.getTime() + reexploree * 864e5) },
    },
    seoModification: {
      findMany: async (a: { where?: { etat?: unknown } }) =>
        a.where?.etat !== undefined
          ? mods.filter((m) => ["appliquee", "mesuree"].includes(m.etat))
          : mods,
      update: async (a: { where: { id: string }; data: Record<string, unknown> }) => {
        ecritures.push({ id: a.where.id, data: a.data });
        const m = mods.find((x) => x.id === a.where.id)!;
        Object.assign(m, a.data);
        return m;
      },
    },
    gscPageJour: {
      groupBy: async (a: {
        where: { date: { gte: Date; lte: Date }; chemin?: { in: string[] } };
      }) => {
        fenetres.push({ debut: enJour(a.where.date.gte), fin: enJour(a.where.date.lte) });
        const jourModif = enJour(mods[0]!.appliqueeLe!);
        return (a.where.chemin?.in ?? [PAGE, ...AUTRES]).map((chemin) => {
          let c = 0;
          let i = 0;
          let ps = 0;
          for (let t = a.where.date.gte.getTime(); t <= a.where.date.lte.getTime(); t += 864e5) {
            const chute = perte && chemin === PAGE && enJour(new Date(t)) >= jourModif;
            c += chute ? 2 : 10;
            i += 100;
            ps += 100 * (chute ? 9 : 5);
          }
          return { chemin, _sum: { clics: c, impressions: i, positionSum: ps } };
        });
      },
    },
  } as unknown as BaseMesure;
  return { prisma, ecritures, fenetres };
}

const mod = (id: string, type: string, joursEcoules: number, extra: Partial<Mod> = {}): Mod => ({
  id,
  cibleType: type,
  cibleId: `${PAGE}#title#2026-11-02`,
  url: PAGE,
  champ: "title",
  etat: "appliquee",
  appliqueeLe: ilYa(joursEcoules),
  mesureAvant: null,
  mesureApres: null,
  groupe: null,
  ...extra,
});

describe("types mesurés", () => {
  it("liste exacte, seul l'article est annulable", () => {
    expect([...TYPES_MESURES]).toEqual([
      "article",
      "page_statique",
      "faq",
      "connaissance",
      "glossaire",
      "ville",
      "offre_emploi",
      "page_corrigee",
      "redirection_301",
    ]);
    expect([...TYPES_ANNULABLES]).toEqual(["article"]);
    expect(estAnnulable("article")).toBe(true);
    for (const t of TYPES_MESURES.filter((x) => x !== "article")) {
      expect(estMesure(t)).toBe(true);
      expect(estAnnulable(t)).toBe(false);
    }
    expect(estMesure("autre")).toBe(false);
  });
});

describe("mesure à partir de la réexploration", () => {
  it("réexploration à J+9 : la fenêtre « après » commence à J+12 et reexploreeLe est noté", async () => {
    const m = mod("r1", "faq", 32);
    const { prisma, ecritures, fenetres } = faux([m], 9);
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler: vi.fn() });
    const jourModif = enJour(m.appliqueeLe!);
    const debut = enJour(new Date(m.appliqueeLe!.getTime() + 12 * 864e5));
    expect(fenetres.some((f) => f.debut === debut)).toBe(true);
    expect(
      fenetres.some((f) => f.debut === enJour(new Date(m.appliqueeLe!.getTime() + 3 * 864e5))),
    ).toBe(false);
    const apres = ecritures.at(-1)!.data["mesureApres"] as { reexploreeLe: string; final: boolean };
    expect(apres.reexploreeLe.slice(0, 10)).toBe(
      enJour(new Date(m.appliqueeLe!.getTime() + 9 * 864e5)),
    );
    expect(apres.final).toBe(true);
    expect(jourModif).toBeTruthy();
  });

  it("sans réexploration avant J+21 : on attend, rien n'est écrit", async () => {
    const { prisma, ecritures } = faux([mod("r2", "article", 15)], null);
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler: vi.fn() });
    expect(ecritures).toHaveLength(0);
  });

  it("sans réexploration à J+21 : non_reexploree, final, jamais neutre ni annulé", async () => {
    const annuler = vi.fn();
    const { prisma, ecritures } = faux(
      [mod("r3", "article", 22, { champ: "metaTitle" })],
      null,
      true,
    );
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler });
    const apres = ecritures.at(-1)!.data["mesureApres"] as {
      verdict: string;
      final: boolean;
      retour?: string;
    };
    expect(apres.verdict).toBe("non_reexploree");
    expect(apres.final).toBe(true);
    expect(apres.retour).toBeUndefined();
    expect(annuler).not.toHaveBeenCalled();
  });

  it.each(["faq", "connaissance", "glossaire", "ville", "offre_emploi", "page_statique"])(
    "%s : perte confirmée, jamais annulé, marqué à revenir",
    async (type) => {
      const annuler = vi.fn().mockResolvedValue({ ok: true });
      const { prisma, ecritures } = faux([mod("t", type, 32)], 0, true);
      await tacheMesureEffets({
        prisma,
        maintenant: () => MAINTENANT,
        annuler,
        alerter: vi.fn().mockResolvedValue(undefined),
      });
      expect(annuler).not.toHaveBeenCalled();
      expect(ecritures.at(-1)!.data["raison"]).toBe("a_revenir");
    },
  );

  it("un article en perte confirmée est toujours annulé (retour_auto allumé)", async () => {
    const annuler = vi.fn().mockResolvedValue({ ok: true });
    const { prisma } = faux([mod("a", "article", 32, { champ: "metaTitle" })], 0, true);
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler });
    expect(annuler).toHaveBeenCalledTimes(1);
  });

  it("un ancien JSON sans reexploreeLe reste lisible et ne demande pas de réexploration", async () => {
    const vide = { clics: 0, impressions: 0, positionSum: 0 };
    const ancien = {
      releves: [{ jour: 21, apres: vide, temoins: [] }],
      verdict: "non_concluant",
      final: false,
    };
    const m = mod("o", "article", 32, {
      champ: "metaTitle",
      mesureAvant: { avant: vide, temoins: [] },
      mesureApres: ancien,
    });
    const { prisma, ecritures } = faux([m], null);
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler: vi.fn() });
    const apres = ecritures.at(-1)!.data["mesureApres"] as {
      releves: Array<{ jour: number }>;
      verdict: string;
    };
    expect(apres.releves.map((r) => r.jour)).toEqual([21, 28]);
    expect(apres.verdict).not.toBe("non_reexploree");
  });
});

describe("annulerModification : types non annulables", () => {
  it.each(["page_statique", "faq", "connaissance", "glossaire", "ville", "offre_emploi"])(
    "%s : refusé sans rien écrire",
    async (type) => {
      const updateMany = vi.fn();
      const tx = {
        seoModification: {
          findUnique: async () => ({
            id: "m",
            cibleType: type,
            cibleId: "x",
            champ: "metaTitle",
            etat: "appliquee",
            avant: { valeur: "a" },
            apres: null,
            hashApres: "h",
            dateAvant: null,
          }),
          updateMany,
        },
        articleTranslation: { findFirst: vi.fn(), updateMany },
        article: { update: vi.fn() },
      } as unknown as TxAnnulation;
      const r = await annulerModification(tx, "m", "mesure_auto");
      expect(r).toEqual({ ok: false, motif: "champ_non_gere" });
      expect(updateMany).not.toHaveBeenCalled();
    },
  );
});
