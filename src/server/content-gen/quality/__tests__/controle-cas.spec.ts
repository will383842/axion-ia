/**
 * Tests : contrôle automatique des articles « étude de cas ».
 */

import { describe, expect, it } from "vitest";
import { analyserArticleCas } from "../controle-cas";

const CAS_FAUX = `
<h1>Accélérer le time-to-market d'une ETI avec l'IA</h1>
<h2>Fiche</h2>
<p>Exemple type, pas un client, aucun résultat chiffré.</p>
<h2>Résultat</h2>
<p>L'entreprise a réduit son délai de 30 % en six mois.</p>
<blockquote>« Cela a changé notre façon de travailler » — le directeur général</blockquote>
<h2>Sources</h2>
<ul><li><a href="https://exemple-sans-rapport.fr/page">Un site sans rapport</a></li></ul>
`;

const CAS_HONNETE = `
<h1>Démarche concrète : l'IA dans une ETI industrielle</h1>
<h2>Cadre</h2>
<p>Exemple type pour une entreprise industrielle de 200 salariés, pas un client.</p>
<h2>Étapes</h2>
<p>D'abord cartographier les usages, puis tester un outil de recherche documentaire.</p>
<h2>Repères</h2>
<p>D'après l'étude de l'INSEE, 10 % des entreprises utilisaient l'IA, voir <a href="https://www.insee.fr/fr/statistiques/1">INSEE</a>. Cela fait gagner 20 % de temps selon le rapport de la DARES.</p>
<h2>Sources</h2>
<ul><li><a href="https://www.insee.fr/fr/statistiques/1">INSEE</a></li></ul>
`;

describe("analyserArticleCas", () => {
  it("refuse un cas avec faux témoignage et « 30 % »", () => {
    const { problemes } = analyserArticleCas(CAS_FAUX, "case_study_local");
    expect(problemes.length).toBeGreaterThan(0);
    expect(problemes.join(" ")).toMatch(/Témoignage inventé/);
    expect(problemes.join(" ")).toMatch(/Résultat chiffré/);
  });

  it("détecte les sources de pied de page jamais citées", () => {
    const { problemes } = analyserArticleCas(CAS_FAUX, "case_study_local");
    expect(problemes.join(" ")).toMatch(/Sources de pied de page/);
  });

  it("détecte la contradiction exemple / cas réel", () => {
    const html = `<h2>Fiche</h2><p>Exemple type, pas un client.</p><p>Notre client a obtenu de bons résultats.</p>`;
    const { problemes } = analyserArticleCas(html, "case_study_local");
    expect(problemes.join(" ")).toMatch(/Contradiction/);
  });

  it("exige un cadrage explicite", () => {
    const { problemes } = analyserArticleCas(
      "<h2>Texte</h2><p>Rien de précis.</p>",
      "case_study_local",
    );
    expect(problemes.join(" ")).toMatch(/Aucune section/);
  });

  it("laisse passer un scénario honnête", () => {
    expect(analyserArticleCas(CAS_HONNETE, "case_study_local").problemes).toEqual([]);
  });

  it("ne touche pas aux autres types", () => {
    expect(analyserArticleCas(CAS_FAUX, "blog_article").problemes).toEqual([]);
    expect(analyserArticleCas(CAS_FAUX, null).problemes).toEqual([]);
    expect(analyserArticleCas(CAS_FAUX, undefined).problemes).toEqual([]);
  });
});
