import { describe, expect, it } from "vitest";
import { sansDocumentsInternes } from "./sans-documents-internes";
import { intitulesDocumentsInternes } from "./intitules-documents-internes";
import { parseFaqItems } from "./faq-items";
// eslint-disable-next-line no-restricted-imports -- le test vérifie le FAQPage réellement émis par les pages
import { faqPageUnique } from "@/components/content-gen/faq-page-unique";

describe("intitulesDocumentsInternes (dérivés de la kb)", () => {
  it("contient les intitulés des fichiers kb, pas les sources externes", () => {
    const t = intitulesDocumentsInternes();
    expect(t).toContain("Livrables audit type");
    expect(t.some((x) => /CNIL|INSEE|EUR-Lex/.test(x))).toBe(false);
  });
});

describe("sansDocumentsInternes", () => {
  it.each([
    "(source : Axion-IA — Livrables audit type)",
    "(source interne : Livrables audit type)",
    "(Axion-IA — Livrables audit type)",
    "(source : Axion-IA, Méthodologie implémentations 2026)",
    "(source : Axion-IA — Programme dirigeants IA v1.3)",
    "(Axion-IA, Module v1.1)",
    "(Source interne : Axion-IA — Catalogue formations 2026)",
  ])("retire %s", (parenthese) => {
    expect(sansDocumentsInternes(`<p>La charge baisse ${parenthese}.</p>`)).toBe(
      "<p>La charge baisse.</p>",
    );
  });

  it.each([
    ["tiret U+2010", "(source : Axion-IA \u2010 Livrables audit type)"],
    ["tiret U+2011", "(source : Axion\u2011IA \u2011 Livrables audit type)"],
    ["tiret U+2013", "(source : Axion-IA \u2013 Livrables audit type)"],
    ["tiret U+2014", "(source : Axion-IA \u2014 Livrables audit type)"],
    [
      "espaces insécables",
      "(source\u00a0:\u00a0Axion-IA\u202f—\u00a0Livrables\u00a0audit\u00a0type)",
    ],
    ["&nbsp;", "(source&nbsp;:&nbsp;Axion-IA&nbsp;&mdash;&nbsp;Livrables audit type)"],
    ["&#8209;", "(source : Axion&#8209;IA &#8209; Livrables audit type)"],
    ["&mdash;", "(source : Axion-IA &mdash; Livrables audit type)"],
  ])("variante : %s", (_nom, parenthese) => {
    expect(sansDocumentsInternes(`<p>Un point ${parenthese}.</p>`)).toBe("<p>Un point.</p>");
  });

  it("nettoie espaces et ponctuation laissés", () => {
    expect(sansDocumentsInternes("A (source : Axion-IA — Livrables audit type) , B.")).toBe(
      "A, B.",
    );
    expect(sansDocumentsInternes("A (source interne : Livrables audit type) B")).toBe("A B");
    expect(sansDocumentsInternes("A  (source interne : Livrables audit type).")).toBe("A.");
    expect(sansDocumentsInternes("(source interne : Livrables audit type) Suite")).toBe("Suite");
    const r = sansDocumentsInternes("Fin (Axion-IA — Catalogue offres 2026) : suite");
    expect(r).not.toMatch(/ {2}/);
    expect(r).not.toMatch(/ [.,]/);
  });

  it("ne retire jamais un texte légitime", () => {
    const html =
      "<p>Hausse de 12 % (source : INSEE) (source : Insee, Enquête TIC 2025). Un document interne du client (Livrables audit type) reste. (source : Axion-IA) et (Axion-IA, notre équipe).</p>";
    expect(sansDocumentsInternes(html)).toBe(html);
  });

  it("ne touche ni un lien, ni un attribut", () => {
    const html =
      '<p><a href="/x" title="(source : Axion-IA — Livrables audit type)">Voir (source : Axion-IA — Livrables audit type)</a> <img alt="(source interne : Livrables audit type)"></p>';
    expect(sansDocumentsInternes(html)).toBe(html);
  });

  it("ne mange pas une phrase ni une parenthèse imbriquée", () => {
    const html = "<p>Avant (voir (Axion-IA, Bilan 2026)) après. Suite (Axion-IA, Bilan).</p>";
    expect(sansDocumentsInternes(html)).toBe("<p>Avant (voir) après. Suite (Axion-IA, Bilan).</p>");
  });

  it("garde les sauts de ligne : deux paragraphes et deux puces ne fusionnent pas", () => {
    expect(sansDocumentsInternes("Texte (source : Axion-IA — Livrables audit type)\n\nSuite")).toBe(
      "Texte\n\nSuite",
    );
    expect(sansDocumentsInternes("- a (Axion-IA — Livrables audit type)\n- b")).toBe("- a\n- b");
    expect(sansDocumentsInternes("a\n(Axion-IA — Livrables audit type) b")).toBe("a\nb");
    // repli (document hors kb) : mêmes garanties
    expect(sansDocumentsInternes("Texte (Axion-IA — Plan interne 2026)\n\nSuite")).toBe(
      "Texte\n\nSuite",
    );
    expect(sansDocumentsInternes("- a (Axion-IA, Guide maison v2)\n- b")).toBe("- a\n- b");
  });

  it("le repli par année ou version ne retire pas une parenthèse légitime", () => {
    for (const t of [
      "(Axion-IA, fondée en 2023)",
      "(Axion-IA — 12 clients accompagnés en 2025)",
      "(Axion-IA, depuis 2024)",
      "(Axion-IA — une équipe en 2024)",
      "(Axion-IA, Un nom beaucoup trop long pour être un intitulé de document interne 2026)",
    ]) {
      const html = `<p>Une phrase ${t}. Suite.</p>`;
      expect(sansDocumentsInternes(html)).toBe(html);
    }
  });

  it("le repli retire un nom de document absent de la kb (majuscule, ≤ 60 car., année ou version)", () => {
    expect(sansDocumentsInternes("Un point (source : Axion-IA — Note de cadrage 2025).")).toBe(
      "Un point.",
    );
    expect(sansDocumentsInternes("Un point (Axion-IA, Charte éditoriale v2.1).")).toBe("Un point.");
  });

  it("ne modifie pas un lien markdown, comme un <a>", () => {
    const md = "Voir [rapport (source : Axion-IA — Livrables audit type)](https://x.fr/a) ici.";
    expect(sansDocumentsInternes(md)).toBe(md);
    expect(sansDocumentsInternes(`${md} Puis (source : Axion-IA — Livrables audit type).`)).toBe(
      `${md} Puis.`,
    );
  });

  it("fonctionne sur du texte brut (description, TL;DR, RSS, markdown)", () => {
    expect(
      sansDocumentsInternes("Un audit en 5 jours (source interne : Livrables audit type)."),
    ).toBe("Un audit en 5 jours.");
    expect(sansDocumentsInternes("")).toBe("");
  });
});

describe("FAQ affichée et JSON-LD FAQPage", () => {
  const brut = [
    {
      question: "Que contient le livrable d'audit pour une PME ?",
      answer:
        "Un rapport priorisé et un plan d'action chiffré (source : Axion-IA — Livrables audit type), sans jargon.",
    },
    {
      question: "Quelle part des PME utilise l'IA aujourd'hui en France ?",
      answer: "Environ 10 % (source : INSEE), en hausse (source interne : Livrables audit type).",
    },
  ];

  it("parseFaqItems retire la mention, garde la source externe", () => {
    const items = parseFaqItems(brut);
    expect(JSON.stringify(items)).not.toMatch(/Livrables audit type|Axion-IA/);
    expect(items[1]!.answer).toContain("(source : INSEE)");
  });

  it("le JSON-LD FAQPage (corps + faqJson) ne cite aucun document interne", () => {
    const corps =
      "<h2>Questions fréquentes</h2><h3>Que livrez-vous exactement ?</h3><p>Un rapport priorisé avec plan d'action (source : Axion-IA — Livrables audit type).</p>";
    const { jsonLd } = faqPageUnique(
      parseFaqItems(brut),
      sansDocumentsInternes(corps),
      "2026-12-01",
    );
    const sortie = JSON.stringify(jsonLd);
    expect(sortie).not.toMatch(/Livrables audit type/);
    expect(sortie).toContain("INSEE");
    expect(sortie).toContain("Que livrez-vous exactement");
    // Garde-fou : sans la fonction, le JSON-LD citerait bien le document interne.
    const sans = JSON.stringify(faqPageUnique([], corps, "2026-12-01").jsonLd);
    expect(sans).toMatch(/Livrables audit type/);
  });

  it("le mode strict (gate de publication) juge le texte tel qu'écrit", () => {
    const items = parseFaqItems(brut, { strict: true });
    expect(JSON.stringify(items)).toMatch(/Livrables audit type/);
  });
});
