import { describe, expect, it } from "vitest";
import { empreinteSortie, empreinteTexte } from "../empreinte";

const SORTIE = {
  title: "Titre",
  bodyHtml: "<p>Corps.</p>",
  metaDescription: "Méta.",
  directAnswer: "Réponse.",
  keyTakeaway: "Point clé.",
};

describe("empreinte du texte jugé", () => {
  it("les deux côtés calculent la même valeur", () => {
    expect(empreinteSortie(SORTIE)).toBe(
      empreinteTexte("Titre", "<p>Corps.</p>", {
        metaDescription: "Méta.",
        directAnswer: "Réponse.",
        keyTakeaway: "Point clé.",
      }),
    );
  });
  it.each(["metaDescription", "directAnswer", "keyTakeaway"])(
    "%s modifié change l'empreinte",
    (k) => {
      expect(empreinteSortie({ ...SORTIE, [k]: "Autre." })).not.toBe(empreinteSortie(SORTIE));
    },
  );
});

describe("empreinte : metaTitle et FAQ (item 7)", () => {
  const AVEC = { ...SORTIE, metaTitle: "Méta titre", faq: [{ question: "Q ?", answer: "R." }] };
  it("metaTitle modifié change l'empreinte", () => {
    expect(empreinteSortie({ ...AVEC, metaTitle: "Autre" })).not.toBe(empreinteSortie(AVEC));
  });
  it("une réponse de FAQ modifiée change l'empreinte", () => {
    expect(empreinteSortie({ ...AVEC, faq: [{ question: "Q ?", answer: "R2." }] })).not.toBe(
      empreinteSortie(AVEC),
    );
  });
  it("une question de FAQ ajoutée change l'empreinte", () => {
    expect(
      empreinteSortie({
        ...AVEC,
        faq: [...AVEC.faq, { question: "Q2 ?", answer: "R3." }],
      }),
    ).not.toBe(empreinteSortie(AVEC));
  });
  it("la porte écrit la même valeur que l'écran/serveur", async () => {
    const { contenuDepuisSortie, ligneDepuisVerdict } = await import("../observation");
    const contenu = contenuDepuisSortie("blog_article", AVEC)!;
    const ligne = ligneDepuisVerdict("j", contenu, {
      versionPorte: "v",
      verdict: "ok",
      note: 90,
      criteres: [],
      motifs: [],
      criteresAbsents: [],
      seuilsFiges: {},
    } as never);
    expect(ligne.criteres.empreinte).toBe(empreinteSortie(AVEC));
  });
});
