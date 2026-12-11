import { describe, expect, it } from "vitest";
import { compterMotsParOrigine } from "../texte-propre";

describe("compterMotsParOrigine", () => {
  it("compte les mots de la personne contre les autres : 3 / 1 / 0,75", () => {
    const r = compterMotsParOrigine('<main><p data-origine="personne">a b c</p><p>d</p></main>');
    expect(r).toEqual({ personne: 3, commun: 1, part: 0.75 });
  });

  it("un alt compte en commun", () => {
    const r = compterMotsParOrigine(
      '<main><p data-origine="personne">a b</p><img alt="x y z" src="/i.png"></main>',
    );
    expect(r.personne).toBe(2);
    expect(r.commun).toBe(3);
  });

  it("un élément imbriqué dans data-origine=personne compte en personne", () => {
    const r = compterMotsParOrigine(
      '<main><div data-origine="personne"><p>un <strong>deux</strong> trois</p></div></main>',
    );
    expect(r).toEqual({ personne: 3, commun: 0, part: 1 });
  });

  it("ne lit que <main>", () => {
    const r = compterMotsParOrigine(
      "<header>un deux trois</header><main><p>a</p></main><footer>x y</footer>",
    );
    expect(r.commun).toBe(1);
  });

  it("page sans <main> : zéro", () => {
    expect(compterMotsParOrigine("<p>a b</p>")).toEqual({ personne: 0, commun: 0, part: 0 });
  });
});
