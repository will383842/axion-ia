import { describe, expect, it } from "vitest";
import { ALL_KB_FACTS } from "../../../prisma/seeds/content-gen/seed-kb-facts";
import { resolvePriceTokens } from "../../content/pricing-tokens";
import {
  CLES_FAMILLE,
  blocsDuFait,
  descriptionCourte,
  domaineSource,
  estFaitImporte,
  extraitPropre,
  faitDuCorps,
  familleParCle,
  familleVisuelle,
  htmlAffichable,
  legendeChiffre,
  nomCourtSource,
  phrasesDuFait,
  pourcentage,
  prefixeFait,
  texteAffichable,
  titreCourt,
  titreDeFiche,
} from "./visuel-fiche";

/** Mêmes chemins que le seed (`upsertFact`) : titre à 120 caractères + « … », résumé à 300 caractères, coupés net. */
const FAITS = ALL_KB_FACTS.map((f) => {
  const texte = resolvePriceTokens(f.text, "fr");
  return {
    id: f.id,
    texte,
    titre: texte.slice(0, 120).replace(/[.…]$/, "") + "…",
    resume: texte.slice(0, 300),
    source: f.source,
    sourceUrl: f.sourceUrl,
  };
});

/** Mots entiers du texte d'origine : un texte rendu ne doit en contenir aucun autre (donc aucun demi-mot). */
const mots = (t: string): string[] =>
  t
    .replace(/…/g, " ")
    .split(/[\s\u00a0\u202f]+/)
    .map((m) => m.replace(/^[«(["'’]+|[»)\]"'’.,;:!?]+$/gu, ""))
    .filter(Boolean);

function sansMotCoupe(rendu: string, origine: string): boolean {
  const connus = new Set(mots(origine));
  return mots(rendu).every((m) => connus.has(m));
}

describe("familleVisuelle", () => {
  it("fiche importée : la famille vient du préfixe du slug", () => {
    const cas: ReadonlyArray<[string, string, string]> = [
      ["kb-fact-ai-act-001-fr", "reglement", "Règlement"],
      ["kb-fact-roi-ia-004-fr", "chiffre", "Chiffre"],
      ["kb-fact-ville-006-fr", "territoire", "Territoire"],
      ["kb-fact-audit-002-fr", "audit", "Audit IA"],
      ["kb-fact-form-008-fr", "formation", "Formation"],
      ["kb-fact-ua-003-fr", "accompagnement", "Accompagnement"],
      ["kb-fact-impl-003-fr", "mise-en-place", "Mise en place"],
      ["kb-fact-web-001-fr", "site-web", "Site web"],
      ["kb-fact-inconnue-001-fr", "repere", "Repère"],
    ];
    for (const [slug, cle, libelle] of cas) {
      const f = familleVisuelle(slug, "industry_use_case");
      expect([slug, f.cle, f.libelle]).toEqual([slug, cle, libelle]);
      expect(f.ancre).toBe(`famille-${cle}`);
      expect(f.teinte).toBe(cle);
    }
  });

  it("tous les préfixes réels des faits ont une famille autre que « repère »", () => {
    const prefixes = new Set(FAITS.map((f) => prefixeFait(`kb-fact-${f.id}-fr`)));
    expect(prefixes.size).toBeGreaterThanOrEqual(8);
    for (const f of FAITS) {
      expect(familleVisuelle(`kb-fact-${f.id}-fr`, "industry_use_case").cle, f.id).not.toBe(
        "repere",
      );
    }
  });

  it("fiche non importée : la famille vient du type, « repère » à défaut", () => {
    expect(familleVisuelle("un-guide", "guide").cle).toBe("methode");
    expect(familleVisuelle("insee-18", "fact").cle).toBe("chiffre");
    expect(familleVisuelle("rag", "glossary_term").cle).toBe("repere");
    expect(familleVisuelle("x", "type_inconnu").cle).toBe("repere");
    expect(estFaitImporte("un-guide")).toBe(false);
    expect(estFaitImporte("kb-fact-ville-006-fr")).toBe(true);
  });

  it("chaque famille a un libellé, un pluriel et un tracé de pictogramme sans remplissage ni carte", () => {
    const toutes = CLES_FAMILLE.map((cle) => familleParCle(cle));
    expect(new Set(toutes.map((f) => f.picto)).size).toBe(CLES_FAMILLE.length);
    for (const f of toutes) {
      expect(f.libelle).not.toBe("");
      expect(f.pluriel).not.toBe("");
      expect(f.picto).toMatch(/^M[\d\s.,a-zA-Z-]+$/);
    }
  });
});

describe("phrasesDuFait", () => {
  it("ne coupe ni une abréviation, ni un nombre décimal, ni le nom de marque", () => {
    const t =
      "L'art. 13 du règlement impose la transparence. Le taux passe à 2,5 % en un an. Axion-IA.com accompagne la mise en conformité ! Est-ce suffisant ? Oui.";
    expect(phrasesDuFait(t)).toEqual([
      "L'art. 13 du règlement impose la transparence.",
      "Le taux passe à 2,5 % en un an.",
      "Axion-IA.com accompagne la mise en conformité !",
      "Est-ce suffisant ?",
      "Oui.",
    ]);
  });

  it("ne coupe pas dans une parenthèse ouverte, ni après une initiale ou un mois abrégé", () => {
    expect(
      phrasesDuFait(
        "Le texte (cf. annexe III. Voir aussi l'annexe I) est en vigueur depuis déc. 2023. J. Dupont le confirme.",
      ),
    ).toEqual([
      "Le texte (cf. annexe III. Voir aussi l'annexe I) est en vigueur depuis déc. 2023.",
      "J. Dupont le confirme.",
    ]);
  });

  it("aucune réécriture : les phrases recollées redonnent le fait, pour tous les faits réels", () => {
    for (const f of FAITS) {
      const propre = f.texte.replace(/\s+/g, " ").trim();
      expect(phrasesDuFait(f.texte).join(" "), f.id).toBe(propre);
    }
  });

  it("texte vide : aucune phrase", () => {
    expect(phrasesDuFait("  ")).toEqual([]);
  });
});

describe("extraitPropre, titreCourt, descriptionCourte", () => {
  it("texte court et complet : rendu tel quel ; texte long : phrases entières d'abord", () => {
    expect(extraitPropre("Une phrase courte.", 80)).toBe("Une phrase courte.");
    const t =
      "L'AI Act définit quatre niveaux de risque pour les systèmes. Chaque niveau porte ses obligations. Le reste suit.";
    expect(extraitPropre(t, 100)).toBe(
      "L'AI Act définit quatre niveaux de risque pour les systèmes. Chaque niveau porte ses obligations.",
    );
  });

  it("résumé coupé au milieu d'un mot par l'import : le demi-mot disparaît, « … » marque la coupe", () => {
    const r = extraitPropre(
      "Le matin, un échange avec le dirigeant ; l'après-midi, pendant 4 heure",
      150,
    );
    expect(r).toBe("Le matin, un échange avec le dirigeant ; l'après-midi, pendant…");
  });

  it("faits réels : ni l'extrait, ni le titre, ni la description ne finissent au milieu d'un mot ; bornes tenues", () => {
    for (const f of FAITS) {
      for (const max of [90, 150]) {
        const e = extraitPropre(f.resume, max);
        expect(e.length, f.id).toBeLessThanOrEqual(max);
        expect(e.length, f.id).toBeGreaterThan(10);
        expect(sansMotCoupe(e, f.texte), `${f.id} : ${e}`).toBe(true);
      }
      const t = titreCourt(f.titre);
      expect(t.length, `${f.id} : ${t}`).toBeLessThanOrEqual(60);
      expect(t.length, `${f.id} : ${t}`).toBeGreaterThanOrEqual(20);
      expect(sansMotCoupe(t, f.texte), `${f.id} : ${t}`).toBe(true);
      const d = descriptionCourte(f.resume);
      expect(d.length, f.id).toBeLessThanOrEqual(155);
      expect(sansMotCoupe(d, f.texte), `${f.id} : ${d}`).toBe(true);
      // Un texte raccourci garde sa marque : il finit par « … » ou par une fin de phrase.
      expect(d, f.id).toMatch(/[.?!…»)]$/u);
    }
  });

  it("titre court : un titre déjà court et entier ne change pas", () => {
    expect(titreCourt("Part des entreprises qui utilisent l’IA")).toBe(
      "Part des entreprises qui utilisent l’IA",
    );
    expect(titreCourt("Un titre ".repeat(12).trim()).length).toBeLessThanOrEqual(60);
  });
});

describe("source", () => {
  it("domaineSource : nom d'hôte sans www, null si l'adresse est invalide", () => {
    expect(domaineSource("https://www.insee.fr/fr/statistiques/9025878")).toBe("insee.fr");
    expect(domaineSource("https://eur-lex.europa.eu/eli/reg/2026/1744/oj")).toBe(
      "eur-lex.europa.eu",
    );
    for (const mauvais of [
      "",
      "insee",
      "/fr/audit",
      "mailto:a@b.fr",
      "javascript:alert(1)",
      null,
    ]) {
      expect(domaineSource(mauvais)).toBeNull();
    }
  });

  it("nomCourtSource : l'organisme, avant le détail", () => {
    expect(nomCourtSource("EUR-Lex — Règlement (UE) 2024/1689, modifié par le règlement")).toBe(
      "EUR-Lex",
    );
    expect(nomCourtSource("Insee Première")).toBe("Insee Première");
    for (const f of FAITS) expect(nomCourtSource(f.source).length, f.id).toBeLessThanOrEqual(42);
  });
});

describe("texteAffichable", () => {
  it("« Axion-IA » seul devient « Axion-IA.com » ; le nom complet et les adresses ne changent pas", () => {
    expect(texteAffichable("Axion-IA forme les équipes. Voir Axion-IA.com.")).toBe(
      "Axion-IA.com forme les équipes. Voir Axion-IA.com.",
    );
    expect(texteAffichable("Source : Axion-IA — méthode")).toBe("Source : Axion-IA.com — méthode");
    expect(texteAffichable("la méthode d'Axion-IA.")).toBe("la méthode d'Axion-IA.com.");
    expect(texteAffichable("https://axion-ia.com/audits")).toBe("https://axion-ia.com/audits");
    expect(texteAffichable("contact@Axion-IA.fr")).toBe("contact@Axion-IA.fr");
  });

  it("htmlAffichable : seuls les textes changent, jamais une balise ni un attribut", () => {
    expect(
      htmlAffichable(
        '<p>Axion-IA <a href="https://x.fr/Axion-IA" title="Axion-IA">Axion-IA</a></p>',
      ),
    ).toBe('<p>Axion-IA.com <a href="https://x.fr/Axion-IA" title="Axion-IA">Axion-IA.com</a></p>');
  });

  it("aucun fait réel ne garde « Axion-IA » seul après le filet", () => {
    for (const f of FAITS) {
      expect(texteAffichable(f.texte), f.id).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });
});

describe("fiche : fait, titre de page, blocs, jauge", () => {
  it("faitDuCorps : paragraphe nu + source ; null pour un corps riche", () => {
    const corps =
      '<p>Un fait &amp; sa suite.</p><p><em>Source : <a href="https://www.insee.fr/x" rel="noopener noreferrer">Insee</a></em></p>';
    expect(faitDuCorps(corps)).toBe("Un fait & sa suite.");
    expect(faitDuCorps("<p>Seul.</p>")).toBe("Seul.");
    expect(faitDuCorps("<h2>Titre</h2><p>Texte.</p>")).toBeNull();
    expect(faitDuCorps('<p>Avec <a href="/fr/audit">un lien</a>.</p>')).toBeNull();
    expect(faitDuCorps("<p>Un.</p><p>Deux.</p>")).toBeNull();
  });

  it("titreDeFiche : la première phrase entière du fait, sans « … » ; sinon le titre raccourci proprement", () => {
    const fait =
      "L'AI Act définit 4 niveaux de risque : risque inacceptable (interdit), haut risque (obligations strictes), risque limité (obligations de transparence) et risque minimal (aucune obligation spécifique).";
    const titre = fait.slice(0, 120).replace(/[.…]$/, "") + "…";
    expect(titreDeFiche(titre, fait)).toBe(fait.replace(/\.$/, ""));
    // Sans le fait (corps riche) : coupe propre, marquée.
    expect(titreDeFiche(titre, null)).toMatch(/…$/);
    // Titre non coupé : inchangé.
    expect(titreDeFiche("Part des entreprises qui utilisent l’IA", fait)).toBe(
      "Part des entreprises qui utilisent l’IA",
    );
  });

  it("faits réels : le titre de page ne contient aucun demi-mot", () => {
    for (const f of FAITS) {
      const h1 = titreDeFiche(f.titre, f.texte);
      expect(sansMotCoupe(h1, f.texte), `${f.id} : ${h1}`).toBe(true);
      expect(h1.length, f.id).toBeLessThanOrEqual(300);
    }
  });

  it("blocsDuFait : chaque phrase une seule fois ; points clés à partir de 2 phrases restantes", () => {
    expect(blocsDuFait("Une. Deux.")).toEqual({ enBref: ["Une.", "Deux."], points: [] });
    expect(blocsDuFait("Une. Deux. Trois.")).toEqual({
      enBref: ["Une."],
      points: ["Deux.", "Trois."],
    });
    expect(blocsDuFait("Une. Deux. Trois. Quatre.")).toEqual({
      enBref: ["Une.", "Deux."],
      points: ["Trois.", "Quatre."],
    });
    for (const f of FAITS) {
      const { enBref, points } = blocsDuFait(f.texte);
      expect([...enBref, ...points].join(" "), f.id).toBe(f.texte.replace(/\s+/g, " ").trim());
      expect(enBref.length, f.id).toBeGreaterThanOrEqual(1);
      expect(enBref.length, f.id).toBeLessThanOrEqual(2);
      expect(points.length === 0 || points.length >= 2, f.id).toBe(true);
    }
  });

  it("pourcentage : valeur réelle entre 0 et 100, sinon pas de jauge", () => {
    expect(pourcentage("19 %")).toBe(19);
    expect(pourcentage("2,5 %")).toBe(2.5);
    expect(pourcentage("100 %")).toBe(100);
    for (const v of ["150 %", "×4", "12 heures", "8 pts", "3 ‰"]) expect(pourcentage(v)).toBeNull();
  });

  it("legendeChiffre : la phrase d'origine qui porte le chiffre, coupée proprement", () => {
    const t = "En 2025, 18 % des entreprises utilisent l’IA. Le reste observe.";
    expect(legendeChiffre(t, "18 %")).toBe("En 2025, 18 % des entreprises utilisent l’IA.");
    expect(legendeChiffre(t, "42 %")).toBeNull();
  });
});
