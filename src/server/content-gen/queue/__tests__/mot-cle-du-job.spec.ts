import { describe, it, expect } from "vitest";
import { motCleDuJob } from "../mot-cle-du-job";

describe("motCleDuJob : mot-clé du contrôle de metaTitle", () => {
  it("lit inputPayload.primaryKeyword d'abord", () => {
    expect(
      motCleDuJob(
        "blog_article",
        { primaryKeyword: "ia pour les pme" },
        { contexteGeneration: { resolvedKeyword: "autre" } },
      ),
    ).toBe("ia pour les pme");
  });
  it("campagne : repli sur contexteGeneration.resolvedKeyword de la sortie", () => {
    expect(
      motCleDuJob(
        "blog_article",
        {},
        { contexteGeneration: { resolvedKeyword: "automatiser la facturation" } },
      ),
    ).toBe("automatiser la facturation");
    expect(
      motCleDuJob("blog_article", null, {
        contexteGeneration: { resolvedKeyword: "automatiser la facturation" },
      }),
    ).toBe("automatiser la facturation");
  });
  it.each(["blog_article", "blog_from_keywords", "guide_pilier"])(
    "%s de campagne : lit primaryKeyword dans la sortie finale (sans contexteGeneration)",
    (type) => {
      const sortieFinale = { title: "Un titre", primaryKeyword: "devis automatique btp" };
      expect(motCleDuJob(type, {}, sortieFinale)).toBe("devis automatique btp");
      expect(motCleDuJob(type, { primaryKeyword: "saisi" }, sortieFinale)).toBe("saisi");
    },
  );
  it.each(["blog_from_title", "qa_derived", "blog_from_rss", "comparison", "barometer_insight"])(
    "%s : la sortie porte un titre, une question ou un sujet, jamais jugé comme mot-clé",
    (type) => {
      expect(motCleDuJob(type, {}, { primaryKeyword: "Comment choisir une IA ?" })).toBeNull();
    },
  );
  it("chaîne vide ou non textuelle : traitée comme absente", () => {
    expect(
      motCleDuJob(
        "blog_article",
        { primaryKeyword: "" },
        { contexteGeneration: { resolvedKeyword: "x y" } },
      ),
    ).toBe("x y");
    expect(motCleDuJob("blog_article", { primaryKeyword: 3 }, null)).toBeNull();
  });
  it("rien de connu : null (aucun contrôle, comme aujourd'hui)", () => {
    expect(motCleDuJob("blog_article", null, null)).toBeNull();
    expect(motCleDuJob("blog_article", {}, {})).toBeNull();
  });
  it("contexteGeneration ignoré hors types à mot-clé : blog_from_title, contexte seul = null", () => {
    expect(
      motCleDuJob("blog_from_title", {}, { contexteGeneration: { resolvedKeyword: "x y" } }),
    ).toBeNull();
    expect(
      motCleDuJob("blog_from_title", null, { contexteGeneration: { resolvedKeyword: "x" } }),
    ).toBeNull();
    expect(
      motCleDuJob("guide_pilier", {}, { contexteGeneration: { resolvedKeyword: "x y" } }),
    ).toBe("x y");
  });
});
