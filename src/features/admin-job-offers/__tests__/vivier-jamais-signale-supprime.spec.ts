// @vitest-environment node

/**
 * Décision de Will (09/12/2026) : un vivier est une annonce comme les autres. À la PUBLICATION
 * il reçoit URL_UPDATED (jamais URL_DELETED : la page répond 200) ; à l'archivage, URL_DELETED.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const { enqueue } = vi.hoisted(() => ({ enqueue: vi.fn(async () => undefined) }));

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
      findUnique: async () => ({ publishedAt: null, slug: "monteur-video" }),
      update: async (a: { where: { id: string }; data: Record<string, unknown> }) => ({
        id: a.where.id,
        slug: "monteur-video",
        status: a.data.status ?? "published",
        filledAt: null,
        indexationTier: "tier_1_indexable",
        validThrough: null,
        workMode: "onsite",
        city: "Lyon",
        jobLocations: null,
      }),
      create: async () => ({ id: "nouvelle", slug: "monteur-video" }),
    },
    activityLog: { create: async () => ({}) },
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "127.0.0.1" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: async () => {} }));
vi.mock("@/lib/careers/offre-ouverte", () => ({
  estOffreExplicitementOuverte: () => false,
  estOffreVivier: () => true,
}));
vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueGoogleIndexingForUrls: enqueue,
}));

import { upsertJobOfferAction } from "../actions";

const ID = "11111111-1111-4111-8111-111111111111";

function formulaire(status: "published" | "archived"): FormData {
  const f = new FormData();
  f.set("id", ID);
  f.set("slug", "monteur-video");
  f.set("status", status);
  f.set("category", "design");
  f.set("titleFr", "Monteur vidéo");
  f.set("summaryFr", "Un résumé assez long.");
  f.set("bodyFr_html", "<p>Corps</p>");
  f.set("bodyFr_text", "Corps");
  return f;
}

beforeEach(() => vi.clearAllMocks());

describe("vivier : annonce comme les autres", () => {
  it("publier un vivier envoie URL_UPDATED (publish), jamais URL_DELETED", async () => {
    await upsertJobOfferAction({ ok: false, error: "" }, formulaire("published"));
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ lifecycleEvent: "publish" }));
  });

  it("archiver un vivier envoie URL_DELETED", async () => {
    await upsertJobOfferAction({ ok: false, error: "" }, formulaire("archived"));
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ lifecycleEvent: "delete" }));
  });
});
