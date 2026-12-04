/**
 * llms.txt — section « Réseau d'apporteurs d'affaires indépendants » (SEO/GEO, lot 1 visibilité).
 * Le canal d'ingestion des IA parle des apporteurs SANS aucun montant de commission (R7), avec
 * le même bloc « En bref » que llms-full.txt. Dans llms.txt, une ligne en « Optional » (audit
 * M-LLMS G2-6 : le recrutement ne passe pas avant le contenu utile) ; le détail est dans llms-full.txt.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));

import { GET } from "./route";
import { GET as GET_FULL } from "../llms-full.txt/route";
import { EN_BREF_APPORTEURS } from "@/content/recrutement/en-bref-apporteurs";

const CORPS = await (await GET()).text();
const OPTIONAL = CORPS.split("\n## Optional")[1] ?? "";
const FULL = await (await GET_FULL()).text();
const SECTION =
  FULL.split("## Réseau d'apporteurs d'affaires indépendants")[1]?.split("\n## ")[0] ?? "";

describe("llms.txt — apporteurs d'affaires", () => {
  it("llms-full.txt garde sa section, avec le bloc En bref et les liens du hub et du dossier", () => {
    expect(SECTION.length).toBeGreaterThan(300);
    expect(SECTION).toContain(EN_BREF_APPORTEURS);
    expect(SECTION).toContain("https://axion-ia.com/fr/devenir-commercial-ia");
    expect(SECTION).toContain("https://axion-ia.com/fr/devenir-commercial-ia/candidature");
  });

  it("llms.txt : une seule ligne, rangée sous « Optional »", () => {
    expect(OPTIONAL).toContain("(https://axion-ia.com/fr/devenir-commercial-ia): ");
    expect(OPTIONAL).toContain(EN_BREF_APPORTEURS);
    expect(CORPS).not.toContain("## Réseau d'apporteurs d'affaires indépendants");
  });

  it("n'affiche aucun montant dans la section (règle R7)", () => {
    expect(SECTION).not.toMatch(/\d[\d\s  ]*\s?(€|euros?)/i);
  });

  it("n'emploie pas le vocabulaire interdit", () => {
    const texte = (
      OPTIONAL.split("\n").find((l) => l.includes("devenir-commercial-ia")) ?? ""
    ).replace(/https?:\/\/\S+/g, "");
    expect(texte.length).toBeGreaterThan(100);
    expect(texte).not.toMatch(
      /recrut|candidature|qualiopi|freelance|grenoble|salari[ée]s? d'Axion/i,
    );
  });
});
