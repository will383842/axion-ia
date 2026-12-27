import { MARQUEUR_DEROGATION } from "@/server/content-gen/publication/derogation-totale";
import { describe, expect, it, vi } from "vitest";

vi.mock("bullmq", () => ({ Queue: vi.fn() }));

import {
  DELAI_GRACE_MS,
  PLAFOND_RATTRAPAGE,
  compterFichesARattraper,
  conditionFichesARattraper,
  conditionFichesMisesDeCote,
  listerFichesARattraper,
  listerFichesMisesDeCote,
  rattraperPublications,
  retoucheLeDe,
  type PortRattrapage,
} from "../rattrapage-publication";

type Fiche = ReturnType<typeof F>;
function port(
  fiches: Fiche,
  publies: string[] = [],
): PortRattrapage & { findMany: ReturnType<typeof vi.fn> } {
  const findMany = vi.fn(async () => fiches);
  return {
    findMany,
    reviewQueue: { findMany },
    article: { findMany: vi.fn(async () => publies.map((j) => ({ generatedByJobId: j }))) },
  } as never;
}
const F = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `r${i}`,
    jobId: `j${i}`,
    job: {
      contentType: "blog_article",
      createdAt: new Date("2026-12-01"),
      outputJsonRaw: { title: `T${i}`, bodyHtml: "<p>Texte neutre.</p>" },
    },
  }));

interface Condition {
  status: string;
  promotedToTier1At: unknown;
  reviewedAt: { lt: Date };
  OR: Array<{
    reviewNotes?: { startsWith: string };
    job: {
      status: { in: string[] };
      outputBlogPostId: unknown;
      NOT: { contentType: { in: string[] }; createdAt: { lt: Date } };
    };
  }>;
}

describe("conditionFichesARattraper", () => {
  it("approuvées, non promues, jamais publiées, hors délai de grâce", () => {
    const now = new Date("2026-12-16T10:00:00Z");
    const c = conditionFichesARattraper(now) as unknown as Condition;
    expect(c.status).toBe("approved");
    expect(c.promotedToTier1At).toBeNull();
    expect(c.reviewedAt.lt.getTime()).toBe(now.getTime() - DELAI_GRACE_MS);
    expect(c.OR[0]!.job.status.in).toEqual(["needs_review", "approved", "publishing"]);
    expect(c.OR[0]!.job.outputBlogPostId).toBeNull();
    // Quarantaine : seulement avec la marque de « Publier quand même ».
    expect(c.OR[1]!.job.status.in).toEqual(["quarantined_critical", "quarantined_factcheck"]);
    expect(c.OR[1]!.reviewNotes?.startsWith).toBe(MARQUEUR_DEROGATION);
    expect(c.OR).toHaveLength(2);
  });

  it("exclut les actualités RSS de plus de 7 jours (NOT) et les met de côté (condition miroir)", () => {
    const now = new Date("2026-12-16T10:00:00Z");
    const coupure = new Date(now.getTime() - 7 * 86_400_000);
    const pub = conditionFichesARattraper(now) as unknown as Condition;
    for (const branche of pub.OR) {
      expect(branche.job.NOT.contentType.in).toEqual(["blog_from_rss"]);
      expect(branche.job.NOT.createdAt.lt.getTime()).toBe(coupure.getTime());
    }
    const cote = conditionFichesMisesDeCote(now) as unknown as {
      job: { contentType: { in: string[] }; createdAt: { lt: Date } };
    };
    expect(cote.job.contentType.in).toEqual(["blog_from_rss"]);
    expect(cote.job.createdAt.lt.getTime()).toBe(coupure.getTime());
  });
});

describe("listes détaillées", () => {
  it("renvoie titre, type et date ; compte seulement les publiables", async () => {
    const db = port(F(3), ["j1"]);
    const l = await listerFichesARattraper(db, 10);
    expect(l.map((f) => f.titre)).toEqual(["T0", "T2"]);
    expect(l[0]).toMatchObject({ contentType: "blog_article" });
    expect(await compterFichesARattraper(db)).toEqual({ nombre: 2, plafonne: false });
    expect((await listerFichesMisesDeCote(db, 10)).length).toBe(2);
  });
});

describe("rattraperPublications", () => {
  it("enfile chaque fiche sans publication, ignore celles déjà publiées (article) ou déjà en file", async () => {
    const db = port(F(4), ["j3"]);
    const enfiler = vi.fn(async (_id: string) => undefined);
    const enVol = vi.fn(async (id: string) => id === "r1");
    const b = await rattraperPublications(db, { enfiler, enVol });
    expect(enfiler.mock.calls.map((c) => c[0])).toEqual(["r0", "r2"]);
    expect(b).toMatchObject({ enfilees: 2, dejaEnFile: 1, echecs: 0, arretRedis: false });
  });

  it("idempotent : un second passage sans fiche restante n'enfile rien", async () => {
    const enfiler = vi.fn(async () => undefined);
    const b = await rattraperPublications(port([]), { enfiler, enVol: async () => false });
    expect(enfiler).not.toHaveBeenCalled();
    expect(b.enfilees).toBe(0);
  });

  it("redis_delai : arrêt immédiat, le reste compté en échec, une seule erreur signalée", async () => {
    const enfiler = vi.fn(async () => {
      throw new Error("redis_delai : add sans réponse en 8000 ms");
    });
    const signaler = vi.fn();
    const b = await rattraperPublications(port(F(5)), {
      enfiler,
      enVol: async () => false,
      signaler,
    });
    expect(enfiler).toHaveBeenCalledTimes(1);
    expect(signaler).toHaveBeenCalledTimes(1);
    expect(b).toMatchObject({ enfilees: 0, echecs: 5, arretRedis: true });
    expect(b.premiereErreur).toMatch(/redis_delai/);
  });

  it("redis_absent au contrôle d'état : arrêt aussi", async () => {
    const enVol = vi.fn(async () => {
      throw new Error("redis_absent : file injoignable");
    });
    const b = await rattraperPublications(port(F(3)), { enfiler: vi.fn(), enVol });
    expect(enVol).toHaveBeenCalledTimes(1);
    expect(b).toMatchObject({ echecs: 3, arretRedis: true });
  });

  it("autre erreur : la fiche est en échec, le lot continue", async () => {
    const enfiler = vi.fn().mockRejectedValueOnce(new Error("boum")).mockResolvedValue(undefined);
    const b = await rattraperPublications(port(F(3)), { enfiler, enVol: async () => false });
    expect(b).toMatchObject({ enfilees: 2, echecs: 1, arretRedis: false });
  });

  it("plafonne le passage", async () => {
    const db = port(F(3));
    await rattraperPublications(db, { enfiler: vi.fn(), enVol: async () => false });
    expect((db.findMany.mock.calls[0] as unknown as [{ take: number }])[0].take).toBe(
      PLAFOND_RATTRAPAGE,
    );
  });
});

describe("compterFichesARattraper", () => {
  it("compte hors fiches déjà publiées", async () => {
    expect(await compterFichesARattraper(port(F(3), ["j0"]))).toEqual({
      nombre: 2,
      plafonne: false,
    });
  });
});

describe("retoucheLeDe", () => {
  it("rend la date valide, ignore une date invalide ou absente", () => {
    expect(retoucheLeDe({ retoucheChargeeLe: "2026-12-10T00:00:00.000Z" })).toBe(
      "2026-12-10T00:00:00.000Z",
    );
    expect(retoucheLeDe({ retoucheChargeeLe: "pas une date" })).toBeNull();
    expect(retoucheLeDe({ retoucheChargeeLe: 42 })).toBeNull();
    expect(retoucheLeDe({ title: "T" })).toBeNull();
    expect(retoucheLeDe(null)).toBeNull();
  });
});
