import { describe, expect, it } from "vitest";

import {
  FAMILLES_VISUELLES,
  descriptionCourte,
  domaineSource,
  extraitPropre,
  extraitRepeteTitre,
  familleVisuelle,
  htmlAffichable,
  nomCourtSource,
  phrasePorteuse,
  phrasesDuFait,
  pourcentageDuChiffre,
  prefixeFamille,
  texteAffichable,
  texteDuFait,
  titreCourt,
  titreDeFiche,
} from "./visuel-fiche";

const AI_ACT =
  "L'AI Act européen (Règlement UE 2024/1689) est entré en vigueur le 1er août 2024, avec une application par étapes : pratiques interdites et maîtrise de l'IA (art. 4) depuis le 2 février 2025, modèles d'IA à usage général depuis le 2 août 2025, transparence (art. 50) depuis le 2 août 2026. Le règlement (UE) 2026/1744 (omnibus IA, en vigueur le 27 juillet 2026) a reporté les obligations des systèmes à haut risque au 2 décembre 2027 (annexe III) et au 2 août 2028 (annexe I). Dates à vérifier sur EUR-Lex.";
const PARIS =
  "Paris intra-muros compte environ 2,1 millions d'habitants (INSEE 2021). L'aire urbaine de Paris regroupe plus de 12 millions de personnes, soit 18 % de la population française.";
/** Titre, titre de balise et extrait tels que l'import les écrit. */
const titreImport = (fait: string) => fait.slice(0, 120).replace(/[.…]$/, "") + "…";
const extraitImport = (fait: string) => fait.slice(0, 300);

/** Vrai si `court` s'arrête à une limite de mot de `long` (jamais au milieu d'un mot). */
function finitSurUnMotEntier(court: string, long: string): boolean {
  const base = court.replace(/…$/, "").trimEnd();
  if (!long.startsWith(base)) return false;
  const suivant = long[base.length];
  return suivant === undefined || !/[\p{L}\d]/u.test(suivant) || !/[\p{L}\d]$/u.test(base);
}

describe("familleVisuelle", () => {
  it("fiches importées : la famille se lit dans l'adresse", () => {
    const cas: ReadonlyArray<[string, string]> = [
      ["kb-fact-ai-act-001-fr", "Règlement"],
      ["kb-fact-roi-ia-004-fr", "Chiffre"],
      ["kb-fact-ville-012-fr", "Territoire"],
      ["kb-fact-audit-002-fr", "Méthode"],
      ["kb-fact-form-010-fr", "Formation"],
      ["kb-fact-ua-003-fr", "Accompagnement"],
      ["kb-fact-impl-020-fr", "Mise en place"],
      ["kb-fact-web-001-fr", "Site web"],
      ["kb-fact-inconnue-001-fr", "Repère"],
    ];
    for (const [slug, libelle] of cas) {
      expect(familleVisuelle(slug, "industry_use_case").libelle, slug).toBe(libelle);
    }
    expect(prefixeFamille("kb-fact-ai-act-001-fr")).toBe("ai-act");
    expect(prefixeFamille("un-devis-plus-rapide")).toBeNull();
  });

  it("autres fiches : la famille suit le type, « Repère » à défaut", () => {
    expect(familleVisuelle("insee-18", "fact").cle).toBe("chiffre");
    expect(familleVisuelle("a-ou-b", "comparison").cle).toBe("methode");
    expect(familleVisuelle("un-devis-plus-rapide", "industry_use_case").cle).toBe("repere");
    expect(familleVisuelle("x", "type_inconnu").cle).toBe("repere");
    // Une adresse d'import ne change pas la famille d'une fiche d'un autre type.
    expect(familleVisuelle("kb-fact-ville-001-fr", "guide").cle).toBe("methode");
  });

  it("chaque famille a un libellé, une teinte et un pictogramme au trait ; clés et teintes uniques", () => {
    expect(FAMILLES_VISUELLES.length).toBeLessThanOrEqual(9);
    expect(new Set(FAMILLES_VISUELLES.map((f) => f.cle)).size).toBe(FAMILLES_VISUELLES.length);
    expect(new Set(FAMILLES_VISUELLES.map((f) => f.teinte)).size).toBe(FAMILLES_VISUELLES.length);
    for (const f of FAMILLES_VISUELLES) {
      expect(f.libelle.length).toBeGreaterThan(3);
      expect(f.pluriel.length).toBeGreaterThan(3);
      expect(f.teinte).toMatch(/^[a-z]+$/);
      expect(f.picto.length).toBeGreaterThan(0);
      for (const trace of f.picto) expect(trace).toMatch(/^M[\d\s.,a-zA-Z-]+$/);
    }
  });
});

describe("phrasesDuFait", () => {
  it("découpe en phrases entières, sans rien changer", () => {
    expect(phrasesDuFait(PARIS)).toEqual([
      "Paris intra-muros compte environ 2,1 millions d'habitants (INSEE 2021).",
      "L'aire urbaine de Paris regroupe plus de 12 millions de personnes, soit 18 % de la population française.",
    ]);
    expect(phrasesDuFait(PARIS).join(" ")).toBe(PARIS);
  });

  it("« art. 13 », une décimale et « Axion-IA.com » ne coupent pas", () => {
    expect(phrasesDuFait(AI_ACT)).toHaveLength(3);
    expect(phrasesDuFait(AI_ACT)[2]).toBe("Dates à vérifier sur EUR-Lex.");
    const t =
      "Le règlement impose une notice (art. 13 du texte). Axion-IA.com forme vos équipes en 2,5 jours. Voir l'art. 50 pour la suite.";
    expect(phrasesDuFait(t)).toEqual([
      "Le règlement impose une notice (art. 13 du texte).",
      "Axion-IA.com forme vos équipes en 2,5 jours.",
      "Voir l'art. 50 pour la suite.",
    ]);
  });

  it("abréviation devant un chiffre, initiale, question, phrase qui commence par un chiffre", () => {
    expect(phrasesDuFait("Voir p. 12 du rapport. La suite est page 14.")).toHaveLength(2);
    expect(phrasesDuFait("Le rapport de M. Dupont est paru. Il compte 40 pages.")).toHaveLength(2);
    expect(phrasesDuFait("Combien de temps ? Une journée. 30 % des équipes suivent.")).toEqual([
      "Combien de temps ?",
      "Une journée.",
      "30 % des équipes suivent.",
    ]);
    expect(phrasesDuFait("  ")).toEqual([]);
    expect(phrasesDuFait("Une seule phrase sans point")).toEqual(["Une seule phrase sans point"]);
  });
});

describe("texteDuFait", () => {
  it("premier paragraphe d'un corps d'import, sans balises ni entités", () => {
    const corps = `<p>${PARIS.replace("d'h", "d&#x27;h")}</p><p><em>Source : <a href="https://www.insee.fr/x">INSEE</a></em></p>`;
    expect(texteDuFait(corps)).toBe(PARIS);
  });
  it("corps riche, à plusieurs paragraphes, vide, ou réduit à une ligne de source : null", () => {
    expect(texteDuFait("<h2>Titre</h2><p>Texte.</p>")).toBeNull();
    expect(texteDuFait("<p>Un paragraphe.</p><p>Un second paragraphe.</p>")).toBeNull();
    expect(texteDuFait("")).toBeNull();
    expect(texteDuFait("<p><em>Source : INSEE</em></p>")).toBeNull();
  });
});

describe("extraitPropre", () => {
  it("texte entier et assez court : rendu tel quel", () => {
    expect(extraitPropre("Un résumé.", 160)).toBe("Un résumé.");
    expect(extraitPropre("Un résumé sans point", 160)).toBe("Un résumé sans point");
    expect(extraitPropre("Un titre abrégé par son auteur…", 160)).toBe(
      "Un titre abrégé par son auteur…",
    );
  });

  it("coupe à la fin de phrase quand une phrase tient", () => {
    expect(extraitPropre(PARIS, 120)).toBe(
      "Paris intra-muros compte environ 2,1 millions d'habitants (INSEE 2021).",
    );
    expect(extraitPropre(extraitImport(AI_ACT), 400)).not.toMatch(/…$/);
  });

  it("jamais au milieu d'un mot : extraits et titres de l'import, à toutes les longueurs", () => {
    const faits = [
      AI_ACT,
      PARIS,
      "Selon McKinsey Global Institute (2023), l'adoption de l'IA générative pourrait ajouter 2 600 à 4 400 milliards USD par an à l'économie mondiale, avec des gains de productivité de 40 % dans certains processus administratifs.",
      "Un audit IA comprend cinq dimensions : conformité au règlement, sécurité des accès, qualité des modèles et gouvernance des données, puis un plan d'action classé par priorité pour la direction et les équipes concernées par le projet.",
    ];
    for (const fait of faits) {
      for (const source of [extraitImport(fait), titreImport(fait), fait.slice(0, 70)]) {
        for (const max of [60, 90, 120, 155, 200]) {
          const r = extraitPropre(source, max);
          expect(r.length, `${max} : ${r}`).toBeLessThanOrEqual(max);
          expect(r.length).toBeGreaterThan(0);
          expect(finitSurUnMotEntier(r, fait), `${max} : « ${r} »`).toBe(true);
        }
      }
    }
  });

  it("un titre coupé net par l'import perd son morceau de mot", () => {
    const fait =
      "Un audit IA comprend cinq dimensions : conformité au règlement, sécurité des accès, qualité des modèles et gouvernance des données de l'entreprise.";
    const titre = titreImport(fait);
    expect(titre).toMatch(/gouvernance d…$/);
    const r = extraitPropre(titre, 200);
    expect(r).not.toContain("gouvernance d…");
    expect(r).toMatch(/gouvernance…$/);
    expect(r).toMatch(/…$/);
  });

  it("ni mot de liaison ni nombre laissé en suspens", () => {
    const r = extraitPropre(
      "La mise en place dure en moyenne trois mois et mobilise une équipe de 4 personnes dans chaque service concerné.",
      62,
    );
    expect(r).toMatch(/…$/);
    expect(r).not.toMatch(/\s(?:de|et|une|4)…$/);
  });
});

describe("titreCourt et descriptionCourte", () => {
  it("titre : 60 caractères au plus, mot entier, sans point final", () => {
    for (const fait of [AI_ACT, PARIS]) {
      for (const source of [titreImport(fait), titreImport(fait).slice(0, 70), fait]) {
        const t = titreCourt(source);
        expect(t.length, t).toBeLessThanOrEqual(60);
        expect(finitSurUnMotEntier(t, fait), t).toBe(true);
      }
    }
    expect(titreCourt("Part des entreprises qui utilisent l’IA")).toBe(
      "Part des entreprises qui utilisent l’IA",
    );
    expect(titreCourt("Le taux d'adoption atteint 47 %.")).toBe("Le taux d'adoption atteint 47 %");
  });

  it("titre : le suffixe de marque déjà présent reste entier", () => {
    const t = titreCourt(
      "Base de connaissances sur l'intelligence artificielle pour les dirigeants · Axion-IA.com",
    );
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t).toMatch(/ · Axion-IA\.com$/);
    expect(titreCourt("Guide de l'audit · Axion-IA.com")).toBe("Guide de l'audit · Axion-IA.com");
  });

  it("description : 155 caractères au plus, phrase ou mot entier", () => {
    for (const fait of [AI_ACT, PARIS]) {
      const d = descriptionCourte(extraitImport(fait));
      expect(d.length).toBeLessThanOrEqual(155);
      expect(d.length).toBeGreaterThan(50);
      expect(finitSurUnMotEntier(d, fait), d).toBe(true);
    }
    expect(descriptionCourte(extraitImport(PARIS))).toBe(
      "Paris intra-muros compte environ 2,1 millions d'habitants (INSEE 2021).",
    );
    expect(descriptionCourte("Le coaching Axion-IA aide les dirigeants.")).toBe(
      "Le coaching Axion-IA.com aide les dirigeants.",
    );
  });
});

describe("titreDeFiche", () => {
  it("fait d'une phrase : la phrase entière, sans « … »", () => {
    const fait = "Le taux d'adoption des outils atteint 47 % dans les entreprises de services.";
    expect(titreDeFiche(titreImport(fait), fait)).toBe(fait.slice(0, -1));
  });
  it("plusieurs phrases : la première, entière", () => {
    expect(titreDeFiche(titreImport(PARIS), PARIS)).toBe(
      "Paris intra-muros compte environ 2,1 millions d'habitants (INSEE 2021)",
    );
  });
  it("fait d'une seule longue phrase : toujours entier, sans « … »", () => {
    const fait =
      "Selon McKinsey Global Institute (2023), l'adoption de l'IA générative pourrait ajouter 2 600 à 4 400 milliards USD par an à l'économie mondiale, avec des gains de productivité de 40 % dans certains processus administratifs.";
    expect(titreDeFiche(titreImport(fait), fait)).toBe(fait.slice(0, -1));
  });
  it("première phrase trop longue, corps riche ou titre écrit à la main : titre enregistré, mot entier", () => {
    const long = titreDeFiche(titreImport(AI_ACT), AI_ACT);
    expect(long).toMatch(/…$/);
    expect(long).not.toContain("prat…");
    expect(titreDeFiche("Part des entreprises qui utilisent l’IA", null)).toBe(
      "Part des entreprises qui utilisent l’IA",
    );
    expect(titreDeFiche("Un titre écrit à la main", PARIS)).toBe("Un titre écrit à la main");
  });
});

describe("source et chiffre", () => {
  it("domaineSource : nom d'hôte sans www, null si l'adresse n'en est pas une", () => {
    expect(domaineSource("https://www.insee.fr/fr/statistiques/2011101?geo=COM-75056")).toBe(
      "insee.fr",
    );
    expect(domaineSource("https://eur-lex.europa.eu/eli/reg/2026/1744/oj")).toBe(
      "eur-lex.europa.eu",
    );
    for (const u of ["", null, undefined, "insee.fr", "/fr/audit", "mailto:a@b.fr", "https://x"]) {
      expect(domaineSource(u)).toBeNull();
    }
  });

  it("nomCourtSource : l'organisme avant le tiret, sinon le libellé à un mot entier", () => {
    expect(nomCourtSource("INSEE — Recensement 2021")).toBe("INSEE");
    expect(
      nomCourtSource(
        "EUR-Lex — Règlement (UE) 2024/1689, modifié par le règlement (UE) 2026/1744 (omnibus IA)",
      ),
    ).toBe("EUR-Lex");
    expect(nomCourtSource("Insee Première")).toBe("Insee Première");
    const long = nomCourtSource(
      "Rapport annuel sur la transformation des entreprises françaises par les outils numériques",
    );
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long).toMatch(/…$/);
  });

  it("pourcentageDuChiffre : la valeur réelle, de 0 à 100 seulement", () => {
    expect(pourcentageDuChiffre("18 %")).toBe(18);
    expect(pourcentageDuChiffre("2,5 %")).toBe(2.5);
    expect(pourcentageDuChiffre("100 %")).toBe(100);
    for (const v of ["250 %", "×4", "12 heures", "2,5 milliards d'euros", "8 ‰"]) {
      expect(pourcentageDuChiffre(v)).toBeNull();
    }
  });

  it("phrasePorteuse : la phrase qui porte le chiffre", () => {
    expect(phrasePorteuse(PARIS, "18 %")).toMatch(/^L'aire urbaine/);
    expect(phrasePorteuse(PARIS, "×4")).toMatch(/^Paris intra-muros/);
  });

  it("extraitRepeteTitre : vrai quand le titre est le début de l'extrait", () => {
    expect(extraitRepeteTitre(titreImport(PARIS), extraitImport(PARIS))).toBe(true);
    expect(extraitRepeteTitre("Fiche numéro 3", "Un résumé.")).toBe(false);
    expect(extraitRepeteTitre("Fiche numéro 3", null)).toBe(false);
  });
});

describe("texteAffichable", () => {
  it("« Axion-IA » seul devient « Axion-IA.com »", () => {
    expect(texteAffichable("Le coaching Axion-IA est individuel.")).toBe(
      "Le coaching Axion-IA.com est individuel.",
    );
    expect(texteAffichable("Avec Axion-IA, puis Axion-IA.")).toBe(
      "Avec Axion-IA.com, puis Axion-IA.com.",
    );
    expect(texteAffichable("Axion-IA — Méthodologie 2026")).toBe(
      "Axion-IA.com — Méthodologie 2026",
    );
  });
  it("ne touche ni « Axion-IA.com », ni une adresse, ni la raison sociale", () => {
    for (const t of [
      "Axion-IA.com forme vos équipes.",
      "Voir https://axion-ia.com/audit et https://exemple.fr/Axion-IA/page",
      "contact@Axion-IA.fr",
      "AXION IA SAS",
    ]) {
      expect(texteAffichable(t)).toBe(t);
    }
  });
  it("htmlAffichable : le texte change, pas les balises ni les attributs", () => {
    expect(
      htmlAffichable(
        '<p>Source : <a href="https://exemple.fr/Axion-IA" title="Axion-IA">Axion-IA</a> et Axion-IA.com</p>',
      ),
    ).toBe(
      '<p>Source : <a href="https://exemple.fr/Axion-IA" title="Axion-IA">Axion-IA.com</a> et Axion-IA.com</p>',
    );
  });
});
