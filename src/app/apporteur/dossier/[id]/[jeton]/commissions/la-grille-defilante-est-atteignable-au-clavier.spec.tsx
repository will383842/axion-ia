// D-03 (recette lot 3) : les tableaux défilants de la grille des commissions doivent être
// atteignables au clavier (axe « scrollable-region-focusable ») : zone focalisable (`tabIndex=0`),
// rôle « region » et nom (celui du titre de la grille), anneau de focus visible.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => ({
    id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    prenom: "Ana",
    restreint: false,
  })),
}));

import Page from "./page";

describe("grille de référence : zones défilantes au clavier", () => {
  it("chaque cadre overflow-x-auto est focalisable, nommé, avec un focus visible", async () => {
    const html = renderToStaticMarkup(
      await Page({
        params: Promise.resolve({
          id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
          jeton: "jeton-valide",
        }),
      }),
    );
    const cadres = html.match(/<div\b[^>]*overflow-x-auto[^>]*>/g) ?? [];
    expect(cadres.length).toBeGreaterThanOrEqual(2);
    for (const c of cadres) {
      expect(c).toContain('tabindex="0"');
      expect(c).toContain('role="region"');
      expect(c).toMatch(/aria-labelledby="grille-[^"]+"/);
      expect(c).toContain("focus-visible:outline");
    }
  });
});
