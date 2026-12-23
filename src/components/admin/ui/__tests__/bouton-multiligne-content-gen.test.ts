import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("liste des jobs à 390 px", () => {
  it("le bouton de suppression utilise une classe .admin-* qui autorise le retour à la ligne", () => {
    const css = readFileSync("src/app/admin.css", "utf8");
    expect(css).toMatch(/\.admin-bouton-multiligne\s*\{[^}]*white-space:\s*normal/);
    const jsx = readFileSync(
      "src/app/[locale]/(admin)/[adminPrefix]/content-gen/jobs/_v2/JobsListV2.tsx",
      "utf8",
    );
    expect(jsx).toMatch(/admin-bouton-multiligne[^"]*"[^>]*>\s*Supprimer définitivement/);
  });
});
