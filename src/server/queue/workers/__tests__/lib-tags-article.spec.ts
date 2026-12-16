import { describe, expect, it, vi } from "vitest";
import { lierTagsArticle, type TagTx } from "../lib-tags-article";

const slugify = (n: string) => n.toLowerCase().trim().replace(/\s+/g, "-");

function faux(tagsExistants: Array<{ id: string; slug: string }>) {
  const creerTags = vi.fn().mockResolvedValue({ count: 0 });
  const lier = vi.fn().mockResolvedValue({ count: 0 });
  const tx: TagTx = {
    articleTag: {
      createMany: creerTags,
      findMany: vi.fn(async ({ where }) =>
        tagsExistants.filter((t) => where.slug.in.includes(t.slug)),
      ),
    },
    articleTagOnArticle: { createMany: lier },
  };
  return { tx, creerTags, lier };
}

describe("lierTagsArticle", () => {
  it("crée sans lever sur doublon (ON CONFLICT DO NOTHING) puis lie par slug", async () => {
    const { tx, creerTags, lier } = faux([
      { id: "t1", slug: "ia" },
      { id: "t2", slug: "pme" },
    ]);
    await lierTagsArticle(tx, "art-1", ["IA", "PME", "ia"], slugify);
    expect(creerTags).toHaveBeenCalledWith({
      data: [
        { slug: "ia", nameFr: "IA", nameEn: "IA" },
        { slug: "pme", nameFr: "PME", nameEn: "PME" },
      ],
      skipDuplicates: true,
    });
    expect(lier).toHaveBeenCalledWith({
      data: [
        { articleId: "art-1", tagId: "t1" },
        { articleId: "art-1", tagId: "t2" },
      ],
      skipDuplicates: true,
    });
  });
  it("ne touche à rien quand aucun nom n'a de slug", async () => {
    const { tx, creerTags, lier } = faux([]);
    await lierTagsArticle(tx, "art-1", ["", "   "], slugify);
    expect(creerTags).not.toHaveBeenCalled();
    expect(lier).not.toHaveBeenCalled();
  });
});
