// @vitest-environment node
/**
 * Une clôture ou une remise en file n'écrase jamais un job qui a changé entre la lecture et
 * l'écriture : publié, annulé ou terminé entre-temps, il reste tel quel.
 *
 * Fausse base : `updateMany` applique la condition de statut comme la vraie. `update` (par id seul)
 * est volontairement présent pour que l'ancien code s'exécute et échoue sur le fond, pas sur un
 * mock manquant.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    ligne: { id: "job-1", status: "running", errorMessage: null as string | null, costUsd: 0.42 },
    ecritures: [] as Array<{ where: Record<string, unknown>; data: Record<string, unknown> }>,
  };
  const correspond = (where: Record<string, unknown>) => {
    if (where["id"] !== etat.ligne.id) return false;
    const st = where["status"] as { in?: string[]; notIn?: string[] } | string | undefined;
    if (st === undefined) return true;
    if (typeof st === "string") return etat.ligne.status === st;
    if (st.in) return st.in.includes(etat.ligne.status);
    if (st.notIn) return !st.notIn.includes(etat.ligne.status);
    return true;
  };
  const appliquer = (data: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && !(v instanceof Date)) continue; // { increment: 1 }
      (etat.ligne as Record<string, unknown>)[k] = v;
    }
  };
  const updateMany = vi.fn(
    async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      etat.ecritures.push(a);
      const ok = correspond(a.where);
      if (ok) appliquer(a.data);
      return { count: ok ? 1 : 0 };
    },
  );
  const update = vi.fn(async (a: { data: Record<string, unknown> }) => {
    etat.ecritures.push({ where: { id: etat.ligne.id }, data: a.data });
    appliquer(a.data);
    return {};
  });
  const ficheUpdateMany = vi.fn(async (_a: unknown) => ({ count: 0 }));
  return { etat, updateMany, update, ficheUpdateMany };
});

vi.mock("@/lib/prisma", () => {
  const prisma: Record<string, unknown> = {
    contentGenJob: { updateMany: h.updateMany, update: h.update },
    reviewQueue: { updateMany: h.ficheUpdateMany },
  };
  prisma["$transaction"] = async (fn: (tx: unknown) => unknown) => fn(prisma);
  return { prisma };
});
vi.mock("@/server/content-gen/queue/effacer-brouillon", () => ({
  effacerBrouillon: vi.fn(async () => undefined),
  MARQUEUR_GENERATION_TERMINEE: "x",
}));

import { closeStuckJob, requeueContentGenJob } from "../backlog-recovery";

function fileVide() {
  const add = vi.fn(async () => ({ id: "b" }));
  return { queue: { getJob: vi.fn(async () => null), add } as never, add };
}
const jobARelancer = (extra: Record<string, unknown> = {}) => ({
  id: "job-1",
  contentType: "blog_article",
  targetSearchIntent: "informational",
  inputPayload: { slotIndex: 1 },
  retryCount: 0,
  ...extra,
});
const CLOTURE = { status: "failed", reason: "motif" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.ligne = { id: "job-1", status: "running", errorMessage: null, costUsd: 0.42 };
  h.etat.ecritures.length = 0;
});

describe("closeStuckJob", () => {
  it("job encore en cours : clos, le coût déjà dépensé est conservé", async () => {
    const { queue } = fileVide();
    expect(await closeStuckJob(queue, "job-1", CLOTURE)).toBe(true);
    expect(h.etat.ligne).toMatchObject({ status: "failed", errorMessage: "motif", costUsd: 0.42 });
  });

  it("job clos : la fiche `needs_edits` revient à la relecture", async () => {
    const { queue } = fileVide();
    await closeStuckJob(queue, "job-1", CLOTURE);
    expect(h.ficheUpdateMany).toHaveBeenCalledWith({
      where: { jobId: "job-1", status: "needs_edits" },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
  });

  it("job déjà publié (count 0) : la fiche n'est pas touchée", async () => {
    h.etat.ligne.status = "published";
    const { queue } = fileVide();
    await closeStuckJob(queue, "job-1", CLOTURE);
    expect(h.ficheUpdateMany).not.toHaveBeenCalled();
  });

  it.each(["published", "cancelled", "needs_review", "approved"])(
    "job passé %s entre la lecture et l'écriture : inchangé, rend false",
    async (statut) => {
      h.etat.ligne.status = statut;
      const { queue } = fileVide();
      expect(await closeStuckJob(queue, "job-1", CLOTURE)).toBe(false);
      expect(h.etat.ligne.status).toBe(statut);
      expect(h.etat.ligne.errorMessage).toBeNull();
    },
  );

  it("avec le statut lu : n'écrit que si le statut est encore celui-là", async () => {
    h.etat.ligne.status = "generating_text"; // a avancé depuis la lecture (« running »)
    const { queue } = fileVide();
    expect(await closeStuckJob(queue, "job-1", CLOTURE, "running")).toBe(false);
    expect(h.etat.ligne.status).toBe("generating_text");

    h.etat.ligne.status = "running";
    expect(await closeStuckJob(queue, "job-1", CLOTURE, "running")).toBe(true);
    expect(h.etat.ligne.status).toBe("failed");
  });
});

describe("requeueContentGenJob", () => {
  it("job échoué lu `failed` et toujours tel : remis en file", async () => {
    h.etat.ligne.status = "failed";
    const { queue, add } = fileVide();
    expect(await requeueContentGenJob(queue, jobARelancer({ status: "failed" }))).toBe(true);
    expect(h.etat.ligne.status).toBe("queued");
    expect(add).toHaveBeenCalledOnce();
  });

  it.each(["cancelled", "published", "needs_review"])(
    "job lu `failed` puis passé %s entre-temps : jamais réveillé",
    async (statut) => {
      h.etat.ligne.status = statut;
      const { queue, add } = fileVide();
      expect(await requeueContentGenJob(queue, jobARelancer({ status: "failed" }))).toBe(false);
      expect(h.etat.ligne.status).toBe(statut);
      expect(add).not.toHaveBeenCalled();
    },
  );

  it("sans statut lu : un job publié ou annulé entre-temps n'est jamais réveillé", async () => {
    for (const statut of ["published", "cancelled"]) {
      h.etat.ligne.status = statut;
      const { queue, add } = fileVide();
      expect(await requeueContentGenJob(queue, jobARelancer())).toBe(false);
      expect(h.etat.ligne.status).toBe(statut);
      expect(add).not.toHaveBeenCalled();
    }
  });
});
