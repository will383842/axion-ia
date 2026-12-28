/**
 * Recette visuelle 2027 : les textes d'aide des formulaires, le lien d'évitement et les repères de
 * candidature restent lisibles et accessibles au téléphone.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string) => readFileSync(chemin, "utf8");

describe("textes à 16 px", () => {
  it("le lien d'évitement est à 16 px", () => {
    expect(lire("src/components/a11y/SkipToContent.tsx")).toContain("text-[16px]");
  });

  it.each(["unified-tel-hint", "unified-siret-aide", "unified-pieces-hint"])(
    "le texte d'aide %s du formulaire de contact est à 16 px",
    (id) => {
      const balise = lire("src/components/forms/UnifiedContactForm.tsx").match(
        new RegExp(`<p id="${id}" className="([^"]*)"`),
      );
      expect(balise?.[1]).toContain("text-[16px]");
    },
  );
});

describe("repères de candidature", () => {
  it("passent à la ligne, sans zone défilante inaccessible au clavier", () => {
    const css = lire("public/refonte/pages/candidature-formulaire.css");
    const regle = css.match(/\.p27 \.cfo-reperes \{([^}]*)\}/)?.[1] ?? "";
    expect(regle).toContain("flex-wrap: wrap");
    expect(regle).not.toContain("overflow");
  });
});

describe("petits défauts des formulaires", () => {
  it("tous les messages d'erreur du formulaire de contact sont à 16 px", () => {
    const classes = [
      ...lire("src/components/forms/UnifiedContactForm.tsx").matchAll(
        /role="alert" className="(text-(?:error|accent-red)[^"]*)"/g,
      ),
    ].map((m) => m[1]);
    expect(classes.length).toBeGreaterThanOrEqual(10);
    for (const c of classes) expect(c).toContain("text-[16px]");
  });

  it.each([
    ["candidature-spontanee", "csp"],
    ["apporteur-dossier", "ado"],
  ])("repères de %s : deux colonnes au téléphone", (feuille, portee) => {
    const css = lire(`public/refonte/pages/${feuille}.css`);
    expect(css).toMatch(
      new RegExp(
        `@media \\(max-width: 599px\\) \\{\\s*\\.p27 \\.${portee} \\.cfo-reperes \\{\\s*display: grid;\\s*grid-template-columns: repeat\\(2,`,
      ),
    );
  });
});
