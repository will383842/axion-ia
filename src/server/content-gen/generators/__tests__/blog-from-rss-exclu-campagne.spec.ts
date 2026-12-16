/**
 * blog_from_rss ne doit pas être produit par une campagne (aucun article RSS fourni au job) :
 * l'orchestrateur l'écarte, l'assistant ne le propose plus. Le flux RSS dédié reste intact.
 */
import { describe, it, expect } from "vitest";
import {
  isCampaignExcludedContentType,
  isContentTypeRegistered,
  typesGenerablesParCampagne,
} from "../registered-types";
import {
  WIZARD_SECTIONS,
  WIZARD_SECTIONS_CAMPAGNE,
} from "@/server/actions/content-gen/campaign-wizard-constants";

describe("blog_from_rss exclu des campagnes", () => {
  it("reste un type enregistré (flux RSS dédié) mais exclu des campagnes", () => {
    expect(isContentTypeRegistered("blog_from_rss" as never)).toBe(true);
    expect(isCampaignExcludedContentType("blog_from_rss")).toBe(true);
    expect(isCampaignExcludedContentType("blog_article")).toBe(false);
  });

  it("retire blog_from_rss de la distribution, quel que soit son poids", () => {
    expect(
      Object.keys(typesGenerablesParCampagne({ blog_article: 60, blog_from_rss: 40 })),
    ).toEqual(["blog_article"]);
    expect(
      Object.keys(typesGenerablesParCampagne({ blog_article: 100, blog_from_rss: 0 })),
    ).toEqual(["blog_article"]);
  });

  it("une campagne sans ce type (poids absent) n'est pas modifiée", () => {
    expect(typesGenerablesParCampagne({ blog_article: 70, guide_pilier: 30 })).toEqual({
      blog_article: 70,
      guide_pilier: 30,
    });
  });

  it("l'assistant de campagne ne le propose plus ; la liste complète le garde", () => {
    const proposes = WIZARD_SECTIONS_CAMPAGNE.flatMap((s) => [...s.types]);
    expect(proposes).not.toContain("blog_from_rss");
    expect(proposes).toContain("blog_from_keywords");
    expect(WIZARD_SECTIONS.flatMap((s) => [...s.types])).toContain("blog_from_rss");
  });
});
