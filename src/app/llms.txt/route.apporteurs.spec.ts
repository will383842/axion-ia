/**
 * llms.txt — ligne « Rejoindre l'équipe Axion-IA.com » (SEO/GEO, lot 1 visibilité).
 * Le canal d'ingestion des IA parle des apporteurs SANS aucun montant de commission (R7), avec
 * le même bloc « En bref » que llms-full.txt, en une ligne de la section « Optional ».
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));

import { GET } from "./route";
import { EN_BREF_APPORTEURS } from "@/content/recrutement/en-bref-apporteurs";

const CORPS = await (await GET()).text();
// Audit M-LLMS (G2-6) : la ligne des apporteurs est rangée en « Optional », une seule ligne.
const OPTIONAL = CORPS.split("\n## Optional")[1] ?? "";
const SECTION = OPTIONAL.split("\n").find((l) => l.includes("/fr/devenir-commercial-ia")) ?? "";

describe("llms.txt — apporteurs d'affaires", () => {
  it("a sa ligne, avec le bloc En bref et le lien du hub", () => {
    expect(SECTION.length).toBeGreaterThan(300);
    expect(SECTION).toContain(EN_BREF_APPORTEURS);
    expect(SECTION.startsWith("- [Rejoindre l'équipe Axion-IA.com](")).toBe(true);
    expect(SECTION).toContain("](https://axion-ia.com/fr/devenir-commercial-ia): ");
  });

  it("est rangée sous « Optional », pas avant (le recrutement ne parle pas aux décideurs)", () => {
    expect(CORPS.split("\n## Optional")[0]).not.toContain("devenir-commercial-ia");
    expect(CORPS).not.toContain("## Rejoindre l'équipe Axion-IA.com");
  });

  it("n'affiche aucun montant dans la section (règle R7)", () => {
    expect(SECTION).not.toMatch(/\d[\d\s  ]*\s?(€|euros?)/i);
  });

  it("ne dit ni apporteur ni indépendant (collaboratrice ou collaborateur)", () => {
    expect(SECTION).not.toMatch(/apporteu|ind[ée]pendan/i);
  });

  it("n'emploie pas le vocabulaire interdit", () => {
    const texte = SECTION.replace(/https?:\/\/\S+/g, "");
    expect(texte).not.toMatch(
      /recrut|candidature|qualiopi|freelance|grenoble|salari[ée]s? d'Axion/i,
    );
  });
});
