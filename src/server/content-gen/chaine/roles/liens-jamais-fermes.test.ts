import { describe, expect, it } from "vitest";
import { hrefsDe } from "./commun";

const duree = (texte: string): number => {
  const debut = performance.now();
  hrefsDe(texte);
  return performance.now() - debut;
};

describe("hrefsDe : durée bornée sur les balises <a jamais fermées (AUD-A1c)", () => {
  it.each([
    ["jamais fermées", "<a ".repeat(5000)],
    ["avec un seul « > » à la fin", "<a ".repeat(5000) + ">"],
    ["avec un href sans guillemets qui court jusqu'au bout", "<a/x=".repeat(5000)],
    ["avec un guillemet ouvert", '<a x="'.repeat(5000)],
  ])("lit 5 000 balises %s en moins de 200 ms", (_cas, texte) => {
    expect(duree(texte)).toBeLessThan(200);
  });

  it("reste fermé : la balise illisible et le lien sont toujours signalés", () => {
    const liens = hrefsDe("<a ".repeat(3) + "href=https://evil.example/");
    expect(liens).toContain("https://evil.example/");
    expect(liens.filter((l) => l === "#balise-illisible")).toHaveLength(3);
  });
});

describe("hrefsDe : mêmes résultats sur les entrées normales", () => {
  it.each<[string, string, string[]]>([
    ["un lien simple", '<p><a href="/fr/contact">Contact</a></p>', ["/fr/contact"]],
    [
      "plusieurs liens, doublons gardés",
      '<a href="/a">1</a> et <a href="/b">2</a> puis <a href="/a">3</a>',
      ["/a", "/b", "/a"],
    ],
    [
      "les attributs dans un autre ordre",
      '<a class="c" target="_blank" href="/a" rel="noopener">x</a>',
      ["/a"],
    ],
    ["les guillemets simples et doubles", `<a href='/a'>1</a><A HREF="/b">2</A>`, ["/a", "/b"]],
    ["un lien sans href", '<a name="ancre">x</a><a>y</a>', []],
    ["un « <a » dans une valeur", '<a title="<a href=/b>" href="/a">x</a>', ["/a", "/b"]],
  ])("%s", (_cas, html, attendu) => {
    expect(hrefsDe(html)).toEqual(attendu);
  });
});
