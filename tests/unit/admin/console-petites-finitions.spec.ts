import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string) => readFileSync(chemin, "utf8");

describe("petites finitions de la console", () => {
  it("l'étiquette d'une carte d'infrastructure passe à la ligne au lieu de déborder", () => {
    const regle = /\.admin-infra-card-head \{([^}]*)\}/.exec(lire("src/app/admin.css"))?.[1];
    expect(regle).toContain("flex-wrap: wrap");
  });

  it("un titre d'alerte sans espace reste dans sa carte", () => {
    const regle = /\.admin-infra-card \{([^}]*)\}/.exec(lire("src/app/admin.css"))?.[1];
    expect(regle).toContain("overflow-wrap: anywhere");
    expect(regle).toContain("min-width: 0");
  });

  it("au téléphone, la barre du haut écrit « Axion-IA.com »", () => {
    const layout = lire("src/app/[locale]/(admin)/[adminPrefix]/layout.tsx");
    expect(layout).toMatch(/>\s*Axion-IA\.com\s*</);
    expect(layout).not.toMatch(/>\s*Axion-IA\s*</);
  });

  it("les routes CV et photo d'une candidature répondent en clair si le fichier manque", () => {
    for (const piece of ["cv", "photo"]) {
      const route = lire(
        `src/app/[locale]/(admin)/[adminPrefix]/contacts/candidatures/[id]/${piece}/route.ts`,
      );
      expect(route).toContain("return refusFichierAbsent(await stockageInaccessible());");
    }
  });
});
