import { describe, expect, it, vi } from "vitest";

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findUnique } } }));
vi.mock("@/server/content-gen/shared/preview-token", () => ({
  verifyPreviewToken: () => ({ jobId: "j1" }),
}));

import { GET } from "../route";

describe("aperçu d'un job", () => {
  it("résout les jetons de prix (corps, titre, description) sans perdre l'échappement", async () => {
    findUnique.mockResolvedValue({
      contentType: "blog",
      anchorVilleSlug: null,
      outputJsonRaw: {
        title: "Dès {{price:journee-ia|flat}} <b>",
        metaDescription: "À partir de {{price:journee-ia|flat}}",
        bodyHtml: "<p>Tarif : {{price:journee-ia|flat}}</p><script>alert(1)</script>",
      },
    });
    const res = await GET(new Request("http://x/api/content-gen/preview/j1?t=t") as never, {
      params: Promise.resolve({ jobId: "j1" }),
    });
    const html = await res.text();
    expect(html).not.toContain("{{price:");
    expect(html).toMatch(/€/);
    expect(html).toContain("&lt;b&gt;");
    expect(html).not.toContain("<script>");
  });
});
