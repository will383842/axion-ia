/**
 * Article 47.5 : hors France métropolitaine, 1 690 € HT par intervention et MINIMUM de 7
 * interventions par déplacement (décision du dirigeant du 17/12/2026). Chiffres lus depuis
 * `pricing.ts`, jamais écrits en dur dans le texte ; rien sur une page publique.
 */
import { describe, it, expect } from "vitest";
import { getLegal } from "@/content/legal";
import {
  MINIMUM_INTERVENTIONS_HORS_METROPOLE,
  PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT,
} from "@/content/pricing";

const art47 = () =>
  getLegal("conditions-generales").fr.sections.find((s) => /^Article 47\. /.test(s.title))?.body ??
  "";
const art475 = () => /47\.5 [\s\S]*?\n47\.6 /.exec(art47())?.[0] ?? "";

describe("CGV 47.5 : minimum d'interventions hors France métropolitaine", () => {
  it("les constantes valent 1 690 € HT et 7 interventions", () => {
    expect(PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT).toBe(1690);
    expect(MINIMUM_INTERVENTIONS_HORS_METROPOLE).toBe(7);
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

  it("garde la règle de la métropole (1 490) et ne la remplace pas", () => {
    expect(art475()).toContain("1 490 euros HT lorsque la journée a lieu en France métropolitaine");
  });

  it("le minimum n'apparaît pas dans les autres articles 47 (une seule source : 47.5)", () => {
    const hors = art47().replace(art475(), "");
    expect(hors).not.toMatch(/minimum de 7 interventions/);
  });
});
