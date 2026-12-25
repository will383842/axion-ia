import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { mentionTva, regimeTvaDepuisConfig } from "../tva";

// Les pages et les PDF qui affichent la mention de TVA lisent le régime par le verrou, comme les devis et factures.

describe("verrou du régime de TVA lu depuis la configuration", () => {
  it("une exonération ou une franchise saisie en configuration donne le régime assujetti et aucune mention", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(regimeTvaDepuisConfig("exoneration_261")).toBe("assujetti");
    expect(regimeTvaDepuisConfig("franchise_293b")).toBe("assujetti");
    expect(mentionTva(regimeTvaDepuisConfig("exoneration_261"))).toBeNull();
  });
  it("valeur inconnue ou absente : régime par défaut", () => {
    expect(regimeTvaDepuisConfig(undefined)).toBe("assujetti");
    expect(regimeTvaDepuisConfig("n'importe quoi")).toBe("assujetti");
  });
});

describe("pages et PDF qui portent la mention de TVA", () => {
  const racine = join(__dirname, "../../../../..");
  it.each([
    "src/app/[locale]/formations/[slug]/page.tsx",
    "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/sessions/[id]/page.tsx",
    "src/server/qualiopi/documents/organisme.ts",
  ])("%s passe par regimeTvaDepuisConfig", (chemin) => {
    const src = readFileSync(join(racine, chemin), "utf8");
    expect(src).toMatch(/mentionTva\(\s*regimeTvaDepuisConfig\(/);
    expect(src).not.toMatch(/isRegimeTva\(/);
  });
});
