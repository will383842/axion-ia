// @vitest-environment node
/** `article:published_time` / `modified_time` : les dates de la fiche, absentes si la date manque. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock("@/lib/knowledge/public-fetch", () => ({ fetchPublicKbBySlug: m.fetch }));
vi.mock("@/server/seo/og-overrides", () => ({ surchargeOgPour: async () => null }));
vi.mock("@/lib/knowledge/slug-history", () => ({ findRedirectFromHistory: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/i18n/routing", () => ({
  routing: { locales: ["fr", "en"], pathnames: {} },
  STATIC_LOCALES: ["fr", "en"],
}));
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async () => (k: string) => k,
}));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), permanentRedirect: vi.fn() }));

import { generateMetadata } from "../page";

const PUBLIEE = new Date("2026-03-04T09:00:00.000Z");
const MAJ = new Date("2026-05-12T14:30:00.000Z");

async function balises(dates: { publishedAt: Date | null; updatedAt: Date | null }) {
  m.fetch.mockResolvedValue({
    slug: "une-fiche",
    title: "Trier les demandes entrantes avec l'IA",
    excerpt: "Ce qu'une entreprise peut confier à un tri automatique, et ce qu'elle garde.",
    metaTitle: null,
    metaDescription: null,
    ...dates,
  });
  const meta = await generateMetadata({
    params: Promise.resolve({ locale: "fr", slug: "une-fiche" }),
  });
  return meta.openGraph as Record<string, unknown>;
}

describe("connaissances/[slug] : dates de partage", () => {
  beforeEach(() => m.fetch.mockReset());

  it("fiche datée : les deux dates de la fiche", async () => {
    const og = await balises({ publishedAt: PUBLIEE, updatedAt: MAJ });
    expect(og["type"]).toBe("article");
    expect(og["publishedTime"]).toBe("2026-03-04T09:00:00.000Z");
    expect(og["modifiedTime"]).toBe("2026-05-12T14:30:00.000Z");
  });

  it("sans date de publication : pas de published_time, rien d'inventé", async () => {
    const og = await balises({ publishedAt: null, updatedAt: MAJ });
    expect(og).not.toHaveProperty("publishedTime");
    expect(og["modifiedTime"]).toBe("2026-05-12T14:30:00.000Z");
  });

  it("sans aucune date : aucune des deux balises", async () => {
    const og = await balises({ publishedAt: null, updatedAt: null });
    expect(og).not.toHaveProperty("publishedTime");
    expect(og).not.toHaveProperty("modifiedTime");
  });
});
