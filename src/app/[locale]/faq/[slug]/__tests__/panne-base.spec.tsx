// @vitest-environment node
/** Panne de base : le lecteur lève → la page lève, jamais notFound() ni SOFT_404. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ getFaq: vi.fn(), notFound: vi.fn() }));

// Refonte 2027 : interrupteur éteint (ancienne page), sans charger `@/auth`.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_id: string, meta: unknown) => meta,
}));
vi.mock("@/lib/knowledge/readers", async (orig) => ({
  ...(await orig<typeof import("@/lib/knowledge/readers")>()),
  getFaqBySlug: m.getFaq,
  listFaqs: async () => [],
}));
vi.mock("@/lib/knowledge/slug-history", () => ({ findRedirectFromHistory: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/i18n/routing", () => ({
  routing: { locales: ["fr", "en"] },
  STATIC_LOCALES: ["fr", "en"],
}));
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async () => (k: string) => k,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    m.notFound();
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
  permanentRedirect: vi.fn(),
}));

import FaqEntryPage, { generateMetadata } from "../page";

const PARAMS = Promise.resolve({ locale: "fr", slug: "une-question" });

describe("faq/[slug] : panne de base", () => {
  beforeEach(() => {
    m.getFaq.mockReset().mockRejectedValue(new Error("lecture indisponible"));
    m.notFound.mockReset();
  });

  it("la page lève, notFound jamais appelé", async () => {
    await expect(FaqEntryPage({ params: PARAMS })).rejects.toThrow("lecture indisponible");
    expect(m.notFound).not.toHaveBeenCalled();
  });

  it("generateMetadata lève (pas de noindex sur panne)", async () => {
    await expect(generateMetadata({ params: PARAMS })).rejects.toThrow("lecture indisponible");
  });
});
