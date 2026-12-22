import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LIGNE_INFO_AXION,
  LIGNE_INFO_AXION_AMORCE,
  LIGNE_INFO_AXION_LIEN,
  SLOGAN_AXION,
} from "../slogan";

describe("slogan unique d'Axion-IA.com", () => {
  it("fige le slogan mot pour mot", () => {
    expect(SLOGAN_AXION).toBe(
      "Des résultats dans vos comptes, pas des promesses d’IA. Nous transformons votre entreprise. L’IA est le moyen.",
    );
  });

  it("fige la ligne d'information mot pour mot", () => {
    expect(LIGNE_INFO_AXION).toBe("Partout en France, dans vos locaux : toutes nos régions");
    expect(`${LIGNE_INFO_AXION_AMORCE}${LIGNE_INFO_AXION_LIEN}`).toBe(LIGNE_INFO_AXION);
  });

  it("le lien du pied de page porte le même libellé que la ligne d'information", () => {
    const registre = readFileSync(
      join(process.cwd(), "src/components/nav/v2027/nav-registre.ts"),
      "utf8",
    );
    expect(registre).toContain("fr: LIGNE_INFO_AXION_LIEN,");
    expect(LIGNE_INFO_AXION_LIEN).toBe("toutes nos régions");
  });

  it("le fichier source reste du texte seul, sans dépendance", () => {
    const source = readFileSync(join(process.cwd(), "src/lib/marque/slogan.ts"), "utf8");
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toMatch(/require\(/);
  });

  it("le pied de page et la charte reprennent la source, pas une copie de l'ancienne phrase", () => {
    const pied = readFileSync(
      join(process.cwd(), "src/components/nav/v2027/FooterV2027.tsx"),
      "utf8",
    );
    expect(pied).toContain("SLOGAN_AXION");
    expect(pied).not.toContain("prépare, vous validez");
    const charte = readFileSync(join(process.cwd(), "docs/charte/CHARTE-AXION-IA-COM.md"), "utf8");
    expect(charte).toContain(SLOGAN_AXION);
    expect(charte).toContain(LIGNE_INFO_AXION);
  });
});
