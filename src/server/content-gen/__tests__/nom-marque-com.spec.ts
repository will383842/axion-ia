import { describe, expect, it } from "vitest";
import { normaliserNomMarqueCom, normaliserNomMarqueDansSortie } from "../nom-marque-com";
import { readFileSync } from "node:fs";
import { altHeroFrancais } from "../images/alt-hero-francais";

describe("MIN-1 · « Axion-IA.com »", () => {
  it("ajoute .com quand il manque", () => {
    expect(normaliserNomMarqueCom("Chez Axion-IA, on forme. L'avis d'Axion-IA.")).toBe(
      "Chez Axion-IA.com, on forme. L'avis d'Axion-IA.com.",
    );
  });
  it("ne touche ni URL, ni e-mail, ni identifiant, ni la raison sociale", () => {
    const t =
      'https://axion-ia.com/fr <a href="https://Axion-IA.com/x">Axion-IA.com</a> contact@Axion-IA.fr src/Axion-IA/x Axion IA SAS Axion-IAx';
    expect(normaliserNomMarqueCom(t)).toBe(t);
  });
  it("normalise le nom de l'avis d'expert et le corps de la sortie", () => {
    const sortie: Record<string, unknown> = {
      slug: "avec-axion-ia",
      bodyHtml: "<p>Axion-IA accompagne.</p>",
      faq: [{ question: "Qui est Axion-IA ?", answer: "Axion-IA." }],
      expertQuote: { name: "Axion-IA", title: "Point de vue d'Axion-IA.com", text: "Axion-IA dit" },
    };
    normaliserNomMarqueDansSortie(sortie);
    expect(sortie["slug"]).toBe("avec-axion-ia");
    expect(sortie["bodyHtml"]).toBe("<p>Axion-IA.com accompagne.</p>");
    expect(sortie["faq"]).toEqual([
      { question: "Qui est Axion-IA.com ?", answer: "Axion-IA.com." },
    ]);
    expect(sortie["expertQuote"]).toEqual({
      name: "Axion-IA.com",
      title: "Point de vue d'Axion-IA.com",
      text: "Axion-IA.com dit",
    });
  });
});

describe("MIN-1 · texte alternatif de la hero en français (nouvelle génération seulement)", () => {
  const entree = { primaryKeyword: "audit ia" };
  it("remplace une description anglaise par un alt français", () => {
    expect(
      altHeroFrancais("a man sitting at a desk with a laptop", {
        ...entree,
        titre: "Auditer son IA",
      }),
    ).toBe("Illustration : Auditer son IA");
  });
  it("garde un alt déjà français et se rabat sur le mot-clé sans titre", () => {
    expect(altHeroFrancais("Une équipe en réunion", entree)).toBe("Une équipe en réunion");
    expect(altHeroFrancais("the man and the woman on the desk", entree)).toBe(
      "Illustration : audit ia",
    );
  });
  it("rien de rétroactif : selectHeroImage (appelé par backfill-hero) ne touche pas à l'alt", () => {
    const src = readFileSync(new URL("../images/select-hero-image.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/altImagePourLocale|avecAltFrancais|image-alt-fr/);
    expect(src).not.toMatch(/titre\??:/);
  });
});
