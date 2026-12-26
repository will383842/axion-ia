/** ACTU-SRC : sources d'actualité propres (nom d'éditeur, URL nettoyée, pas de hors-sujet). */
import { describe, expect, it } from "vitest";
import { appendSourcesSection, sourcesReellementCitees } from "../article-quality";
import { nettoyerUrlSource, titreSourceLisible } from "../../shared/sources-et-chapo";

describe("ACTU-SRC 1 — pas de libellé de requête comme nom de source", () => {
  it("un libellé de requête devient le nom de domaine de l'URL exacte", () => {
    expect(
      titreSourceLisible(
        '**Recherche RNCP "Intelligence artificielle"**',
        "https://www.francecompetences.fr/recherche/rncp/",
      ),
    ).toBe("francecompetences.fr");
  });
  it("un vrai titre d'éditeur reste intact", () => {
    expect(titreSourceLisible("Les Echos", "https://www.lesechos.fr/a")).toBe("Les Echos");
  });
});

describe("ACTU-SRC 2 — URL nettoyée et validée", () => {
  it.each(["`", "'", '"', ")", "]", ".", ",", ";"])("retire « %s » collé en fin", (c) => {
    expect(nettoyerUrlSource(`https://exemple.fr/page${c}`)).toBe("https://exemple.fr/page");
  });
  it("rejette une adresse invalide", () => {
    expect(nettoyerUrlSource("https://")).toBeNull();
    expect(nettoyerUrlSource("javascript:alert(1)")).toBeNull();
  });
  it("la section Sources n'écrit jamais l'accent grave dans le href", () => {
    const out = appendSourcesSection("<p>Texte.</p>", [], {
      url: "https://exemple.fr/actu`",
      title: "Exemple",
    });
    expect(out).toContain('href="https://exemple.fr/actu"');
    expect(out).not.toContain("`");
  });
});

describe("ACTU-SRC 3 — seulement les sources liées au fait", () => {
  it("source d'origine en premier ; Cnam / DARES non citées écartées", () => {
    const liste = sourcesReellementCitees(
      "<p>Une annonce.</p>",
      [
        { url: "https://www.cnam.fr/formations", title: "Cnam" },
        { url: "https://dares.travail-emploi.gouv.fr/x", title: "DARES" },
      ],
      { url: "https://about.fb.com/news/annonce", title: "Meta" },
    );
    expect(liste.map((s) => s.url)).toEqual(["https://about.fb.com/news/annonce"]);
  });
});
