// Échelle typographique de la page fondateur (décision de Will, 08/12/2026) : mêmes jetons que la
// page Rejoindre (echelle.ts), posés sur le conteneur de la page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JETONS_TYPO } from "@/components/recrutement/rejoindre/echelle";

describe("échelle typographique de la page fondateur", () => {
  it("le conteneur pose les jetons et l'interligne 1.6", () => {
    const page = readFileSync(join(__dirname, "..", "PageFondateur.tsx"), "utf8");
    expect(page).toContain("STYLE_TYPO");
    expect(page).toContain("leading-[1.6]");
    expect(JETONS_TYPO["--fs-body"]).toBe("clamp(1.125rem,1.05rem + 0.3vw,1.25rem)");
    expect(JETONS_TYPO["--fs-h1"]).toBe("clamp(2.25rem, 1rem + 5vw, 5rem)");
    expect(JETONS_TYPO["--fs-h2"]).toBe("clamp(1.85rem, 1rem + 3vw, 3.5rem)");
  });
  it("le titre SEO ancre la personne, pas la marque", async () => {
    const { FONDATEUR_V8 } = await import("@/content/equipe/fondateur-v8");
    expect(FONDATEUR_V8.titreSeo.startsWith("Williams Jullin")).toBe(true);
  });
});
