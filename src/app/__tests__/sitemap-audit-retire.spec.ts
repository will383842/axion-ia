/**
 * Le niveau d'audit retiré le 22/12 (`/fr/audit/strategique-eti`, 301 vers `/fr/audit`) n'est plus annoncé dans
 * pages.xml : on n'annonce pas une redirection. Les deux niveaux vivants y restent.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
    jobOffer: { findMany: vi.fn(async () => []) },
  },
}));

import sitemap from "../sitemap";
import { SITE_URL } from "@/lib/seo";

describe("pages.xml : les niveaux d'audit", () => {
  it("les deux niveaux vivants y sont, le niveau retiré n'y est plus", async () => {
    const urls = (await sitemap({ id: Promise.resolve("pages") })).map((e) => e.url);
    expect(urls).toContain(`${SITE_URL}/fr/audit`);
    expect(urls).toContain(`${SITE_URL}/fr/audit/cible`);
    expect(urls).toContain(`${SITE_URL}/fr/audit/strategique-pme`);
    expect(urls.filter((u) => /strateg(ique|ic)-eti/.test(u))).toEqual([]);
  });
});
