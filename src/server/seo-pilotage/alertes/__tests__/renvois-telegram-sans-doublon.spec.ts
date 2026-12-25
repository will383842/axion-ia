// @vitest-environment node
/**
 * Rencontre de deux lots : les alertes Telegram renvoyées après une panne (541) et l'écart d'identité, mensuel
 * ou quotidien s'il est grave (538). Mêmes jours, même Telegram en panne : rien de perdu, rien en double.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  enPanne: false,
  recus: [] as string[],
  cles: new Map<string, number>(),
}));
/** Comme le vrai `notify` : la clé de dédoublonnage ne survit qu'à un envoi réussi. */
vi.mock("@/server/notifications", () => ({
  notify: async (e: {
    category: string;
    payload: { cle?: string; details?: { legacyBody?: string } };
    dedupKey?: string;
    dedupTtlSec?: number;
  }) => {
    if (e.dedupKey && (h.cles.get(e.dedupKey) ?? 0) > Date.now())
      return { ok: true, deduped: true, channels: {} };
    if (h.enPanne) return { ok: false, channels: { telegram: "failed" } };
    if (e.dedupKey) h.cles.set(e.dedupKey, Date.now() + (e.dedupTtlSec ?? 300) * 1000);
    h.recus.push(e.payload.cle ?? /PR_SEO_NUISIBLE/.exec(e.payload.details?.legacyBody ?? "")![0]);
    return { ok: true, channels: { telegram: "sent" } };
  },
}));

import { tacheMesurePr, type BaseMesurePr } from "../../mesure-pr/tache";
import { tacheAlertes, type DepsAlertes } from "../tache";

const HEURE = 3_600_000;
const DEBUT = Date.parse("2026-04-02T06:00:00Z");
const ENV = {
  CONTENT_PILOTAGE_SEO: "true",
  CONTENT_PILOTAGE_ALERTES: "true",
  ENTITE_SONDE_ENABLED: "true",
  SEO_ALERTES_TELEGRAM_ENABLED: "true",
  SEO_MESURE_PR_ENABLED: "true",
  DATABASE_URL: "postgresql://u:p@db:5432/x",
};

function monde() {
  const redis = new Map<string, number>();
  const ecart = (cle: string, grave: boolean) => ({
    cle,
    titre: cle,
    quoi: "q",
    action: "a",
    ...(grave ? { grave } : {}),
  });
  const releve = {
    releveLe: new Date(DEBUT - 24 * HEURE).toISOString(),
    ecarts: [ecart("entite-siege", false), ecart("entite-fermee", true)],
  };
  const rien = async () => [];
  // Une PR dont la perte est déjà mesurée au premier relevé et confirmée au second.
  const ligne = {
    id: "m1",
    cibleType: "pr",
    cibleId: "10:carrieres",
    champ: "carrieres",
    etat: "appliquee",
    appliqueeLe: new Date("2026-03-01T12:00:00Z"),
    mesureApres: null as unknown,
  };
  const prisma = {
    gscImportRun: { findFirst: async () => null, findMany: rien },
    gscPageJour: {
      findMany: rien,
      groupBy: async (a: { where?: { date?: { gte?: Date; lte?: Date } }; _sum?: object }) => {
        const [de, au] = [a.where?.date?.gte, a.where?.date?.lte];
        if (!de || !au) return [];
        const jours = Math.round((au.getTime() - de.getTime()) / (24 * HEURE)) + 1;
        const apres = de > new Date("2026-03-01");
        const page = (chemin: string, clics: number, position: number) => ({
          chemin,
          _sum: {
            clics: clics * jours,
            impressions: 100 * jours,
            positionSum: 100 * jours * position,
          },
        });
        return [
          page("/fr/carrieres/a", apres ? 1 : 10, apres ? 12 : 5),
          ...Array.from({ length: 40 }, (_, i) => page(`/fr/blog/${i}`, 2, 5)),
        ];
      },
    },
    seoOpportunite: { findMany: rien },
    gscRequete: { findMany: rien },
    gscPageRequeteJour: { groupBy: rien },
    gscInspection: { findMany: rien },
    seoDeploiement: { findMany: rien },
    seoModification: {
      findMany: async () => (ligne.etat === "appliquee" ? [ligne] : []),
      createMany: async () => ({ count: 0 }),
      update: async ({ data }: { data: object }) => Object.assign(ligne, data),
    },
    contentGenConfig: {
      findMany: rien,
      findUnique: async (a: { where: { key: string } }) =>
        a.where.key === "seo_entite_dernier" ? { value: releve } : null,
      upsert: async () => ({}),
    },
    $queryRaw: rien,
  };
  const courriels: string[] = [];
  const deps = {
    prisma: prisma as unknown as DepsAlertes["prisma"],
    redis: {
      set: async (...a: unknown[]) => {
        const cle = String(a[0]);
        if ((redis.get(cle) ?? 0) > Date.now()) return null;
        redis.set(cle, Date.now() + Number(a[3]) * 1000);
        return "OK";
      },
      get: async () => null,
      del: async (...cles: string[]) => cles.forEach((c) => redis.delete(c)),
    },
    envoyer: async (m: { text: string }) => {
      courriels.push(m.text);
      return { messageId: "m" };
    },
    journaliser: async () => undefined,
    env: ENV,
    fetcher: (async () => new Response("")) as typeof fetch,
    pause: async () => undefined,
    lireDepense: async () => null,
  } satisfies DepsAlertes;
  return {
    ligne,
    courriels,
    /** Un jour réel : quatre passages d'alertes, un de mesure des PR. */
    jour: async () => {
      for (let i = 0; i < 4; i++) {
        await tacheAlertes({ ...deps, maintenant: () => new Date() });
        if (i === 1)
          await tacheMesurePr({
            prisma: prisma as unknown as BaseMesurePr,
            env: ENV,
            maintenant: () => new Date(),
          });
        vi.setSystemTime(Date.now() + 6 * HEURE);
      }
    },
  };
}

describe("alertes Telegram renvoyées et écart d'identité", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: DEBUT });
    h.recus.length = 0;
    h.cles.clear();
    h.enPanne = false;
  });
  afterEach(() => void vi.useRealTimers());

  it("Telegram en panne deux jours, puis rétabli : chaque alerte part une fois, aucune en double", async () => {
    const m = monde();
    h.enPanne = true;
    await m.jour();
    await m.jour();
    expect(h.recus).toEqual([]);
    expect(m.ligne.etat).toBe("appliquee");
    h.enPanne = false;
    await m.jour();
    expect([...h.recus].sort()).toEqual(["PR_SEO_NUISIBLE", "entite-fermee"]);
    expect(m.ligne.etat).toBe("mesuree");
    // Ensuite : le rappel quotidien du seul écart grave, jamais la PR une seconde fois.
    await m.jour();
    await m.jour();
    expect(h.recus.filter((x) => x === "PR_SEO_NUISIBLE")).toHaveLength(1);
    expect(h.recus.filter((x) => x === "entite-fermee")).toHaveLength(3);
    // L'écart ordinaire ne passe jamais par Telegram et ne fait qu'un e-mail pour les cinq jours.
    expect(h.recus).not.toContain("entite-siege");
    expect(m.courriels.filter((t) => t.includes("entite-siege"))).toHaveLength(1);
  });
});
