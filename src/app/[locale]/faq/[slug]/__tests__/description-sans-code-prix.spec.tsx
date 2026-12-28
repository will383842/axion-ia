// @vitest-environment node
/** Description Google / partage d'une fiche : jamais de code de prix `{{price:…}}` brut. */
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ getFaq: vi.fn() }));

vi.mock("@/lib/knowledge/readers", async (orig) => ({
  ...(await orig<typeof import("@/lib/knowledge/readers")>()),
  getFaqBySlug: m.getFaq,
  listFaqs: async () => [],
}));
vi.mock("@/lib/knowledge/slug-history", () => ({ findRedirectFromHistory: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async () => (k: string) => k,
}));

import { generateMetadata } from "../page";

const reponse = (code: string) =>
  `Nos audits IA commencent à partir de {{price:${code}}}. Pour plus de détails, consultez notre page Tarifs.`;

describe("faq/[slug] : description sans code de prix", () => {
  it.each([
    ["offre du registre", "audit-strategique-pme|range"],
    ["offre retirée", "un-a-un|flat"],
  ])(
    "%s : la réponse reprise en description a ses prix résolus, partout dans les métadonnées",
    async (_cas, code) => {
      const REPONSE = reponse(code);
      m.getFaq.mockResolvedValue({
        id: "f1",
        slug: "combien-coute-un-audit-ia",
        category: "tarifs",
        questionFr: "Combien coûte un audit IA ?",
        questionEn: "How much is an AI audit?",
        answerFr: REPONSE,
        answerEn: REPONSE,
        source: "db",
      });
      const meta = await generateMetadata({
        params: Promise.resolve({ locale: "fr", slug: "combien-coute-un-audit-ia" }),
      });
      expect(meta.description).toContain("Nos audits IA");
      expect(meta.description).toContain("consultez notre page Tarifs");
      expect(JSON.stringify(meta)).not.toMatch(/\{\{|audit-strategique-pme|un-a-un/);
    },
  );
});
