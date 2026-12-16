import { describe, expect, it } from "vitest";
import { sanitizeContentGenHtml, sanitizeContentGenHtmlSansH1 } from "../html-sanitizer";

describe("H1 du corps (audit P8, réconcilié avec B11)", () => {
  it("génération : retire le H1 avec son texte, garde le reste", () => {
    const out = sanitizeContentGenHtmlSansH1("<h1>Titre en double</h1><p>Corps</p>");
    expect(out).not.toContain("Titre en double");
    expect(out).toContain("<p>Corps</p>");
  });

  it("rendu : la balise H1 tombe, le texte déjà publié est gardé", () => {
    const out = sanitizeContentGenHtml("<h1>Titre en double</h1><p>Corps</p>");
    expect(out).not.toMatch(/<h1/i);
    expect(out).toContain("Titre en double");
    expect(out).toContain("<p>Corps</p>");
  });
});
