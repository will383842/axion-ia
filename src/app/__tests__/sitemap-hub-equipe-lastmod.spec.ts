/** Le lastmod du hub /fr/equipe suit la fiche la plus récemment modifiée (jamais dans le futur). */
import { describe, expect, it, vi } from "vitest";

const { lire } = vi.hoisted(() => ({ lire: vi.fn() }));
// Seule la lecture en base est simulée : le filtre `fichesSitemapEquipe` est le VRAI.
vi.mock("@/lib/equipe/collaborateurs", async (orig) => ({
  ...(await orig<typeof import("@/lib/equipe/collaborateurs")>()),
  listPublishedMembers: lire,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
  },
}));

import sitemap from "@/app/sitemap";
import { HUB_DATE_MAJ } from "@/content/equipe/hub";
import type { MembrePublic } from "@/lib/equipe/depuis-membre";

const membre = (p: Partial<MembrePublic> & { slug: string }): MembrePublic => ({
  category: "developpeur",
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  organizationName: null,
  jobTitle: "Développeuse",
  headline: "Elle construit des outils pour les TPE.",
  bioMd: null,
  skills: [],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: null,
  afficherVille: true,
  departmentCode: null,
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: false,
  photoKind: "avatar",
  photoUrl256: null,
  photoUrl1024: null,
  photoAlt: null,
  photoConsentAt: null,
  linkedinConsentAt: null,
  publishedAt: new Date("2026-11-01"),
  updatedAt: new Date("2026-11-02"),
  ...p,
});

const chemins = (plan: Awaited<ReturnType<typeof sitemap>>) =>
  plan.map((x) => new URL(x.url).pathname);

const dateHub = (plan: Awaited<ReturnType<typeof sitemap>>) => {
  const e = plan.find((x) => new URL(x.url).pathname === "/fr/equipe")!;
  return new Date(e.lastModified as string | Date).toISOString().slice(0, 10);
};

describe("lastmod de /fr/equipe", () => {
  it("avance avec la fiche indexable la plus récente", async () => {
    lire.mockResolvedValue([
      membre({ slug: "camille", updatedAt: new Date("2026-12-06T10:00:00Z") }),
    ]);
    expect(dateHub(await sitemap({ id: Promise.resolve("pages") }))).toBe("2026-12-06");
  });
  it("sans fiche : date éditoriale du hub", async () => {
    lire.mockResolvedValue([]);
    expect(dateHub(await sitemap({ id: Promise.resolve("pages") }))).toBe(HUB_DATE_MAJ);
  });
});

describe("fiches équipe dans le plan des pages (vrai filtre `fichesSitemapEquipe`)", () => {
  it("liste toute fiche indexable, quel que soit le prénom, sans doubler Williams ni Manon, sans fiche technique", async () => {
    lire.mockResolvedValue([
      membre({ slug: "ines" }),
      membre({ slug: "camille" }),
      membre({ slug: "zoe", category: "conseiller" }),
      membre({ slug: "williams" }),
      membre({ slug: "manon" }),
      membre({ slug: "questionnaire" }),
      membre({ slug: "retrait" }),
    ]);
    const p = chemins(await sitemap({ id: Promise.resolve("pages") }));
    for (const slug of ["ines", "camille", "zoe"]) expect(p).toContain(`/fr/equipe/${slug}`);
    for (const slug of ["williams", "manon"]) {
      expect(p.filter((x) => x === `/fr/equipe/${slug}`).length).toBeLessThanOrEqual(1);
    }
    expect(p).not.toContain("/fr/equipe/questionnaire");
    expect(p).not.toContain("/fr/equipe/retrait");
    expect(new Set(p).size).toBe(p.length);
  });
});
