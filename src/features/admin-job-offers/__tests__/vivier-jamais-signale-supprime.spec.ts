// @vitest-environment node

/**
 * Un vivier ne porte aucun JobPosting. À la PUBLICATION, la page est servie en 200 : Google la
 * relit (URL_UPDATED, N1) et ne doit JAMAIS la voir signalée supprimée. À l'archivage la page
 * répond 404 : URL_DELETED.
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
        status: "published",
        filledAt: null,
        indexationTier: "tier_1_indexable",
        validThrough: null,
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

describe("vivier : URL_DELETED seulement à l'archivage", () => {
  it("publier un vivier n'envoie aucun URL_DELETED : URL_UPDATED pour que Google relise la page", async () => {
    await upsertJobOfferAction({ ok: false, error: "" }, formulaire("published"));
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).not.toHaveBeenCalledWith(expect.objectContaining({ lifecycleEvent: "delete" }));
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ lifecycleEvent: "update" }));
  });

  it("archiver un vivier envoie URL_DELETED", async () => {
    await upsertJobOfferAction({ ok: false, error: "" }, formulaire("archived"));
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ lifecycleEvent: "delete" }));
  });
});
