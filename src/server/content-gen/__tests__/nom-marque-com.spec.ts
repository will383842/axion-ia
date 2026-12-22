import { describe, expect, it } from "vitest";
import { normaliserNomMarqueCom, normaliserNomMarqueDansSortie } from "../nom-marque-com";
import { avecAltFrancais } from "../images/select-hero-image";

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

describe("MIN-1 · texte alternatif de la hero en français", () => {
  const hero = (alt: string) => ({
    source: "unsplash" as const,
    url: "https://images.unsplash.com/x",
    alt,
    assetId: null,
    photographerName: "P",
    photographerUrl: "u",
  });
  const input = { jobId: "j", contentType: "blog_from_title", primaryKeyword: "audit ia" };
  it("remplace une description anglaise par un alt français", () => {
    const r = avecAltFrancais(hero("a man sitting at a desk with a laptop"), {
      ...input,
      titre: "Auditer son IA",
    });
    expect(r.alt).toBe("Illustration : Auditer son IA");
  });
  it("garde un alt déjà français et se rabat sur le mot-clé sans titre", () => {
    expect(avecAltFrancais(hero("Une équipe en réunion"), input).alt).toBe("Une équipe en réunion");
    expect(avecAltFrancais(hero("the man and the woman on the desk"), input).alt).toBe(
      "Illustration : audit ia",
    );
  });
});
