import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { marqueInsecable } from "../marque-insecable";

const texteDe = (html: string) => html.replace(/<[^>]+>/g, "");

describe("marqueInsecable : « Axion-IA.com » ne se coupe pas dans un titre", () => {
  it("pose chaque occurrence dans un span whitespace-nowrap", () => {
    const html = renderToStaticMarkup(<h1>{marqueInsecable("Qui est Axion-IA.com ? Axion-IA.com.")}</h1>);
    expect(html.match(/<span class="whitespace-nowrap">Axion-IA\.com<\/span>/g)).toHaveLength(2);
  });

  it("ne change pas un caractère du texte indexé", () => {
    for (const t of ["Axion-IA.com, entreprise française ", "Les avis · Axion-IA.com", "Sans marque"]) {
      expect(texteDe(renderToStaticMarkup(<h2>{marqueInsecable(t)}</h2>))).toBe(t);
    }
  });

  it("rend tel quel un nœud qui n'est pas une chaîne", () => {
    const noeud = <em>Axion-IA.com</em>;
    expect(marqueInsecable(noeud)).toBe(noeud);
    expect(marqueInsecable(undefined)).toBeUndefined();
  });
});
