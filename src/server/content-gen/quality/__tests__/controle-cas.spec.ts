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

// Remplissage sans chiffre ni verbe de résultat, pour atteindre la longueur exigée.
const REMPLISSAGE =
  "<p>" +
  "Cette étape demande de lister les tâches, de choisir un outil adapté et de former les équipes. ".repeat(
    110,
  ) +
  "</p>";

const CAS_HONNETE = `
<h1>Démarche concrète : l'IA dans une ETI industrielle</h1>
<h2>Cadre</h2>
<p>Guide pour une entreprise industrielle de 200 salariés.</p>
${REMPLISSAGE}
<h2>Étapes</h2>
<p>D'abord cartographier les usages, puis tester un outil de recherche documentaire.</p>
${REMPLISSAGE}
<h2>Repères</h2>
<p>D'après l'étude de l'INSEE, 10 % des entreprises utilisaient l'IA, voir <a href="https://www.insee.fr/fr/statistiques/1">INSEE</a>. Cela fait gagner 20 % de temps selon le rapport de la DARES (<a href="https://dares.travail-emploi.gouv.fr/r">DARES</a>), la <a href="https://www.cci.fr/x">CCI</a> et <a href="https://www.bpifrance.fr/y">Bpifrance</a>.</p>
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

  it("n'exige plus de section « exemple fictif »", () => {
    const { problemes } = analyserArticleCas(CAS_HONNETE, "case_study_local");
    expect(problemes.join(" ")).not.toMatch(/exemple fictif/);
  });

  it("exige au moins 4 sources réelles citées dans le texte", () => {
    const html = CAS_HONNETE.replace(
      /<a href="https:\/\/(?:www\.cci|www\.bpifrance)[^>]*>[^<]*<\/a>/g,
      "x",
    );
    expect(analyserArticleCas(html, "case_study_local").problemes.join(" ")).toMatch(
      /Moins de 4 sources/,
    );
  });

  it("exige 1 500 mots", () => {
    const html = CAS_HONNETE.replaceAll(REMPLISSAGE, "<p>Court.</p>");
    expect(analyserArticleCas(html, "case_study_local").problemes.join(" ")).toMatch(
      /Texte trop court/,
    );
  });

  it("laisse passer un scénario honnête", () => {
    expect(analyserArticleCas(CAS_HONNETE, "case_study_local").problemes).toEqual([]);
  });

  it("ne touche pas aux autres types", () => {
    expect(analyserArticleCas(CAS_FAUX, "blog_article").problemes).toEqual([]);
    expect(analyserArticleCas(CAS_FAUX, null).problemes).toEqual([]);
    expect(analyserArticleCas(CAS_FAUX, undefined).problemes).toEqual([]);
  });

  describe("non-faux-positifs", () => {
    const sans = (html: string) => analyserArticleCas(html, "case_study_local").problemes.join(" ");

    it("blockquote RGPD « responsable du traitement » : pas un témoignage", () => {
      const html = `<h2>RGPD</h2><blockquote>Le responsable du traitement informe les personnes concernées de leurs droits.</blockquote>`;
      expect(sans(html)).not.toMatch(/Témoignage inventé/);
    });

    it("blockquote avec un lien de source : pas un témoignage", () => {
      const html = `<blockquote>Les entreprises doivent former leurs équipes — <a href="https://www.cnil.fr/x">client CNIL</a></blockquote>`;
      expect(sans(html)).not.toMatch(/Témoignage inventé/);
    });

    it("nom de produit entre guillemets suivi du mot client : pas un témoignage", () => {
      const html = `<p>L'outil « Assistant documentaire maison » sert un client interne par service.</p>`;
      expect(sans(html)).not.toMatch(/Témoignage inventé/);
    });

    it("citation suivie d'un tiret et d'un rôle : témoignage inventé", () => {
      const html = `<p>« Cela a changé notre façon de travailler » - le directeur</p>`;
      expect(sans(html)).toMatch(/Témoignage inventé/);
    });

    it("« Ressources utiles » n'est pas un pied de page « Sources »", () => {
      const html = `<h2>Ressources utiles</h2><ul><li><a href="https://exemple-sans-rapport.fr/p">Un site</a></li></ul>`;
      expect(sans(html)).not.toMatch(/Sources de pied de page/);
    });

    it("« 3 mois » sans résultat n'est pas un résultat chiffré", () => {
      const html = `<h2>Délais</h2><p>Prévoyez environ 3 mois pour la phase pilote.</p>`;
      expect(sans(html)).not.toMatch(/Résultat chiffré/);
    });

    it("« réduit en 3 mois » sans source reste un résultat chiffré", () => {
      const html = `<h2>Effet</h2><p>L'équipe a réduit ses délais en 3 mois.</p>`;
      expect(sans(html)).toMatch(/Résultat chiffré/);
    });

    it("un montant de nos offres n'est pas un résultat", () => {
      const html = `<h2>Offre</h2><p>La Journée IA coûte 1 490 € et permet de former l'équipe.</p>`;
      expect(sans(html)).not.toMatch(/Résultat chiffré/);
    });

    it("un lien vers axion-ia.com ne vaut pas source", () => {
      const html = `<h2>Effet</h2><p>On a gagné 20 % de temps, voir <a href="https://www.axion-ia.com/blog/x">notre article</a>.</p>`;
      expect(sans(html)).toMatch(/Résultat chiffré/);
    });

    it("« a économisé 12 000 € » sans source est refusé (verbe accentué)", () => {
      const html = `<h2>Effet</h2><p>Le service a économisé 12 000 € sur l'année.</p>`;
      expect(sans(html)).toMatch(/Résultat chiffré/);
    });

    it("deux sections Sources : toutes deux sont des pieds de page", () => {
      const html = `<h2>Cadre</h2><p>Texte sans aucun lien.</p>
<h2>Sources</h2><ul><li><a href="https://www.insee.fr/a">INSEE</a></li><li><a href="https://www.cnil.fr/b">CNIL</a></li></ul>
<h2>Sources</h2><ul><li><a href="https://www.dares.travail-emploi.gouv.fr/c">DARES</a></li><li><a href="https://www.bpifrance.fr/d">Bpifrance</a></li></ul>`;
      const r = sans(html);
      expect(r).toMatch(/Sources de pied de page/);
      expect(r).toMatch(/Moins de 4 sources réelles citées dans le texte \(0\)/);
    });

    it("étiquette d'hôte cherchée comme mot entier (« insee » dans « inseeable »)", () => {
      const html = `<h2>Cadre</h2><p>Ce mot inseeable ne cite rien.</p>
<h2>Sources</h2><ul><li><a href="https://www.insee.fr/a">Une page</a></li></ul>`;
      expect(sans(html)).toMatch(/Sources de pied de page/);
    });

    it("étiquette d'hôte citée comme mot entier : source comptée", () => {
      const html = `<h2>Cadre</h2><p>Selon l'INSEE, la part augmente.</p>
<h2>Sources</h2><ul><li><a href="https://www.insee.fr/a">Une page</a></li></ul>`;
      expect(sans(html)).not.toMatch(/Sources de pied de page/);
    });

    it("noms génériques (data, economie, service-public, entreprendre) ne comptent pas comme citation", () => {
      const html = `<h2>Cadre</h2><p>Les data et l'economie, avec le service-public pour entreprendre.</p>
<h2>Sources</h2><ul><li><a href="https://www.data.gouv.fr/a">Une page</a></li><li><a href="https://www.economie.gouv.fr/b">Une page</a></li><li><a href="https://www.service-public.fr/c">Une page</a></li><li><a href="https://entreprendre.service-public.fr/d">Une page</a></li></ul>`;
      expect(sans(html)).toMatch(/Sources de pied de page/);
    });

    it("un lien vers un sous-domaine d'axion-ia.com ne vaut pas source", () => {
      const html = `<h2>Effet</h2><p>On a gagné 20 % de temps, voir <a href="https://blog.axion-ia.com/x">notre article</a>.</p>`;
      expect(sans(html)).toMatch(/Résultat chiffré/);
    });

    it("blockquote avec lien vers axion-ia.com (sous-domaine compris) : reste un témoignage inventé", () => {
      const html = `<blockquote>Cela a changé notre façon de travailler — le directeur <a href="https://app.axion-ia.com/x">lien</a></blockquote>`;
      expect(sans(html)).toMatch(/Témoignage inventé/);
    });
  });
});
