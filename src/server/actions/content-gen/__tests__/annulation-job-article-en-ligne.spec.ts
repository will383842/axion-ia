// @vitest-environment node
/**
 * Annulation d'un job dont l'article est EN LIGNE (la vérification des faits passe le job d'un
 * article publié en `quarantined_factcheck`) : le sujet reste réservé. Libération réelle.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  job: { id: "job-1", status: "quarantined_factcheck" },
  articles: [] as Array<{ id?: string; generatedByJobId: string; status: string }>,
  jobsSortie: [] as Array<{ id: string; outputBlogPostId: string | null }>,
  intention: { etat: "reservee", source: "porte:job-1" },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      updateMany: async (a: {
        where: { status: { notIn: string[] } };
        data: { status: string };
      }) => {
        if (a.where.status.notIn.includes(h.job.status)) return { count: 0 };
        h.job.status = a.data.status;
        return { count: 1 };
      },
      findUnique: async () => null,
      findMany: async (a: { where: { id: { in: string[] } } }) =>
        h.jobsSortie.filter((j) => a.where.id.in.includes(j.id)),
    },
    reviewQueue: { updateMany: async () => ({ count: 0 }) },
    article: {
      findMany: async (a: {
        where: { generatedByJobId?: { in: string[] }; id?: { in: string[] } };
      }) =>
        h.articles.filter((x) =>
          a.where.id
            ? a.where.id.in.includes(x.id ?? "")
            : a.where.generatedByJobId!.in.includes(x.generatedByJobId),
        ),
    },
    contentIntention: {
      updateMany: async (a: {
        where: { etat: string; source: { in: string[] } };
        data: { etat: string };
      }) => {
        const ok =
          h.intention.etat === a.where.etat && a.where.source.in.includes(h.intention.source);
        if (ok) h.intention.etat = a.data.etat;
        return { count: ok ? 1 : 0 };
      },
    },
  },
}));
vi.mock("../_auth", () => ({
  requireAdmin: vi.fn().mockResolvedValue({ user: { id: "u" } }),
  requireSuperAdmin: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: vi.fn().mockResolvedValue(undefined),
}));

import { cancelJob } from "../jobs";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/db");
  vi.stubEnv("REDIS_URL", "");
  h.job.status = "quarantined_factcheck";
  h.intention.etat = "reservee";
  h.articles = [];
  h.jobsSortie = [];
});
afterEach(() => vi.unstubAllEnvs());

describe("cancelJob — sujet d'un article en ligne", () => {
  it("article en ligne rattaché au job : annulé, le sujet reste réservé", async () => {
    h.articles = [{ generatedByJobId: "job-1", status: "published" }];
    expect(await cancelJob("job-1")).toEqual({ ok: true });
    expect(h.job.status).toBe("cancelled");
    expect(h.intention.etat).toBe("reservee");
  });

  it("article rafraîchi par un autre job (J2) : annuler J1 garde le sujet réservé", async () => {
    h.jobsSortie = [{ id: "job-1", outputBlogPostId: "art-1" }];
    h.articles = [{ id: "art-1", generatedByJobId: "job-2", status: "published" }];
    expect(await cancelJob("job-1")).toEqual({ ok: true });
    expect(h.intention.etat).toBe("reservee");
  });

  it("job sans article : le sujet est rendu comme avant", async () => {
    expect(await cancelJob("job-1")).toEqual({ ok: true });
    expect(h.intention.etat).toBe("libre");
  });
});
