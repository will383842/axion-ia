import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { fAQ: { findFirst: bd.findFirst, findMany: bd.findMany } },
}));

vi.mock("../feature-flag", async (orig) => ({
  ...(await orig<typeof import("../feature-flag")>()),
  isKbBackendUnifiedFor: () => false,
}));

import { FAQ_GLOBAL } from "@/content/transversal";
import { LectureBaseIndisponibleError } from "../lecture-indisponible";
import { getFaqBySlug } from "../readers";

describe("getFaqBySlug : absent ≠ panne", () => {
  beforeEach(() => {
    bd.findFirst.mockReset();
    bd.findMany.mockReset().mockResolvedValue([]);
  });

  it("exception Prisma → LectureBaseIndisponibleError", async () => {
    bd.findFirst.mockRejectedValue(new Error("P2021 table absente"));
    await expect(getFaqBySlug("slug-inconnu-du-fichier")).rejects.toBeInstanceOf(
      LectureBaseIndisponibleError,
    );
  });

  it("une FAQ du fichier reste servie quand Prisma rejette", async () => {
    bd.findFirst.mockRejectedValue(new Error("base injoignable"));
    const slug = FAQ_GLOBAL[0]!.id;
    await expect(getFaqBySlug(slug)).resolves.toMatchObject({ slug });
    expect(bd.findFirst).not.toHaveBeenCalled();
  });

  it("ligne absente → null", async () => {
    bd.findFirst.mockResolvedValue(null);
    await expect(getFaqBySlug("slug-inconnu-du-fichier")).resolves.toBeNull();
  });
});
