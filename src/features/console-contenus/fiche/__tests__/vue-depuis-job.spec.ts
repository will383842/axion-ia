import { describe, expect, it } from "vitest";
import { vueDepuisJob } from "../vue-depuis-job";

const JOB = { id: "job1", contentType: "blog_article", anchorVilleSlug: null };

describe("vueDepuisJob : chaîne de l'aperçu", () => {
  it("retire <script>, onerror= et les liens javascript:", () => {
    const { html, view } = vueDepuisJob(
      {
        title: "Titre",
        bodyHtml:
          '<h2>Un</h2><p>Texte</p><script>alert(1)</script><img src="x" onerror="alert(2)">' +
          '<a href="javascript:alert(3)">piège</a><p onclick="alert(4)">fin</p>',
      },
      JOB,
    );
    for (const sortie of [html, view.body]) {
      expect(sortie).not.toMatch(/<script/i);
      expect(sortie).not.toMatch(/onerror/i);
      expect(sortie).not.toMatch(/javascript:/i);
      expect(sortie).not.toMatch(/onclick/i);
    }
    expect(html).toContain("Texte");
  });

  it("garde titre, point clé et réponse directe en texte brut (React les échappe au rendu)", () => {
    const { view, titre, tldr } = vueDepuisJob(
      {
        title: "A < B & C",
        bodyHtml: "<p>ok</p>",
        faq: [{ question: "Q ?", answer: "R" }],
        keyTakeaway: "Point",
        directAnswer: "Réponse",
      },
      JOB,
    );
    expect(view.faqItems).toEqual([{ question: "Q ?", answer: "R" }]);
    expect(titre).toBe("A < B & C");
    expect(view.keyTakeaway).toBe("Point");
    expect(tldr).toBe("Réponse");
  });

  it("résout les jetons de prix", () => {
    const { html } = vueDepuisJob(
      { title: "T", bodyHtml: "<p>Tarif : {{price:audit-flash-onsite}}</p>" },
      JOB,
    );
    expect(html).not.toContain("{{price:");
  });

  it("retire les mentions de documents internes", () => {
    const { html } = vueDepuisJob(
      {
        title: "T",
        bodyHtml:
          "<p>Notre méthode (source : Axion-IA — Livrables audit type 2026) est simple.</p><p>Gardé.</p>",
      },
      JOB,
    );
    expect(html).not.toContain("Livrables audit");
    expect(html).toContain("Gardé");
  });

  it("tolère une sortie absente, nulle ou mal formée", () => {
    for (const brut of [
      null,
      undefined,
      "texte",
      42,
      [],
      {},
      { title: 3, bodyHtml: {}, faq: "x" },
    ]) {
      const v = vueDepuisJob(brut, JOB);
      expect(v.titre).toBe("Sans titre");
      expect(v.html).toBe("");
      expect(v.view.faqItems).toEqual([]);
      expect(v.tldr).toBeNull();
    }
  });

  it("refuse une image qui n'est pas en https", () => {
    const v = vueDepuisJob(
      { title: "T", heroImage: { hotlinkUrl: "javascript:alert(1)", alt: "a" } },
      JOB,
    );
    expect(v.view.featuredImage).toBeNull();
    const ok = vueDepuisJob(
      { title: "T", heroImage: { hotlinkUrl: "https://images.example/p.jpg", alt: "a" } },
      JOB,
    );
    expect(ok.view.featuredImage).toBe("https://images.example/p.jpg");
  });

  it("déduit la famille : actualité, ville, guide", () => {
    expect(vueDepuisJob({}, { ...JOB, contentType: "blog_from_rss" }).famille).toBe("actualite");
    expect(vueDepuisJob({}, { ...JOB, anchorVilleSlug: "lyon" }).famille).toBe("ville");
    expect(vueDepuisJob({}, JOB).famille).toBe("guide");
    expect(vueDepuisJob({}, { ...JOB, contentType: "blog_from_rss" }).view.isNews).toBe(true);
  });
});
