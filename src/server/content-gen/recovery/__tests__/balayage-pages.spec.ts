/**
 * Balayage des articles figés : les lignes saines ou impossibles à relancer ne consomment plus la
 * fenêtre. Lecture par pages, limite sur les seules relances, lecture totale bornée.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

interface Ligne {
  id: string;
  updatedAt: Date;
  [champ: string]: unknown;
}

const base = vi.hoisted(() => ({ lignes: [] as unknown[], lues: 0 }));

/** Imite la base : tri (updatedAt, id), curseur `AND` et `take`. */
function lire(args: {
  take: number;
  where: { AND?: [{ OR: [unknown, { updatedAt: Date; id: { gt: string } }] }] };
}): Ligne[] {
  const curseur = args.where.AND?.[0].OR[1];
  const page = (base.lignes as Ligne[])
    .filter(
      (l) =>
        !curseur ||
        l.updatedAt > curseur.updatedAt ||
        (l.updatedAt.getTime() === curseur.updatedAt.getTime() && l.id > curseur.id.gt),
    )
    .slice(0, args.take);
  base.lues += page.length;
  return page;
}

vi.mock("@/lib/prisma", () => {
  const prisma: Record<string, unknown> = {
    contentGenJob: {
      // La requête des campagnes supprimées (filtre sur la charge) n'est pas une page : aucune.
      findMany: async (args: Parameters<typeof lire>[0]) =>
        "inputPayload" in args.where ? [] : lire(args),
      findUnique: async () => ({ qualityImprovementAttempts: 0 }),
      updateMany: async () => ({ count: 1 }),
    },
    reviewQueue: { updateMany: async () => ({ count: 0 }) },
  };
  prisma["$transaction"] = async (fn: (tx: unknown) => unknown) => fn(prisma);
  return { prisma };
});

import { DEFAULT_RECOVERY_SETTINGS, sweepStuckJobs } from "../backlog-recovery";

function ligne(id: string, rang: number, surcharge: Record<string, unknown> = {}): Ligne {
  return {
    id,
    updatedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, rang)),
    contentType: "blog_article",
    targetSearchIntent: "informational",
    inputPayload: {},
    retryCount: 0,
    status: "queued",
    errorMessage: null,
    qualityImprovementAttempts: 0,
    ...surcharge,
  };
}

/** `presentes` : clés de tâche vivantes dans la file. `pannes` : la lecture de la clé échoue. */
function file(presentes: ReadonlyArray<string> = [], pannes: ReadonlyArray<string> = []) {
  const add = vi.fn(async (..._args: unknown[]) => ({}));
  const getJob = vi.fn(async (cle: string) => {
    if (pannes.includes(cle)) throw new Error("panne");
    return presentes.includes(cle) ? { getState: async () => "delayed" } : null;
  });
  return { queue: { getJob, add } as never, add };
}

const ids = (add: ReturnType<typeof file>["add"]) =>
  add.mock.calls.map((c) => (c[1] as { contentGenJobId: string }).contentGenJobId);

beforeEach(() => {
  base.lignes = [];
  base.lues = 0;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("balayage des articles figés par pages", () => {
  it("150 reportés bien en file ne cachent pas l'article dont la tâche a disparu", async () => {
    const sains = Array.from({ length: 150 }, (_, i) =>
      ligne(`sain-${String(i).padStart(3, "0")}`, i, {
        errorMessage: "report_plafond_articles: en attente d'une place du jour",
      }),
    );
    base.lignes = [...sains, ligne("perdu", 200)];
    const { queue, add } = file(sains.map((l) => `gen-${l.id}`));

    const r = await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS);

    expect(ids(add)).toEqual(["perdu"]);
    expect(r.requeued).toBe(1);
  });

  it("20 lignes toujours en panne ne bloquent pas la 21e", async () => {
    const pannes = Array.from({ length: 20 }, (_, i) => ligne(`panne-${10 + i}`, i));
    base.lignes = [...pannes, ligne("suivante", 100)];
    const { queue, add } = file(
      [],
      pannes.map((l) => `gen-${l.id}`),
    );

    await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS);

    expect(ids(add)).toEqual(["suivante"]);
  });

  it("la limite porte sur les relances, sans jamais relancer deux fois le même article", async () => {
    base.lignes = Array.from({ length: 250 }, (_, i) => ligne(`l-${1000 + i}`, 0));
    const { queue, add } = file();

    const r = await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS);

    expect(r.requeued).toBe(DEFAULT_RECOVERY_SETTINGS.maxPerTick * 4);
    expect(new Set(ids(add)).size).toBe(ids(add).length);
  });

  it("la lecture totale d'un passage reste bornée", async () => {
    const sains = Array.from({ length: 900 }, (_, i) => ligne(`s-${1000 + i}`, i));
    base.lignes = sains;
    const { queue } = file(sains.map((l) => `gen-${l.id}`));

    await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS);

    expect(base.lues).toBe(600);
  });

  it("une régénération reportée encore en file n'est ni remplacée ni close", async () => {
    base.lignes = [
      ligne("regen", 0, {
        qualityImprovementAttempts: 2,
        retryCount: DEFAULT_RECOVERY_SETTINGS.maxRetries,
      }),
    ];
    const { queue, add } = file(["content-gen-improve-2-regen"]);

    const r = await sweepStuckJobs(queue, DEFAULT_RECOVERY_SETTINGS);

    expect(add).not.toHaveBeenCalled();
    expect(r.closed).toBe(0);
  });
});
