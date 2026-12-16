// P-dc-2 lot 1 — /faq/[slug] et /centre-aide/[slug] sont écrites par le site,
// sans formulaire de réponse : le balisage QAPage y est invalide (doc Google,
// « Users must be able to submit answers »). Les deux fabriques émettent donc
// un WebPage portant la Question et sa réponse, sans compteurs de réponses ni
// de votes. Ce test doit rougir si QAPage, answerCount ou upvoteCount reviennent.

import { describe, expect, it } from "vitest";
import { buildQAPageJsonLd as buildFaqNode } from "../seo-content-gen-factories";
import { buildQAPageJsonLd as buildHelpNode } from "../seo";

const DATE = new Date("2026-05-14T12:00:00Z");

const faq = (aiGenerated?: boolean) =>
  buildFaqNode({
    question: "Combien de temps dure une intervention ?",
    answerHtml: "<p>Entre un et cinq jours.</p>",
    slug: "duree-intervention",
    locale: "fr",
    publishedAt: DATE,
    ...(aiGenerated === undefined ? {} : { aiGenerated }),
  });

const help = () =>
  buildHelpNode({
    locale: "fr",
    path: "/centre-aide/preparer-une-intervention",
    question: "Comment préparer une intervention ?",
    acceptedAnswer: { text: "Réunir les accès et les contacts." },
    datePublished: DATE,
  });

describe("faq-sans-qapage", () => {
  it.each([
    ["faq", () => faq()],
    ["centre-aide", () => help()],
  ])("%s : WebPage, pas de QAPage, pas d'answerCount, pas d'upvoteCount", (_n, build) => {
    const out = build();
    expect(out["@type"]).toBe("WebPage");
    const json = JSON.stringify(out);
    expect(json).not.toContain("QAPage");
    expect(json).not.toContain("qapage");
    expect(json).not.toContain("answerCount");
    expect(json).not.toContain("upvoteCount");
  });

  it.each([
    ["faq", () => faq()],
    ["centre-aide", () => help()],
  ])("%s : garde la Question et sa réponse acceptée", (_n, build) => {
    const main = build()["mainEntity"] as {
      "@type": string;
      acceptedAnswer: { "@type": string; text: string; url: string };
    };
    expect(main["@type"]).toBe("Question");
    expect(main.acceptedAnswer["@type"]).toBe("Answer");
    expect(main.acceptedAnswer.text.length).toBeGreaterThan(0);
    expect(main.acceptedAnswer.url).toMatch(/^https?:\/\//);
  });

  it("faq : @id en #webpage, speakable, éditeur conservés", () => {
    const out = faq();
    expect(String(out["@id"])).toMatch(/\/fr\/faq\/duree-intervention#webpage$/);
    expect(out["speakable"]).toBeDefined();
    expect(out["publisher"]).toBeDefined();
  });

  it("faq : disambiguatingDescription inchangée quand aiGenerated, absente sinon", () => {
    expect(typeof faq(true)["disambiguatingDescription"]).toBe("string");
    expect(faq(true)["usageInfo"]).toMatch(/\/transparence$/);
    expect(faq(false)["disambiguatingDescription"]).toBeUndefined();
  });
});
