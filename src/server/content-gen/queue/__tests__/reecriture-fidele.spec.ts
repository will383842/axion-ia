import { describe, expect, it } from "vitest";
import {
  doitSelectionnerUnMotCle,
  photoDeLArticle,
  photoDeLaSortie,
  sujetDeLaReecriture,
} from "../reecriture-fidele";

describe("F129 sujet d'une réécriture", () => {
  const prev = {
    title: "Formation IA à Lyon",
    contexteGeneration: { resolvedKeyword: "formation ia lyon", targetSearchIntent: "commercial" },
  };
  it("job de campagne sans primaryKeyword : même mot-clé, sélecteur jamais appelé", () => {
    const s = sujetDeLaReecriture("blog_article", {}, prev);
    expect(s.motCle).toBe("formation ia lyon");
    expect(s.intent).toBe("commercial");
    expect(
      doitSelectionnerUnMotCle({
        reprise: false,
        reecriture: true,
        motCle: s.motCle,
        contentType: "blog_article",
      }),
    ).toBe(false);
  });
  it("aucun mot-clé retrouvé : repli sur le titre, sélecteur toujours écarté", () => {
    const s = sujetDeLaReecriture("blog_article", {}, { title: "Un titre" });
    expect(s.motCle).toBe("Un titre");
    expect(
      doitSelectionnerUnMotCle({
        reprise: false,
        reecriture: true,
        motCle: undefined,
        contentType: "blog_article",
      }),
    ).toBe(false);
  });
  it("première génération : le sélecteur est appelé", () => {
    expect(
      doitSelectionnerUnMotCle({
        reprise: false,
        reecriture: false,
        motCle: undefined,
        contentType: "blog_article",
      }),
    ).toBe(true);
  });
});

describe("F129 photo d'en-tête", () => {
  it("photo Unsplash complète reprise telle quelle", () => {
    const p = photoDeLaSortie({
      heroImageFilePath: "https://images.unsplash.com/photo-1",
      heroImageAlt: "Équipe en formation",
      heroImageSource: "unsplash",
      heroImagePhotographerName: "Jeanne",
      heroImagePhotographerUrl: "https://unsplash.com/@jeanne",
    });
    expect(p).toMatchObject({
      url: "https://images.unsplash.com/photo-1",
      alt: "Équipe en formation",
    });
    expect(p?.photographerName).toBe("Jeanne");
  });
  it("photo Unsplash sans crédit : non reprise", () => {
    expect(
      photoDeLaSortie({
        heroImageFilePath: "https://images.unsplash.com/photo-1",
        heroImageAlt: "Alt",
        heroImageSource: "unsplash",
      }),
    ).toBeNull();
    expect(
      photoDeLArticle(
        {
          featuredImage: "https://images.unsplash.com/p",
          featuredImageAltFr: "Alt",
        },
        "Titre",
      ),
    ).toBeNull();
  });
  it("article sans alt : photo gardée, alt « Illustration : <titre> »", () => {
    const p = photoDeLArticle(
      { featuredImage: "/banque/x.jpg", featuredImageAltFr: null },
      "Mon titre",
    );
    expect(p?.alt).toBe("Illustration : Mon titre");
    expect(photoDeLArticle({ featuredImage: null, featuredImageAltFr: "Alt" }, "T")).toBeNull();
  });
  it("article : alt anglais repris passe en « Illustration : <titre> »", () => {
    const p = photoDeLArticle(
      { featuredImage: "/banque/x.jpg", featuredImageAltFr: "A team working in an office" },
      "Mon titre",
    );
    expect(p?.alt).toBe("Illustration : Mon titre");
  });
  it("sans alt ou absente : non reprise ; article complet repris", () => {
    expect(photoDeLaSortie({ heroImageFilePath: "/x.jpg" })).toBeNull();
    expect(photoDeLaSortie(null)).toBeNull();
    expect(
      photoDeLArticle({ featuredImage: "/banque/x.jpg", featuredImageAltFr: "Alt" }, "T")?.url,
    ).toBe("/banque/x.jpg");
  });
});
