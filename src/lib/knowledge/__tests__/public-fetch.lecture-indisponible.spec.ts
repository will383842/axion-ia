import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { knowledgeTranslation: { findFirst: bd.findFirst } },
}));

import { LectureBaseIndisponibleError } from "../lecture-indisponible";
import { fetchPublicKbBySlug } from "../public-fetch";

describe("fetchPublicKbBySlug : absent ≠ panne", () => {
  beforeEach(() => {
    bd.findFirst.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("base qui rejette → LectureBaseIndisponibleError (jamais null)", async () => {
    bd.findFirst.mockRejectedValue(new Error("connexion perdue"));
    await expect(fetchPublicKbBySlug("une-fiche")).rejects.toBeInstanceOf(
      LectureBaseIndisponibleError,
    );
  });

  it("ligne absente → null (404 voulu inchangé)", async () => {
    bd.findFirst.mockResolvedValue(null);
    await expect(fetchPublicKbBySlug("fiche-retiree")).resolves.toBeNull();
  });
});
