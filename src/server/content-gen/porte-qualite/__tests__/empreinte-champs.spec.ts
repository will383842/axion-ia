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
