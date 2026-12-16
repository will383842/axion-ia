import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * À 390 px, le bouton « Supprimer définitivement N jobs… » (un <details>) était plus large que
 * l'écran et décalait toute la page de 6 px. Il doit pouvoir se réduire et revenir à la ligne.
 */
describe("liste des générations — en-tête à 390 px", () => {
  const tsx = readFileSync(
    join(
      process.cwd(),
      "src/app/[locale]/(admin)/[adminPrefix]/content-gen/jobs/_v2/JobsListV2.tsx",
    ),
    "utf8",
  );
  it("le <details> et son résumé sont bornés à la largeur disponible", () => {
    expect(tsx).toMatch(/<details className="max-w-full min-w-0">/);
    expect(tsx).toMatch(/admin-button-ghost admin-button-ghost-danger cursor-pointer/);
    const css = readFileSync(join(process.cwd(), "src/app/admin.css"), "utf8");
    expect(css).toMatch(/\.admin-button-ghost-danger\s*\{[^}]*white-space:\s*normal/);
  });
});
