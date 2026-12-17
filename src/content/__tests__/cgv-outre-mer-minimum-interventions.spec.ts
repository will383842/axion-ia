/**
 * Article 47.5 : hors France métropolitaine, 1 690 € HT par intervention et MINIMUM de 7
 * interventions par déplacement (décision du dirigeant du 17/12/2026). Chiffres lus depuis
 * `pricing.ts`, jamais écrits en dur dans le texte ; rien sur une page publique.
 */
import { describe, it, expect } from "vitest";
import { getLegal } from "@/content/legal";
import {
  MINIMUM_INTERVENTIONS_OUTRE_MER,
  PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT,
} from "@/content/pricing";

const art47 = () =>
  getLegal("conditions-generales").fr.sections.find((s) => /^Article 47\. /.test(s.title))?.body ??
  "";
const art475 = () => /47\.5 [\s\S]*?\n47\.6 /.exec(art47())?.[0] ?? "";

describe("CGV 47.5 : minimum d'interventions hors France métropolitaine", () => {
  it("les constantes valent 1 690 € HT et 7 interventions", () => {
    expect(PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT).toBe(1690);
    expect(MINIMUM_INTERVENTIONS_OUTRE_MER).toBe(7);
  });

  it("pose le prix par intervention et le minimum de 7 par déplacement", () => {
    const t = art475();
    expect(t).toContain("Chaque intervention est facturée 1 690 euros HT, déplacement compris");
    expect(t).toContain(
      "une prestation réalisée entièrement à distance n'est pas une intervention",
    );
    expect(t).toContain("l'acompte n'est pas acquis à Axion-IA");
    expect(t).toContain("à partir d'un minimum de 7 interventions par déplacement");
  });

  it("permet la répartition libre entre entreprises, jours et prestations", () => {
    const t = art475();
    expect(t).toMatch(/réparties librement entre plusieurs entreprises, entre plusieurs jours/);
    expect(t).toMatch(/Journée IA, audit, formation ou coaching/);
  });

  it("le minimum n'engage pas le client pour les interventions des autres et renvoie à 46.2 / 46.4", () => {
    const t = art475();
    expect(t).toMatch(/non un engagement du Client pour les interventions des autres/);
    expect(t).toContain("article 46.4");
    expect(t).toContain("article 46.2");
  });

  it("périmètre : outre-mer seulement (pas l'étranger), 46.4 et 53.3 écartés, part du tiers réservée", () => {
    const t = art475();
    expect(t).toContain("En outre-mer (départements et régions d'outre-mer");
    expect(t).toContain("n'effectue un déplacement en outre-mer qu'à partir");
    expect(t).not.toMatch(/déplacement hors de France métropolitaine/);
    expect(t).toContain(
      "Hors de France et hors outre-mer, ni ce minimum ni ce prix par intervention",
    );
    expect(t).not.toContain("(dernier alinéa)");
    expect(t).toContain(
      "l'indemnité de l'article 53.3 (sous réserve de l'article 47.5) et la réparation du préjudice de l'article 46.4 ne sont pas dues",
    );
    expect(t).toContain(
      "réglées par un tiers pour son compte sont remboursées à ce tiers et exclues du bon d'achat",
    );
  });

  it("acompte : par dérogation à 6.5, 46.2, 49.5 et 50.6 ; exception ajoutée à 6.5 ; acompte prévu au devis", () => {
    const t = art475();
    expect(t).toContain(
      "par dérogation aux articles 6.5, 46.2, 47.6, 49.5 et 50.6, l'acompte n'est pas acquis",
    );
    expect(t).not.toContain("(articles 6.5 et 47.6)");
    expect(t).toContain("dont l'acompte, s'il est prévu au devis, est reçu");
    const g = getLegal("conditions-generales").fr.sections;
    const a6 = g.find((s) => /^TITRE II.*Article 6\. /.test(s.title))?.body ?? "";
    expect(a6).toContain(
      "d'une sortie avant la confirmation du minimum d'interventions de l'article 47.5",
    );
  });

  it("7.3 renvoie à 47.5 sans déborder sur les autres prestations ; dates nouvelles prévisionnelles ; renvois 46.1, 48, 49, 50", () => {
    const g = getLegal("conditions-generales").fr.sections;
    const a7 = g.find((s) => /Article 7\. /.test(s.title))?.body ?? "";
    expect(a7).toContain("toute intervention au sens de l'article 47.5");
    expect(a7).not.toContain("hors de France métropolitaine");
    expect(art475()).toContain(
      "comme chaque nouvelle date proposée en cas de report ci-dessous, est prévisionnelle",
    );
    for (const n of ["46", "48", "49", "50"]) {
      const b = g.find((s) => new RegExp("Article " + n + "\\. ").test(s.title))?.body ?? "";
      expect(b, "article " + n).toContain("l'article 47.5");
    }
  });

  it("définition de l'intervention, annulation après confirmation et convention de formation", () => {
    const t = art475();
    expect(t).toContain("pour l'une des prestations des articles 47 à 50");
    expect(t).not.toContain("quelle que soit la prestation");
    expect(t).toContain("article 46.2 (Journée IA et audit), 49.5 (formation) ou 50.6 (coaching)");
    expect(t).toContain(
      "la convention de formation mentionne cette date prévisionnelle et le minimum",
    );
    expect(t).not.toContain("compte, sont remboursées");
  });

  it("garde la règle de la métropole (1 490) et ne la remplace pas", () => {
    expect(art475()).toContain("1 490 euros HT lorsque la journée a lieu en France métropolitaine");
  });

  it("le minimum n'apparaît pas dans les autres articles 47 (une seule source : 47.5)", () => {
    const hors = art47().replace(art475(), "");
    expect(hors).not.toMatch(/minimum de 7 interventions/);
  });
});
