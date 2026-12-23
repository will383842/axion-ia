/** F2 : le plan des pages ne déclare QUE les hubs par type indexables (N ≥ 2), jamais un hub `noindex`. */
import { describe, expect, it, vi } from "vitest";

const { hubs } = vi.hoisted(() => ({ hubs: vi.fn() }));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({ lireHubsIndexables: hubs }));
vi.mock("@/lib/equipe/collaborateurs", async (orig) => ({
  ...(await orig<typeof import("@/lib/equipe/collaborateurs")>()),
  listPublishedMembers: vi.fn(async () => []),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
  },
}));

import sitemap from "@/app/sitemap";

const chemins = async () =>
  (await sitemap({ id: Promise.resolve("pages") })).map((e) => new URL(e.url).pathname);

describe("hubs par type au plan du site", () => {
  it("interrupteur éteint ou hub à 1 fiche (lecteur vide) : absent", async () => {
    hubs.mockResolvedValue([]);
    expect(await chemins()).not.toContain("/fr/equipe/mise-en-relation");
  });

  it("hub à 2 fiches : présent, lastmod = dernière fiche", async () => {
    hubs.mockResolvedValue([
      { hubSlug: "mise-en-relation", derniereMaj: new Date("2026-12-06T10:00:00Z") },
    ]);
    const plan = await sitemap({ id: Promise.resolve("pages") });
    const e = plan.find((x) => new URL(x.url).pathname === "/fr/equipe/mise-en-relation");
    expect(e).toBeDefined();
    expect(new Date(e!.lastModified as Date).toISOString().slice(0, 10)).toBe("2026-12-06");
  });

  it("lecteur en erreur : le plan reste valide, sans hub", async () => {
    hubs.mockRejectedValue(new Error("base"));
    const c = await chemins();
    expect(c).toContain("/fr/equipe");
    expect(c).not.toContain("/fr/equipe/mise-en-relation");
  });
});
