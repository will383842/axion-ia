import { describe, expect, it } from "vitest";
import { sanitizeContentGenHtml, sanitizeContentGenHtmlSansH1 } from "../html-sanitizer";

describe("H1 du corps (audit P8)", () => {
  it("génération : retire le H1 avec son texte, garde le reste", () => {
    const out = sanitizeContentGenHtmlSansH1("<h1>Titre en double</h1><p>Corps</p>");
    expect(out).not.toContain("Titre en double");
    expect(out).toContain("<p>Corps</p>");
  });
  it("rendu : la balise tombe, le texte d'un article déjà publié reste", () => {
    const out = sanitizeContentGenHtml("<h1>Intertitre</h1><p>Corps</p>");
    expect(out).not.toMatch(/<h1/i);
    expect(out).toContain("Intertitre");
  });
});

describe("légende de tableau", () => {
  it("garde la balise <caption> : le texte ne se colle plus devant le tableau", () => {
    const h = "<table><caption>Ma légende</caption><tbody><tr><td>x</td></tr></tbody></table>";
    expect(sanitizeContentGenHtml(h)).toBe(h);
  });
});
