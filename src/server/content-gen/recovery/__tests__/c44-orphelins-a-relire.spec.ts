/**
 * C44 (lot B) : le balayage rend une fiche À RELIRE à un article sans fiche, sans doublon, et
 * n'approuve jamais. Fausse base : `jobId` unique sur la fiche, comme en base.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  fiches: new Map<string, Record<string, unknown>>(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    // Transaction : tout ou rien (les fiches et les statuts reviennent en cas d'erreur).
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown): Promise<unknown> => {
      const fiches = new Map(h.fiches);
      const jobs = h.jobs.map((j) => ({ ...j }));
      try {
        return await fn(prisma);
      } catch (e) {
        h.fiches = fiches;
        h.jobs = jobs;
        throw e;
      }
    }),
    contentGenJob: {
      // Lecture volontairement périmée possible : la liste est lue avant toute écriture.
      findMany: vi.fn(async () =>
        h.jobs.filter((j) => !h.fiches.has(j["id"] as string)).map((j) => ({ ...j })),
      ),
      updateMany: vi.fn(async (a: { where: { id: string; status: string }; data: object }) => {
        const j = h.jobs.find((x) => x["id"] === a.where.id && x["status"] === a.where.status);
        if (j) Object.assign(j, a.data);
        return { count: j ? 1 : 0 };
      }),
    },
    reviewQueue: {
      createMany: vi.fn(async (a: { data: Array<{ jobId: string }>; skipDuplicates: boolean }) => {
        let count = 0;
        for (const d of a.data) {
          if (h.fiches.has(d.jobId)) {
            if (!a.skipDuplicates) throw new Error("unique jobId");
            continue;
          }
          h.fiches.set(d.jobId, d);
          count++;
        }
        return { count };
      }),
    },
  };
  return { prisma };
});

import { estUnArticle, sweepNeedsReviewSansFiche } from "../backlog-recovery";

const ARTICLE = {
  title: "Titre",
  bodyHtml: "<p>Texte</p>",
  chaine: { issue: "a_relire" },
};
const job = (id: string, status: string, outputJsonRaw: unknown) => ({
  id,
  status,
  outputJsonRaw,
  idempotencyKey: `cle-${id}`,
  inputPayload: {},
});

beforeEach(() => {
  h.jobs = [];
  h.fiches.clear();
});

describe("article sans fiche", () => {
  it.each(["needs_review", "approved", "failed"])(
    "job « %s » : fiche À RELIRE, jamais approuvée, job en relecture",
    async (statut) => {
      h.jobs = [job("j1", statut, ARTICLE)];
      expect(await sweepNeedsReviewSansFiche()).toBe(1);
      expect(h.fiches.get("j1")).toMatchObject({ jobId: "j1", status: "pending" });
      expect(h.fiches.get("j1")).not.toHaveProperty("reviewedBy");
      expect(h.jobs[0]!["status"]).toBe("needs_review");
    },
  );

  it("`{ chaine }` seul, titre ou corps vide : aucune fiche", async () => {
    h.jobs = [
      job("j1", "needs_review", { chaine: { issue: "a_trancher" } }),
      job("j2", "needs_review", { title: "  ", bodyHtml: "<p>x</p>" }),
      job("j3", "needs_review", { title: "T", bodyHtml: " " }),
    ];
    expect(await sweepNeedsReviewSansFiche()).toBe(0);
    expect(h.fiches.size).toBe(0);
  });

  it("un article de la chaîne est un article", () => {
    expect(estUnArticle(ARTICLE)).toBe(true);
    expect(estUnArticle({ chaine: { issue: "a_relire" } })).toBe(false);
  });

  it("deux passages, même croisés : une seule fiche par article", async () => {
    h.jobs = [job("j1", "needs_review", ARTICLE)];
    const [a, b] = await Promise.all([sweepNeedsReviewSansFiche(), sweepNeedsReviewSansFiche()]);
    expect(a + b).toBe(1);
    expect(await sweepNeedsReviewSansFiche()).toBe(0);
    expect(h.fiches.size).toBe(1);
  });
});

describe("une transaction par article", () => {
  it("un échec n'arrête pas les autres et ne laisse pas de fiche à moitié", async () => {
    h.jobs = [job("j1", "approved", ARTICLE), job("j2", "approved", ARTICLE)];
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.contentGenJob.updateMany).mockRejectedValueOnce(new Error("base"));
    expect(await sweepNeedsReviewSansFiche()).toBe(1);
    expect([...h.fiches.keys()]).toEqual(["j2"]);
    expect(h.jobs.map((j) => j["status"])).toEqual(["approved", "needs_review"]);
  });
});
