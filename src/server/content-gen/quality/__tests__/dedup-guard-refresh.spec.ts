// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { article: { findMany } } }));

import { checkOutlineDedup } from "../dedup-guard";

const bodyHtml = "<h2>Un</h2><p>a</p><h2>Deux</h2><p>b</p><h3>Trois</h3><p>c</p>";

describe("checkOutlineDedup — corpus (F130)", () => {
  beforeEach(() => {
    findMany.mockReset();
    findMany.mockResolvedValue([]);
  });
  it("refresh : l'article remplacé et le job source sont exclus du corpus", async () => {
    await checkOutlineDedup({
      bodyHtml,
      exclusionRefresh: { articleId: "a1", sourceJobId: "job-src" },
    });
    expect(findMany.mock.calls[0]![0].where.NOT).toEqual([
      { id: "a1" },
      { generatedByJobId: "job-src" },
    ]);
  });
  it("hors refresh : aucune exclusion, le contrôle reste actif", async () => {
    await checkOutlineDedup({ bodyHtml });
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0]![0].where).not.toHaveProperty("NOT");
  });
});
