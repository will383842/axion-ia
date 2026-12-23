// @vitest-environment node

/**
 * Indexing API (offres d'emploi) : URL_DELETED dans les trous de l'upsert.
 *  - tier abaissé sur une offre publiée et indexable → delete ;
 *  - slug changé, ancien indexable → delete de l'ancienne + publish de la nouvelle ;
 *  - offre jamais indexable (brouillon, tier 2) → aucun delete ;
 *  - interrupteur éteint → rien en file (vrai `enqueueGoogleIndexingForUrls`).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Avant = {
  status: string;
  slug: string;
  indexationTier: string;
  filledAt: Date | null;
  validThrough: Date | null;
};
const { enqueue, avant, ajout, reelEnqueue } = vi.hoisted(() => ({
  enqueue: vi.fn(async (_i: { urls: string[]; lifecycleEvent: string }) => ({
    googleEnqueued: true,
  })),
  avant: { courant: null as unknown },
  ajout: vi.fn(async () => ({ id: "job" })),
  reelEnqueue: { actif: false },
}));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "admin-1", role: "super_admin" } }),
}));
vi.mock("@/server/auth/habilitations", () => ({
  peutConsulter: () => true,
  peutGererLesOffres: () => true,
  estSuperAdmin: () => true,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    jobOffer: {
      findUnique: async () => ({ publishedAt: new Date(), ...(avant.courant as object) }),
      update: async (a: { where: { id: string }; data: Record<string, unknown> }) => ({
        id: a.where.id,
        filledAt: null,
        validThrough: null,
        ...a.data,
      }),
      create: async () => ({ id: "nouvelle" }),
    },
    activityLog: { create: async () => ({}) },
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "127.0.0.1" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: async () => {} }));
vi.mock("@/lib/careers/offre-ouverte", () => ({
  estOffreExplicitementOuverte: () => false,
  estOffreVivier: () => false,
}));
vi.mock("bullmq", () => ({
  Queue: vi.fn(function () {
    return { add: ajout, getJob: async () => undefined };
  }),
}));
vi.mock("@/server/seo-pilotage/controle-publication/planifier", () => ({
  planifierControlePublication: async () => 0,
}));
vi.mock("@/server/content-gen/indexing/enqueue", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/server/content-gen/indexing/enqueue")>();
  return {
    ...reel,
    enqueueGoogleIndexingForUrls: (...a: Parameters<typeof reel.enqueueGoogleIndexingForUrls>) =>
      reelEnqueue.actif
        ? reel.enqueueGoogleIndexingForUrls(...a)
        : enqueue(a[0] as unknown as { urls: string[]; lifecycleEvent: string }),
  };
});

import { upsertJobOfferAction } from "../actions";

const ID = "11111111-1111-4111-8111-111111111111";

function formulaire(o: {
  status: string;
  slug: string;
  tier: string;
  validThrough?: string;
}): FormData {
  const f = new FormData();
  f.set("id", ID);
  f.set("slug", o.slug);
  f.set("status", o.status);
  f.set("indexationTier", o.tier);
  f.set("category", "design");
  f.set("city", "Lyon");
  f.set("titleFr", "Monteur vidéo");
  f.set("summaryFr", "Un résumé assez long.");
  f.set("bodyFr_html", "<p>Corps</p>");
  f.set("bodyFr_text", "Corps");
  if (o.validThrough) f.set("validThrough", o.validThrough);
  return f;
}
const etat: Avant = {
  status: "published",
  slug: "monteur-video",
  indexationTier: "tier_1_indexable",
  filledAt: null,
  validThrough: null,
};
const evenements = () =>
  enqueue.mock.calls.map((c) => {
    const i = c[0];
    return `${i.lifecycleEvent}:${i.urls[0]?.split("/").pop()}`;
  });

beforeEach(() => {
  vi.clearAllMocks();
  reelEnqueue.actif = false;
  avant.courant = etat;
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("upsert : URL_DELETED vers Google", () => {
  it("tier abaissé sur une offre publiée et indexable → delete", async () => {
    await upsertJobOfferAction(
      { ok: false, error: "" },
      formulaire({ status: "published", slug: "monteur-video", tier: "tier_2_noindex_follow" }),
    );
    expect(evenements()).toEqual(["delete:monteur-video"]);
  });

  it("slug changé, ancien indexable → delete de l'ancienne puis publish de la nouvelle", async () => {
    await upsertJobOfferAction(
      { ok: false, error: "" },
      formulaire({ status: "published", slug: "monteur-video-2", tier: "tier_1_indexable" }),
    );
    expect(evenements()).toEqual(["delete:monteur-video", "publish:monteur-video-2"]);
  });

  it("offre publiée indexable puis repassée en brouillon → delete", async () => {
    await upsertJobOfferAction(
      { ok: false, error: "" },
      formulaire({ status: "draft", slug: "monteur-video", tier: "tier_1_indexable" }),
    );
    expect(evenements()).toEqual(["delete:monteur-video"]);
  });

  it("validThrough passé posé par le formulaire sur une offre indexable → delete, jamais publish", async () => {
    const hier = new Date(Date.now() - 24 * 3_600_000).toISOString().slice(0, 10);
    await upsertJobOfferAction(
      { ok: false, error: "" },
      formulaire({
        status: "published",
        slug: "monteur-video",
        tier: "tier_1_indexable",
        validThrough: hier,
      }),
    );
    expect(evenements()).toEqual(["delete:monteur-video"]);
  });

  it("offre non publiée avant (brouillon) → aucun delete", async () => {
    avant.courant = { ...etat, status: "draft" };
    await upsertJobOfferAction(
      { ok: false, error: "" },
      formulaire({ status: "draft", slug: "monteur-video", tier: "tier_1_indexable" }),
    );
    expect(evenements().filter((e) => e.startsWith("delete"))).toEqual([]);
  });

  it("interrupteur allumé → un appel en file pour le delete (témoin positif)", async () => {
    reelEnqueue.actif = true;
    vi.stubEnv("GOOGLE_INDEXING_API_ENABLED", "true");
    vi.stubEnv("REDIS_URL", "redis://test:6379");
    await upsertJobOfferAction(
      { ok: false, error: "" },
      formulaire({ status: "published", slug: "monteur-video", tier: "tier_2_noindex_follow" }),
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(ajout).toHaveBeenCalledTimes(1);
  });

  it("interrupteur éteint → rien en file, même pour un delete", async () => {
    reelEnqueue.actif = true;
    vi.stubEnv("GOOGLE_INDEXING_API_ENABLED", "");
    vi.stubEnv("REDIS_URL", "redis://test:6379");
    await upsertJobOfferAction(
      { ok: false, error: "" },
      formulaire({ status: "published", slug: "monteur-video", tier: "tier_2_noindex_follow" }),
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(ajout).not.toHaveBeenCalled();
  });
});
