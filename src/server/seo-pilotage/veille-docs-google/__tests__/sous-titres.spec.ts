import { describe, expect, it } from "vitest";
import { lireEntreesDocs, tablesTouchees } from "../index";

const PAGE = `<article>
<h2>December 8, 2026</h2>
<h3>Invented entry title</h3>
<p>${"filler ".repeat(100)}</p>
<p>This changes the sitemap limits.</p>
<h2>December 1, 2026</h2>
<p>Nothing relevant.</p>
</article>
<footer><a href="/sitemap">Sitemap</a></footer>`;

describe("G2-2 entrées avec sous-titres et texte long", () => {
  it("le texte d'une date couvre ses sous-titres, au-delà de 400 caractères", () => {
    const [a, b] = lireEntreesDocs(PAGE)!;
    expect(tablesTouchees(a!)).toEqual(["plafonds-plans"]);
    // Le pied de page n'appartient pas à la dernière entrée.
    expect(tablesTouchees(b!)).toEqual([]);
  });
});
