import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));

import { enJour } from "../../ingestion/dates";
import { tacheMesureEffets, type BaseMesure } from "../mesure-tache";

const MAINTENANT = new Date("2026-12-04T09:00:00.000Z");
const ilYa = (jours: number) => new Date(MAINTENANT.getTime() - jours * 24 * 3600 * 1000);

const PAGE = "/fr/a-propos";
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
  raison?: string | null;
}

function faux(mods: Mod[], perte: boolean, retourAuto = true) {
  const ecritures: Array<{ id: string; data: Record<string, unknown> }> = [];
  const prisma = {
    contentGenConfig: {
      findUnique: async () => ({ value: retourAuto }),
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
    // Lot 28 : le robot repasse le jour même de la mise en ligne (départ de la fenêtre inchangé).
    gscInspection: {
      findFirst: async (a: { where: { dernierPassageRobot: { gte: Date } } }) => ({
        dernierPassageRobot: a.where.dernierPassageRobot.gte,
      }),
    },
    gscPageJour: {
      groupBy: async (a: {
        where: { date: { gte: Date; lte: Date }; chemin?: { in: string[] } };
      }) => {
        const jourModif = enJour(mods[0]!.appliqueeLe!);
        const chemins = a.where.chemin?.in ?? [PAGE, ...AUTRES];
        return chemins.map((chemin) => {
          let c = 0;
          let i = 0;
          let ps = 0;
          for (let t = a.where.date.gte.getTime(); t <= a.where.date.lte.getTime(); t += 864e5) {
            const apres = enJour(new Date(t)) >= jourModif;
            const chute = perte && chemin === PAGE && apres;
            c += chute ? 2 : 10;
            i += 100;
            ps += 100 * (chute ? 9 : 5);
          }
          return { chemin, _sum: { clics: c, impressions: i, positionSum: ps } };
        });
      },
    },
  } as unknown as BaseMesure;
  return { prisma, ecritures };
}

const mod = (id: string, type: string, extra: Partial<Mod> = {}): Mod => ({
  id,
  cibleType: type,
  cibleId: type === "article" ? "art-1" : `${PAGE}#title#2026-11-02`,
  url: type === "article" ? `https://axion-ia.com${PAGE}` : PAGE,
  champ: type === "article" ? "metaTitle" : "title",
  etat: "appliquee",
  appliqueeLe: ilYa(32),
  mesureAvant: null,
  mesureApres: null,
  groupe: null,
  ...extra,
});

describe("mesure-effets : pages statiques", () => {
  it("page_statique mesurée : relevés J+21 / J+28 écrits", async () => {
    const { prisma, ecritures } = faux([mod("s1", "page_statique")], false);
    const annuler = vi.fn();
    const alerter = vi.fn();
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler, alerter });
    const apres = ecritures.at(-1)!.data["mesureApres"] as { releves: unknown[]; final: boolean };
    expect(apres.releves).toHaveLength(2);
    expect(apres.final).toBe(true);
    expect(alerter).not.toHaveBeenCalled();
    expect(annuler).not.toHaveBeenCalled();
  });

  it("perte confirmée : JAMAIS annuler (même retour_auto vrai), ligne marquée, alerte", async () => {
    const { prisma, ecritures } = faux([mod("s2", "page_statique")], true, true);
    const annuler = vi.fn().mockResolvedValue({ ok: true });
    const alerter = vi.fn().mockResolvedValue(undefined);
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler, alerter });
    expect(annuler).not.toHaveBeenCalled();
    expect(alerter).toHaveBeenCalledTimes(1);
    const a = alerter.mock.calls[0]![0] as { chemin: string; champ: string };
    expect(a).toEqual({ chemin: PAGE, champ: "title" });
    const derniere = ecritures.at(-1)!.data;
    expect(derniere["raison"]).toBe("a_revenir");
    expect((derniere["mesureApres"] as { retour: string }).retour).toBe("a_revenir");
    // Relancée : mesure finale jamais reprise, pas de seconde alerte.
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler, alerter });
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(annuler).not.toHaveBeenCalled();
  });

  it("une alerte qui échoue ne fait pas échouer la tâche", async () => {
    const { prisma } = faux([mod("s3", "page_statique")], true);
    const alerter = vi.fn().mockRejectedValue(new Error("réseau"));
    const r = await tacheMesureEffets({
      prisma,
      maintenant: () => MAINTENANT,
      annuler: vi.fn(),
      alerter,
    });
    expect(r.issue).toBe("fait");
  });

  it("alerte non partie : notée, renvoyée au passage suivant, puis plus jamais", async () => {
    const { prisma, ecritures } = faux([mod("s4", "page_statique")], true);
    const alerter = vi.fn().mockRejectedValueOnce(new Error("réseau")).mockResolvedValue(undefined);
    const passe = () =>
      tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler: vi.fn(), alerter });
    const alerte = () => (ecritures.at(-1)!.data["mesureApres"] as { alerte?: boolean }).alerte;
    await passe();
    expect(alerte()).toBe(false);
    await passe();
    expect(alerter).toHaveBeenCalledTimes(2);
    expect(alerte()).toBe(true);
    await passe();
    expect(alerter).toHaveBeenCalledTimes(2);
  });

  it("Telegram en panne : l'alerte n'est jamais notée comme partie", async () => {
    h.notify.mockResolvedValue({ ok: false, channels: { telegram: "failed" } });
    const { prisma, ecritures } = faux([mod("s5", "page_statique")], true);
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler: vi.fn() });
    expect(h.notify).toHaveBeenCalledTimes(1);
    expect((ecritures.at(-1)!.data["mesureApres"] as { alerte?: boolean }).alerte).toBe(false);
  });

  it("article inchangé : retour arrière par annuler, aucune alerte", async () => {
    const { prisma, ecritures } = faux([mod("a1", "article")], true, true);
    const annuler = vi.fn().mockResolvedValue({ ok: true });
    const alerter = vi.fn();
    await tacheMesureEffets({ prisma, maintenant: () => MAINTENANT, annuler, alerter });
    expect(annuler).toHaveBeenCalledWith("a1");
    expect(alerter).not.toHaveBeenCalled();
    expect(ecritures.at(-1)!.data["raison"]).toBeUndefined();
    expect((ecritures.at(-1)!.data["mesureApres"] as { retour: string }).retour).toBe("annulee");
  });

  it("une page statique du registre n'est jamais un témoin", async () => {
    const { prisma, ecritures } = faux([mod("s4", "page_statique")], false);
    await tacheMesureEffets({
      prisma,
      maintenant: () => MAINTENANT,
      annuler: vi.fn(),
      alerter: vi.fn(),
      cheminsRegistre: AUTRES.slice(0, 150),
    });
    const avant = ecritures.find((e) => e.data["mesureAvant"])!.data["mesureAvant"] as {
      temoins: Array<{ chemin: string }>;
    };
    const interdits = new Set(AUTRES.slice(0, 150));
    expect(avant.temoins.length).toBeGreaterThan(0);
    for (const t of avant.temoins) expect(interdits.has(t.chemin)).toBe(false);
  });
});
