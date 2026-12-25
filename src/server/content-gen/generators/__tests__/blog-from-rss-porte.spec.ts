import { describe, expect, it } from "vitest";
import { META_LENGTH } from "../../shared/meta-length";
import { controlerHabillage } from "../../porte-qualite/criteres/habillage";
import { evaluerB11c } from "../../porte-qualite/criteres/structure";
import { contenuDepuisSortie } from "../../porte-qualite/observation";
import { REGLAGES_PAR_DEFAUT } from "../../porte-qualite/reglages";
import { mots } from "../../porte-qualite/__tests__/fixtures";
import {
  CONSIGNE_APPORTS_ACTUALITE,
  bilanApports,
  garantirReponseSousH1,
  normaliserMetaTitreActualite,
  retirerMarkdownTitre,
  retirerResidusMarkdownCorps,
} from "../blog-from-rss-porte";

const { min: MIN, max: MAX } = META_LENGTH.metaTitle;
const H1 = "Ce que change la règle européenne pour les PME"; // 46 car.

describe("retirerMarkdownTitre", () => {
  it("retire gras, italique, code, dièses, liens et la marque finale", () => {
    expect(retirerMarkdownTitre("**Titre** gras")).toBe("Titre gras");
    expect(retirerMarkdownTitre("__Titre__ gras")).toBe("Titre gras");
    expect(retirerMarkdownTitre("*Titre* `code`")).toBe("Titre code");
    expect(retirerMarkdownTitre("## Titre")).toBe("Titre");
    expect(retirerMarkdownTitre("Voir [le guide](https://x.fr/a)  ici")).toBe("Voir le guide ici");
    expect(retirerMarkdownTitre("Titre | Axion-IA")).toBe("Titre");
    expect(retirerMarkdownTitre("Titre – Axion-IA.com")).toBe("Titre");
  });
});

describe("normaliserMetaTitreActualite : jamais coupé", () => {
  const BON = "Ce que change la règle européenne pour PME"; // 42 car.
  it("un metaTitle sans défaut est rendu tel quel, Markdown retiré", () => {
    expect(BON.length).toBeGreaterThanOrEqual(MIN);
    expect(BON.length).toBeLessThanOrEqual(MAX);
    expect(normaliserMetaTitreActualite(`**${BON}**`, H1)).toEqual({ metaTitle: BON, defauts: [] });
  });

  it("53 caractères : null et un défaut, sans coupe", () => {
    const brut53 = "Ce que change la règle européenne pour les PME demain";
    expect(brut53).toHaveLength(53);
    const r = normaliserMetaTitreActualite(brut53, "x");
    expect(r.metaTitle).toBeNull();
    expect(r.defauts).toContain("longueur");
  });

  it("trop court : retombe sur le H1 s'il est une unité entière", () => {
    const r = normaliserMetaTitreActualite("Règle européenne et PME", BON);
    expect(r).toEqual({ metaTitle: BON, defauts: [] });
  });

  it("marque finale retirée", () => {
    expect(normaliserMetaTitreActualite(`${BON} | Axion-IA`, "x").metaTitle).toBe(BON);
  });

  it("repli lui-même hors règle : null et les défauts du titre du modèle", () => {
    const r = normaliserMetaTitreActualite("**Court**", "Court aussi");
    expect(r.metaTitle).toBeNull();
    expect(r.defauts).toContain("longueur");
  });

  it("idempotent", () => {
    for (const brut of [
      `**${BON}**`,
      "Règle européenne et PME",
      `${BON} | Axion-IA`,
      "**Court**",
    ]) {
      const une = normaliserMetaTitreActualite(brut, H1);
      if (une.metaTitle !== null) {
        expect(normaliserMetaTitreActualite(une.metaTitle, H1).metaTitle).toBe(une.metaTitle);
      }
    }
  });
});

describe("retirerResidusMarkdownCorps", () => {
  it("un ** à cheval sur deux blocs n'est pas converti (jamais de HTML mal imbriqué)", () => {
    expect(retirerResidusMarkdownCorps("<p>**début</p><p>fin**</p>")).toBe(
      "<p>**début</p><p>fin**</p>",
    );
    expect(retirerResidusMarkdownCorps("<p>__début</p><p>fin__</p>")).toBe(
      "<p>__début</p><p>fin__</p>",
    );
  });
  it("gras Markdown → <strong>, hors code", () => {
    expect(retirerResidusMarkdownCorps("<p>**x** et __y__</p>")).toBe(
      "<p><strong>x</strong> et <strong>y</strong></p>",
    );
    expect(retirerResidusMarkdownCorps("<pre>**x**</pre>")).toBe("<pre>**x**</pre>");
    expect(retirerResidusMarkdownCorps("<p>a <code>**x**</code></p>")).toBe(
      "<p>a <code>**x**</code></p>",
    );
  });
  it("dièses en tête de bloc retirés", () => {
    expect(retirerResidusMarkdownCorps("<p># Titre</p>")).toBe("<p>Titre</p>");
    expect(retirerResidusMarkdownCorps("<li>### Point</li>")).toBe("<li>Point</li>");
  });
  it("ne touche pas aux attributs (liens avec __)", () => {
    const h = '<p><a href="https://x.fr/a__b__c">lien</a></p>';
    expect(retirerResidusMarkdownCorps(h)).toBe(h);
  });
  it("l'habillage de la porte ne signale plus de Markdown", () => {
    const html = "<p>**gras** début</p><p># Titre perdu</p>";
    const contenu = (corpsHtml: string) =>
      contenuDepuisSortie("blog_from_rss", { title: H1, bodyHtml: corpsHtml }, new Date(0))!;
    expect(controlerHabillage(contenu(html)).join(" ")).toMatch(/Markdown/);
    expect(controlerHabillage(contenu(retirerResidusMarkdownCorps(html))).join(" ")).not.toMatch(
      /Markdown/,
    );
  });
});

describe("garantirReponseSousH1", () => {
  const b11c = (bodyHtml: string) =>
    evaluerB11c(
      contenuDepuisSortie("blog_from_rss", { title: H1, bodyHtml }, new Date(0))!,
      REGLAGES_PAR_DEFAUT,
    );

  it("accroche de 2 mots : la réponse est insérée en tête et B11c passe", () => {
    const corps = `<p>En bref</p><h2>Un</h2><p>${mots(60)}</p>`;
    expect(b11c(corps).statut).toBe("echec");
    const r = garantirReponseSousH1(corps, mots(45));
    expect(r.startsWith("<p>")).toBe(true);
    expect(b11c(r).statut).toBe("ok");
  });

  it("corps déjà conforme : inchangé", () => {
    const corps = `<p>${mots(30)}</p><h2>Un</h2><p>${mots(60)}</p>`;
    expect(b11c(corps).statut).toBe("ok");
    expect(garantirReponseSousH1(corps, mots(45))).toBe(corps);
  });

  it("corps qui commence par une liste ou un titre : réponse insérée", () => {
    const r = garantirReponseSousH1(`<ul><li>a</li></ul><h2>Un</h2>`, mots(45));
    expect(b11c(r).statut).toBe("ok");
    expect(b11c(garantirReponseSousH1(`<h2>Un</h2><p>${mots(30)}</p>`, mots(45))).statut).toBe(
      "ok",
    );
  });

  it("réponse de moins de 20 mots : HTML inchangé", () => {
    const corps = `<p>En bref</p><h2>Un</h2>`;
    expect(garantirReponseSousH1(corps, mots(10))).toBe(corps);
    expect(garantirReponseSousH1(corps, "")).toBe(corps);
  });

  it("réponse nettoyée du Markdown et échappée", () => {
    const r = garantirReponseSousH1(
      "<p>En bref</p>",
      `**Gras** <script>alert(1)</script> & ${mots(30)}`,
    );
    expect(r).not.toContain("<script>");
    expect(r).not.toContain("**");
    expect(r).toContain("&amp;");
  });
});

describe("bilanApports", () => {
  const A = "<p>Exemple type : une PME de 30 salariés gagne 6 heures par semaine.</p>";
  const C = `<p>${mots(22)} Le code du travail impose à l'employeur de consulter le CSE avant tout nouvel outil.</p>`;
  it("A seul : non conforme", () => {
    const b = bilanApports(A);
    expect(b.types).toEqual(["A"]);
    expect(b.conforme).toBe(false);
  });
  it("A + C : conforme", () => {
    const b = bilanApports(A + C);
    expect(b.types).toEqual(["A", "C"]);
    expect(b.conforme).toBe(true);
  });
  it("B sans lien externe : non conforme", () => {
    expect(
      bilanApports("<p>Selon l'étude, 42 % des PME en 2025 utilisent l'IA.</p>").conforme,
    ).toBe(false);
  });
  it("la consigne cite les expressions que la porte reconnaît", () => {
    for (const e of ["Exemple type", "AI Act", "droit du travail", "CSE", "code du travail"]) {
      expect(CONSIGNE_APPORTS_ACTUALITE).toContain(e);
    }
  });
});
