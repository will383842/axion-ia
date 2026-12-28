/**
 * Retrait ou changement d'une fiche : le cache de SA page est vidé (ancienne et
 * nouvelle adresse si elle change).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
  update: vi.fn(async () => ({})),
}));

vi.mock("next/cache", () => ({ revalidatePath: h.revalidatePath }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn(async () => "127.0.0.1") }));
vi.mock("@/lib/prisma", () => {
  const entree = { findUnique: h.findUnique, create: h.create, update: h.update };
  const tx = { knowledgeEntry: entree, knowledgeSlugHistory: { create: vi.fn() } };
  return {
    prisma: { ...tx, $transaction: vi.fn(async (f: (t: typeof tx) => unknown) => f(tx)) },
  };
});
vi.mock("@/server/content-gen/indexing/enqueue", () => ({ enqueueIndexingForUrls: vi.fn() }));
vi.mock("@/lib/knowledge/state-machine", () => ({ validateTransition: () => ({ ok: true }) }));
vi.mock("./_guards", () => ({
  requireAdminWrite: vi.fn(async () => ({ userId: "u1" })),
  requireAdminDelete: vi.fn(async () => ({ userId: "u1" })),
}));
vi.mock("./_audit", () => ({ logKbActivity: vi.fn() }));
vi.mock("./_doctrine", () => ({ raisonDoctrineEntree: vi.fn(async () => null) }));
vi.mock("./_zod-schemas", () => {
  const passe = { safeParse: (data: unknown) => ({ success: true, data }) };
  return {
    createEntryInputSchema: passe,
    updateEntryInputSchema: passe,
    deleteEntryInputSchema: passe,
  };
});

import { executeTransition } from "./_transition";
import { createEntryAction } from "./create-entry";
import { deleteEntryAction } from "./delete-entry";
import { updateEntryAction } from "./update-entry";

const fiche = {
  id: "e1",
  type: "industry_use_case",
  slug: "ancienne",
  status: "published",
  audience: "public",
  confidentiality: "public",
  deletedAt: null,
  sourceFactoryId: null,
  createdById: "u1",
  translations: [{ locale: "fr", slug: "ancienne-fr" }],
  tags: [],
  outgoingRelations: [],
};

const videes = () => h.revalidatePath.mock.calls.map((c) => c[0]);

beforeEach(() => {
  h.revalidatePath.mockReset();
  h.findUnique.mockReset().mockResolvedValue(fiche);
  h.create.mockReset().mockResolvedValue({ id: "e1", type: "industry_use_case" });
});

describe("cache de la page d'une fiche", () => {
  it("transition (archivage)", async () => {
    await executeTransition({
      entryId: "e1",
      toStatus: "archived",
      auditAction: "kb.archived" as never,
      context: { userId: "u1", userRole: "super_admin" as never },
    });
    expect(videes()).toContain("/fr/connaissances/ancienne-fr");
  });

  it("suppression", async () => {
    await deleteEntryAction({ id: "e1" } as never);
    expect(videes()).toContain("/fr/connaissances/ancienne-fr");
  });

  it("création en ligne", async () => {
    h.findUnique.mockResolvedValue(null);
    await createEntryAction({
      type: "industry_use_case",
      slug: "neuve",
      status: "published",
      audience: "team",
      confidentiality: "internal",
      translations: [{ locale: "fr", slug: "neuve-fr", title: "t" }],
    } as never);
    expect(videes()).toContain("/fr/connaissances/neuve-fr");
  });

  it("changement d'adresse : l'ancienne et la nouvelle", async () => {
    h.findUnique.mockResolvedValueOnce(fiche).mockResolvedValueOnce(null);
    await updateEntryAction({ id: "e1", slug: "nouvelle" } as never);
    expect(videes()).toContain("/fr/connaissances/ancienne-fr");
    expect(videes()).toContain("/fr/connaissances/ancienne");
    expect(videes()).toContain("/fr/connaissances/nouvelle");
  });

  it("changement de type : la page de l'ancien type et celle du nouveau", async () => {
    await updateEntryAction({ id: "e1", type: "help_article" } as never);
    expect(videes()).toContain("/fr/centre-aide/ancienne-fr");
    expect(videes()).toContain("/fr/connaissances/ancienne-fr");
  });
});
