import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/features/admin-blog/actions", () => ({ upsertArticleAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useParams: () => ({ adminPrefix: "console" }),
}));
vi.mock("@/components/admin/TiptapEditor", () => ({ TiptapEditor: () => null }));
vi.mock("@/components/admin/ui", () => ({ AdminConflictDialog: () => null }));

// eslint-disable-next-line no-restricted-imports -- le test vérifie le rendu de l'écran, il doit l'importer
import { BlogForm } from "@/app/[locale]/(admin)/[adminPrefix]/blog/BlogForm";

const html = renderToStaticMarkup(
  <BlogForm
    authors={[]}
    categories={[]}
    tags={[]}
    initial={{
      id: "11111111-1111-4111-8111-111111111111",
      authorId: null,
      categoryId: null,
      featuredImage: null,
      status: "published",
      publishedAt: new Date("2026-07-15T12:30:00.000Z"),
      readingTime: null,
      commentsEnabled: false,
      tagIds: [],
      fr: {
        title: "t",
        slug: "t",
        excerpt: null,
        body: "",
        metaTitle: null,
        metaDescription: null,
        ogImage: null,
      },
      en: {
        title: "",
        slug: "",
        excerpt: null,
        body: "",
        metaTitle: null,
        metaDescription: null,
        ogImage: null,
      },
    }}
  />,
);

describe("BlogForm : anglais facultatif, date de Paris", () => {
  it("aucun champ anglais n'est obligatoire", () => {
    const champsEn = html.match(/<(?:input|textarea)[^>]*name="en_[^"]*"[^>]*>/g) ?? [];
    expect(champsEn.length).toBeGreaterThan(0);
    for (const c of champsEn) expect(c).not.toMatch(/\brequired\b/);
  });
  it("les champs français restent obligatoires", () => {
    for (const nom of ["fr_title", "fr_slug"]) {
      const balise = (html.match(/<input[^>]*>/g) ?? []).find((b) => b.includes(`name="${nom}"`));
      expect(balise).toMatch(/\brequired\b/);
    }
  });
  it("la date est affichée à l'heure de Paris", () => {
    expect(html).toContain('value="2026-07-15T14:30"');
  });
});
