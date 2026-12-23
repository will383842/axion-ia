import { describe, it, expect } from "vitest";
import { appendSourcesSection, cleUrl, sourcesReellementCitees } from "../article-quality";
import { enforceIntentRequirements } from "../intent-enforcement";

const GENERIQUES = [
  { url: "https://www.cnam.fr/formations", title: "Cnam" },
  { url: "https://www.francecompetences.fr/recherche", title: "France Compétences" },
  { url: "https://dares.travail-emploi.gouv.fr/x", title: "DARES" },
  { url: "https://www.afnor.org/y", title: "AFNOR" },
];

describe("liste « Sources » = sources réellement citées (C28)", () => {
  it("n'ajoute aucune source de remplissage quand le texte n'en cite aucune", () => {
    const corps = "<p>Un texte sans lien.</p>";
    expect(appendSourcesSection(corps, GENERIQUES)).toBe(corps);
  });

  it("garde un lien du catalogue seulement si le corps le cite", () => {
    const corps =
      '<p>Selon la <a href="https://dares.travail-emploi.gouv.fr/x">DARES</a>, un chiffre.</p>';
    const out = appendSourcesSection(corps, GENERIQUES);
    expect(out).toContain('<section id="sources-axion">');
    expect(out).toContain("https://dares.travail-emploi.gouv.fr/x");
    expect(out).not.toContain("cnam.fr");
    expect(out).not.toContain("francecompetences");
    expect(out).not.toContain("afnor.org");
  });

  it("place la source de l'actualité en premier, puis les sources citées", () => {
    const corps = '<p>Voir <a href="https://www.afnor.org/y">AFNOR</a>.</p>';
    const liste = sourcesReellementCitees(corps, GENERIQUES, {
      url: "https://about.fb.com/news/annonce",
      title: "Meta",
    });
    expect(liste.map((s) => s.url)).toEqual([
      "https://about.fb.com/news/annonce",
      "https://www.afnor.org/y",
    ]);
  });

  it("dédoublonne la même page écrite de deux façons", () => {
    const corps = '<p><a href="https://aws.amazon.com/blogs/x/">billet</a></p>';
    const liste = sourcesReellementCitees(
      corps,
      [{ url: "https://aws.amazon.com/blogs/x", title: "AWS" }],
      { url: "https://www.aws.amazon.com/blogs/x#a", title: "AWS" },
    );
    expect(liste).toHaveLength(1);
  });

  it("l'étude citée dans le texte apparaît (cas du guide Brynjolfsson)", () => {
    const corps =
      '<p>L\'<a href="https://www.nber.org/papers/w31161">étude de Brynjolfsson, Li et Raymond</a> mesure…</p>';
    const out = appendSourcesSection(corps, [
      { url: "https://www.nber.org/papers/w31161", title: "Generative AI at Work" },
      ...GENERIQUES,
    ]);
    expect(out).toContain("nber.org/papers/w31161");
    expect(out).not.toContain("cnam.fr");
  });

  it("le plancher d'intent n'injecte plus de sources génériques", () => {
    const corps = "<p>Texte informatif.</p>";
    const r = enforceIntentRequirements({
      intent: "informational",
      bodyHtml: corps,
      citations: [],
    });
    expect(r.sourcesInjected).toBe(0);
    expect(r.bodyHtml).toBe(corps);
  });
});

describe("option toutesLues (sources réellement lues)", () => {
  it("garde toutes les sources lues sans href dans le corps", () => {
    const corps = "<p>Texte sans lien.</p>";
    const out = appendSourcesSection(corps, GENERIQUES, null, { toutesLues: true });
    expect(out).toContain("cnam.fr");
    expect(out).toContain("afnor.org");
  });

  it("sans l'option, le filtre href du catalogue reste actif", () => {
    expect(sourcesReellementCitees("<p>x</p>", GENERIQUES)).toEqual([]);
  });
});

describe("cleUrl : la requête qui désigne la page est gardée", () => {
  it("?p=1 et ?p=2 sont deux clés", () => {
    expect(cleUrl("https://site.fr/?p=1")).not.toBe(cleUrl("https://site.fr/?p=2"));
    expect(cleUrl("https://site.fr?p=1")).toBe(cleUrl("https://www.site.fr/?p=1#a"));
  });
  it("identifiant sur un chemin non vide : gardé ; suivi utm_* : perdu", () => {
    expect(cleUrl("https://site.fr/a?id=1")).not.toBe(cleUrl("https://site.fr/a?id=2"));
    expect(cleUrl("https://site.fr/a?utm_source=x")).toBe(cleUrl("https://site.fr/a/"));
  });
  it("paramètre quelconque gardé, suivis connus ignorés", () => {
    expect(cleUrl("https://site.fr/a?slug=x")).not.toBe(cleUrl("https://site.fr/a?slug=y"));
    expect(cleUrl("https://site.fr/a?utm_source=z")).toBe(cleUrl("https://site.fr/a"));
    expect(cleUrl("https://site.fr/a?fbclid=1&gclid=2&mc_cid=3&mc_eid=4&ref_src=5")).toBe(
      cleUrl("https://site.fr/a"),
    );
    expect(cleUrl("https://site.fr/a?slug=x&utm_medium=m")).toBe(
      cleUrl("https://site.fr/a?slug=x"),
    );
  });
});
