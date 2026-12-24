import { describe, expect, it, vi } from "vitest";

import { ajouterJours, enDate, enJour } from "../../ingestion/dates";
import { tirerGroupe } from "../mesure";
import { tacheMesureEffets, type BaseMesure } from "../mesure-tache";

const MAINTENANT = new Date("2026-12-04T09:00:00.000Z");
const jourDe = (d: Date) => enJour(d);
const ilYa = (jours: number) => new Date(MAINTENANT.getTime() - jours * 24 * 3600 * 1000);

const PAGE = "/fr/blog/article-traite";
const AUTRES = Array.from({ length: 200 }, (_, i) => `/fr/blog/page-${i}`);

type Taux = (chemin: string, jour: string, jourModif: string) => { c: number; i: number };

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

function faux(opts: {
  mods: Mod[];
  taux: Taux;
  retourAuto?: unknown;
  /** Redirections 301 du registre, vers `url`. */
  arrivees?: Array<{ url: string; appliqueeLe: Date }>;
}) {
  const ecritures: Array<{ id: string; data: Record<string, unknown> }> = [];
  const fermees = new Set<string>();
  const prisma = {
    contentGenConfig: {
      findUnique: async (a: { where: { key: string } }) =>
        a.where.key === "retour_auto" && opts.retourAuto !== undefined
          ? { value: opts.retourAuto }
          : null,
    },
    seoModification: {
      findFirst: async (a: { where: { url: string; appliqueeLe: { gte: Date } } }) =>
        (opts.arrivees ?? []).find(
          (r) => r.url === a.where.url && r.appliqueeLe >= a.where.appliqueeLe.gte,
        ) ?? null,
      findMany: async (a: { where?: { etat?: unknown } }) =>
        a.where?.etat !== undefined
          ? opts.mods.filter((m) => ["appliquee", "mesuree"].includes(m.etat))
          : opts.mods,
      update: async (a: {
        where: { id: string; verdict?: null };
        data: Record<string, unknown>;
      }) => {
        if (a.where.verdict === null && fermees.has(a.where.id))
          throw Object.assign(new Error("absente"), { code: "P2025" });
        ecritures.push({ id: a.where.id, data: a.data });
        const m = opts.mods.find((x) => x.id === a.where.id)!;
        Object.assign(m, a.data);
        return m;
      },
    },
    // Lot 28 : le robot repasse le jour même de la mise en ligne (départ de la fenêtre inchangé).
    gscInspection: {
      findFirst: async (a: { where: { dernierPassageRobot: { gte: Date } } }) => ({
        dernierPassageRobot: a.where.dernierPassageRobot.gte,
      }),
    },
    gscPageJour: {
      groupBy: async (a: {
        where: {
          date: { gte: Date; lte: Date };
          chemin?: { in: string[] };
        };
      }) => {
        const jourModif = jourDe(opts.mods[0]!.appliqueeLe!);
        const chemins = a.where.chemin?.in ?? [PAGE, ...AUTRES];
        const out = [];
        for (const chemin of chemins) {
          let c = 0;
          let i = 0;
          let ps = 0;
          for (let t = a.where.date.gte.getTime(); t <= a.where.date.lte.getTime(); t += 864e5) {
            const r = opts.taux(chemin, jourDe(new Date(t)), jourModif);
            c += r.c;
            i += r.i;
            // Une page qui perd ses clics perd aussi des places (position 9 au lieu de 5).
            ps += r.i * (r.c < 5 && chemin === PAGE ? 9 : 5);
          }
          out.push({ chemin, _sum: { clics: c, impressions: i, positionSum: ps } });
        }
        return out;
      },
    },
  } as unknown as BaseMesure;
  return { prisma, ecritures, fermees };
}

const mod = (id: string, joursEcoules: number, extra: Partial<Mod> = {}): Mod => ({
  id,
  cibleType: "article",
  cibleId: "art-1",
  url: `https://axion-ia.com${PAGE}`,
  champ: "metaDescription",
  etat: "appliquee",
  appliqueeLe: ilYa(joursEcoules),
  mesureAvant: null,
  mesureApres: null,
  groupe: null,
  ...extra,
});

// Les témoins restent stables ; la page traitée s'effondre après la modification.
const chute: Taux = (chemin, jour, jourModif) => {
  if (chemin !== PAGE) return { c: 10, i: 100 };
  return jour < jourModif ? { c: 10, i: 100 } : { c: 2, i: 100 };
};
const stable: Taux = () => ({ c: 10, i: 100 });

describe("tâche mesure-effets (P15 branché)", () => {
  it("rien à mesurer : fait, aucune écriture", async () => {
    const { prisma, ecritures } = faux({ mods: [mod("m0", 5)], taux: stable });
    const annuler = vi.fn();
    const r = await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler });
    expect(r.issue).toBe("fait");
    expect(ecritures).toHaveLength(0);
    expect(annuler).not.toHaveBeenCalled();
  });

  it("tire les témoins avec tirerGroupe et jamais la page traitée", async () => {
    const { prisma, ecritures } = faux({ mods: [mod("m1", 25)], taux: stable });
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler: vi.fn() });
    const avant = ecritures[0]!.data["mesureAvant"] as { temoins: Array<{ chemin: string }> };
    expect(avant.temoins.length).toBeGreaterThanOrEqual(3);
    for (const t of avant.temoins) {
      expect(tirerGroupe(t.chemin)).toBe("temoin");
      expect(t.chemin).not.toBe(PAGE);
    }
    expect(ecritures[0]!.data["groupe"]).toBe("traite");
  });

  it("J+21 seul : relevé enregistré, jamais de retour arrière", async () => {
    const { prisma, ecritures } = faux({ mods: [mod("m2", 25)], taux: chute, retourAuto: true });
    const annuler = vi.fn();
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler });
    const apres = ecritures.at(-1)!.data["mesureApres"] as { releves: unknown[]; final: boolean };
    expect(apres.releves).toHaveLength(1);
    expect(apres.final).toBe(false);
    expect(ecritures.at(-1)!.data["verdict"]).toBeUndefined();
    expect(annuler).not.toHaveBeenCalled();
  });

  it("deux relevés dégradés + retour_auto vrai : retour arrière, une seule fois", async () => {
    const { prisma } = faux({ mods: [mod("m3", 32)], taux: chute, retourAuto: true });
    const annuler = vi.fn().mockResolvedValue({ ok: true });
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler });
    expect(annuler).toHaveBeenCalledTimes(1);
    expect(annuler).toHaveBeenCalledWith("m3");
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler });
    expect(annuler).toHaveBeenCalledTimes(1); // idempotent : déjà mesurée
  });

  it("retour_auto éteint : verdict écrit, aucun retour arrière", async () => {
    for (const valeur of [undefined, false, "true", { actif: false }]) {
      const { prisma, ecritures } = faux({
        mods: [mod("m4", 32)],
        taux: chute,
        ...(valeur === undefined ? {} : { retourAuto: valeur }),
      });
      const annuler = vi.fn();
      await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler });
      expect(annuler).not.toHaveBeenCalled();
      const apres = ecritures.at(-1)!.data["mesureApres"] as { verdict: string; final: boolean };
      expect(apres.verdict).toBe("degradation_confirmee");
      expect(apres.final).toBe(true);
      // Registre unique : verdict, pool et témoins gelés.
      expect(ecritures.at(-1)!.data).toMatchObject({
        verdict: "degradation_confirmee",
        indicateur: "clics",
        pool: "article",
      });
      const gele = ecritures.at(-1)!.data["temoinGele"] as { chemins: string[] };
      expect(gele.chemins.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("sous 300 impressions avant : non concluant, même avec retour_auto", async () => {
    const { prisma, ecritures } = faux({
      mods: [mod("m5", 32)],
      taux: (c, j, m) =>
        c === PAGE ? (j < m ? { c: 1, i: 5 } : { c: 0, i: 5 }) : { c: 10, i: 100 },
      retourAuto: true,
    });
    const annuler = vi.fn();
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler });
    expect(annuler).not.toHaveBeenCalled();
    expect((ecritures.at(-1)!.data["mesureApres"] as { verdict: string }).verdict).toBe(
      "non_concluant",
    );
  });

  it("un conflit au retour arrière est consigné sans lever", async () => {
    const { prisma, ecritures } = faux({ mods: [mod("m6", 32)], taux: chute, retourAuto: true });
    const annuler = vi.fn().mockResolvedValue({ ok: false, motif: "conflit" });
    const r = await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler });
    expect(r.issue).toBe("fait");
    const apres = ecritures.at(-1)!.data["mesureApres"] as { retour: string };
    expect(apres.retour).toBe("conflit");
  });

  describe("page d'arrivée d'une redirection 301 (constat 465)", () => {
    const juger = async (taux: Taux, arrivees: Array<{ url: string; appliqueeLe: Date }>) => {
      const { prisma, ecritures } = faux({ mods: [mod("m8", 32)], taux, arrivees });
      await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler: vi.fn() });
      const data = ecritures.at(-1)!.data;
      expect(data["verdict"]).toBe((data["mesureApres"] as { verdict: string }).verdict);
      return data["verdict"];
    };

    it("clics reçus pendant la mesure : non concluant, donc jamais une preuve du mode auto", async () => {
      expect(await juger(stable, [])).toBe("neutre");
      expect(await juger(stable, [{ url: PAGE, appliqueeLe: ilYa(10) }])).toBe("non_concluant");
    });
    it("redirection juste avant la modification : la fenêtre « avant » est faussée aussi", async () => {
      expect(await juger(stable, [{ url: PAGE, appliqueeLe: ilYa(50) }])).toBe("non_concluant");
    });
    it("redirection ancienne ou vers une autre page : verdict gardé", async () => {
      expect(await juger(stable, [{ url: PAGE, appliqueeLe: ilYa(70) }])).toBe("neutre");
      expect(await juger(stable, [{ url: AUTRES[0]!, appliqueeLe: ilYa(10) }])).toBe("neutre");
    });
    it("une dégradation reste une dégradation : les clics reçus ne l'expliquent pas", async () => {
      expect(await juger(chute, [{ url: PAGE, appliqueeLe: ilYa(10) }])).toBe(
        "degradation_confirmee",
      );
    });
  });

  it("article fusionné PENDANT la mesure : la fermeture n'est jamais écrasée", async () => {
    const { prisma, ecritures, fermees } = faux({ mods: [mod("m9", 32)], taux: chute });
    const { groupBy } = prisma.gscPageJour;
    (prisma.gscPageJour as { groupBy: unknown }).groupBy = async (a: never) => {
      fermees.add("m9"); // la fusion ferme la ligne après sa lecture par le worker
      return groupBy(a);
    };
    const r = await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler: vi.fn() });
    expect(r.issue).toBe("fait");
    expect(ecritures.filter((e) => "mesureApres" in e.data)).toHaveLength(0);
  });

  it("sans URL exploitable : ignorée", async () => {
    const { prisma, ecritures } = faux({ mods: [mod("m7", 32, { url: null })], taux: chute });
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler: vi.fn() });
    expect(ecritures).toHaveLength(0);
  });

  it("utilise des dates UTC cohérentes", () => {
    expect(enDate(ajouterJours("2026-12-04", -3)).toISOString()).toContain("2026-12-01");
  });
});
