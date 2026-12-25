// @vitest-environment node
/**
 * Relecture 449 : un chiffre sans source précise et vérifiable (éditeur, titre, année, page qui le
 * porte) ne revient pas dans ces fiches. L'idée reste, sans le chiffre.
 */
import { describe, expect, it } from "vitest";
import { KB_AUDITS } from "./audits";
import { KB_IMPLEMENTATIONS } from "./implementations";
import { KB_INTERVENTIONS_FORMATIONS } from "./interventions-formations";
import { KB_SITES_WEB_AUGMENTES } from "./sites-web-augmentes";
import { KB_VILLES_ALL } from "./villes-facts";
import { contientUnChiffre } from "./kb-verifiabilite";

const TOUS = [
  ...KB_AUDITS,
  ...KB_IMPLEMENTATIONS,
  ...KB_INTERVENTIONS_FORMATIONS,
  ...KB_SITES_WEB_AUGMENTES,
  ...KB_VILLES_ALL,
];

const SANS_CHIFFRE = [
  "audit-050",
  "impl-009",
  "web-035",
  "web-048",
  "ville-018",
  "ville-020",
  "ville-029",
  "ville-036",
  "roi-ia-009",
  "roi-ia-018",
  "roi-ia-039",
];

describe("fiches : pas de chiffre à source vague", () => {
  it.each(SANS_CHIFFRE)("%s", (id) => {
    const fait = TOUS.find((f) => f.id === id);
    expect(fait).toBeDefined();
    // « n8n » (nom d'outil) et « position 0 » (nom d'un affichage) ne sont pas des chiffres.
    const texte = fait!.text.replace(/\bn8n\b|\bposition 0\b/g, "");
    expect(contientUnChiffre(texte)).toBe(false);
  });

  it("roi-ia-008 : ni effectif ni rapport « 2x » que la source citée ne porte pas", () => {
    expect(TOUS.find((f) => f.id === "roi-ia-008")!.text).not.toMatch(/6\s000|2x/);
  });

  it("aucune fiche ne dit « vos vraies tâches » ou « vrais cas »", () => {
    expect(TOUS.filter((f) => /vrai(e?s)? (tâches|cas|documents)/i.test(f.text))).toEqual([]);
  });
});
