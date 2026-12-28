/**
 * « Mes ressources » et les lecteurs unifiés appliquent LE filtre public des pages
 * (`publicEntryFilter`) : confidentialité, embargo, date future.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    knowledgeEntry: { findMany: bd.findMany },
    knowledgeTranslation: { findFirst: bd.findFirst },
  },
}));

import { listClientResources } from "../client-surface";
import { publicEntryFilter } from "../public-fetch";
import {
  findArticleBySlug,
  findCaseStudyBySlug,
  findHelpArticleBySlug,
  getGlossaryTerms,
  listEntriesByService,
  listFaqs,
  listPublishedArticles,
} from "../readers";

const MAINTENANT = new Date("2026-12-28T12:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ now: MAINTENANT });
  vi.stubEnv("KB_BACKEND_UNIFIED", "1");
  bd.findMany.mockReset().mockResolvedValue([]);
  bd.findFirst.mockReset().mockResolvedValue(null);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const whereListe = () => bd.findMany.mock.calls[0]?.[0]?.where;
const whereFiche = () => bd.findFirst.mock.calls[0]?.[0]?.where?.entry;

describe("lecteurs unifiés : même filtre public que les pages", () => {
  it.each([
    ["glossaire", () => getGlossaryTerms()],
    ["faq", () => listFaqs().catch(() => [])],
    ["liste d'articles", () => listPublishedArticles("fr")],
    ["liste par service", () => listEntriesByService("audit" as never)],
  ])("%s", async (_nom, lire) => {
    await lire();
    expect(whereListe()).toMatchObject(publicEntryFilter(MAINTENANT));
  });

  it.each([
    ["article", findArticleBySlug],
    ["cas concret", findCaseStudyBySlug],
    ["aide", findHelpArticleBySlug],
  ])("%s par adresse", async (_nom, lire) => {
    await lire("une-fiche", "fr");
    expect(whereFiche()).toMatchObject(publicEntryFilter(MAINTENANT));
  });
});

describe("« Mes ressources »", () => {
  it("même filtre que les pages, audience client en plus (voulue)", async () => {
    await listClientResources("fr");
    expect(whereListe()).toMatchObject({
      ...publicEntryFilter(MAINTENANT),
      audience: { in: ["public", "client"] },
    });
  });
});
