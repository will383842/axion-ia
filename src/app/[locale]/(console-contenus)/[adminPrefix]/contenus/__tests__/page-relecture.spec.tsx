import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { reviewQueue: { findUnique: h.findUnique } } }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
}));

import PageRelecture from "../relecture/[id]/page";

const ouvrir = (id: string) =>
  PageRelecture({ params: Promise.resolve({ adminPrefix: "px", id }) });

describe("ancienne adresse de relecture", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renvoie vers la fiche du job", async () => {
    h.findUnique.mockResolvedValue({ jobId: "j42" });
    await expect(ouvrir("r1")).rejects.toThrow("NEXT_REDIRECT:/fr/px/contenus/article/j-j42");
  });

  it("relecture inconnue ou identifiant mal formé : 404", async () => {
    h.findUnique.mockResolvedValue(null);
    await expect(ouvrir("r2")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(ouvrir("a/b")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
