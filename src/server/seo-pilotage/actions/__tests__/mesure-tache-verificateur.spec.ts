import { describe, expect, it, vi } from "vitest";

import { enJour } from "../../ingestion/dates";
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

function faux(opts: { mods: Mod[]; taux: Taux; retourAuto?: unknown }) {
  const ecritures: Array<{ id: string; data: Record<string, unknown> }> = [];
  const prisma = {
    contentGenConfig: {
      findUnique: async (a: { where: { key: string } }) =>
        a.where.key === "retour_auto" && opts.retourAuto !== undefined
          ? { value: opts.retourAuto }
          : null,
    },
    seoModification: {
      findFirst: async () => null,
      findMany: async (a: { where?: { etat?: unknown } }) =>
        a.where?.etat !== undefined
          ? opts.mods.filter((m) => ["appliquee", "mesuree"].includes(m.etat))
          : opts.mods,
      update: async (a: { where: { id: string }; data: Record<string, unknown> }) => {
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
  return { prisma, ecritures };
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

const ENV = { SEO_VERIFICATEUR_ENABLED: "true" };
const lancer = (prisma: BaseMesure, plus: object = {}) =>
  tacheMesureEffets({
    prisma,
    maintenant: () => MAINTENANT,
    annuler: vi.fn(async () => ({ ok: true as const })),
    env: ENV,
    misesAJour: [],
    ...plus,
  });
const apresDe = (m: Mod) =>
  m.mesureApres as {
    releves: Array<{ jour: number }>;
    final: boolean;
    verdict: string;
    verificateur?: { etat: string; jour: number; rapport: number | null; temoins: number };
  };

describe("vérificateur J+7 / J+14 / J+28 (O6)", () => {
  it("éteint : aucun relevé avant J+21", async () => {
    const m = mod("v0", 12);
    const { prisma, ecritures } = faux({ mods: [m], taux: stable });
    await lancer(prisma, { env: {} });
    expect(ecritures).toHaveLength(0);
  });

  it("allumé : J+7 seul, verdict provisoire et chiffré", async () => {
    const m = mod("v1", 12);
    const { prisma } = faux({ mods: [m], taux: stable });
    await lancer(prisma);
    expect(apresDe(m).releves.map((r) => r.jour)).toEqual([7]);
    expect(apresDe(m).final).toBe(false);
    expect(apresDe(m).verificateur).toMatchObject({ etat: "provisoire", jour: 7 });
    expect(apresDe(m).verificateur!.rapport).toBeCloseTo(1, 5);
    expect(apresDe(m).verificateur!.temoins).toBeGreaterThanOrEqual(3);
  });

  it("à J+40 : les trois points, final, perte = nuisible", async () => {
    const m = mod("v2", 40);
    const { prisma } = faux({ mods: [m], taux: chute });
    await lancer(prisma);
    expect(apresDe(m).releves.map((r) => r.jour)).toEqual([7, 14, 28]);
    expect(apresDe(m).final).toBe(true);
    expect(apresDe(m).verificateur).toMatchObject({ etat: "nuisible", jour: 28 });
  });

  it("indéterminé quand les témoins bougent autant que la page", async () => {
    const m = mod("v3", 40);
    const tousMontent: Taux = (_c, jour, jourModif) =>
      jour < jourModif ? { c: 10, i: 100 } : { c: 15, i: 100 };
    const { prisma } = faux({ mods: [m], taux: tousMontent });
    await lancer(prisma);
    expect(apresDe(m).verificateur!.etat).toBe("indetermine");
    expect(apresDe(m).verdict).toBe("non_concluant");
  });

  it("perturbé pendant une mise à jour de Google : ni succès, ni échec, ni retour arrière", async () => {
    const m = mod("v4", 40);
    const { prisma } = faux({ mods: [m], taux: chute, retourAuto: true });
    const annuler = vi.fn(async () => ({ ok: true as const }));
    const jour = jourDe(ilYa(30));
    await lancer(prisma, {
      annuler,
      misesAJour: [{ id: "x", nature: "fond", libelle: "x", debut: jour, fin: jour }],
    });
    expect(apresDe(m).verificateur!.etat).toBe("perturbe");
    expect(apresDe(m).verdict).toBe("non_concluant");
    expect(annuler).not.toHaveBeenCalled();
  });

  it("anciennes lignes J+21 toujours lues : elles finissent à J+28, sans J+7 ni J+14", async () => {
    const m = mod("v5", 25);
    const { prisma } = faux({ mods: [m], taux: stable });
    await lancer(prisma, { env: {} });
    expect(apresDe(m).releves.map((r) => r.jour)).toEqual([21]);
    m.appliqueeLe = ilYa(40);
    await lancer(prisma);
    expect(apresDe(m).releves.map((r) => r.jour)).toEqual([21, 28]);
    expect(apresDe(m).final).toBe(true);
  });

  it("éteint après J+7 : la ligne garde son calendrier et n'est pas finale trop tôt", async () => {
    const m = mod("v6", 12);
    const { prisma } = faux({ mods: [m], taux: stable });
    await lancer(prisma);
    m.appliqueeLe = ilYa(20);
    await lancer(prisma, { env: {} });
    expect(apresDe(m).releves.map((r) => r.jour)).toEqual([7, 14]);
    expect(apresDe(m).final).toBe(false);
  });

  it("une inspection antérieure à la mise en ligne est ignorée", async () => {
    const m = mod("v7", 12);
    const { prisma, ecritures } = faux({ mods: [m], taux: stable });
    await lancer(prisma, { reexploration: async () => null });
    expect(ecritures).toHaveLength(0);
  });
});
