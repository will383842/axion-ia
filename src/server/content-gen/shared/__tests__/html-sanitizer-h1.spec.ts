import { describe, expect, it } from "vitest";
import { sanitizeContentGenHtml } from "../html-sanitizer";

describe("H1 du corps (audit P8)", () => {
  it("retire le H1 avec son texte, garde le reste", () => {
    const out = sanitizeContentGenHtml("<h1>Titre en double</h1><p>Corps</p>");
    expect(out).not.toContain("Titre en double");
    expect(out).toContain("<p>Corps</p>");
  });
});
