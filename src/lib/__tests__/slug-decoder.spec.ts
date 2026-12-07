import { describe, expect, it } from "vitest";
import { decoderSlugUrl } from "@/lib/slug";

describe("decoderSlugUrl", () => {
  it("décode une forme UTF-8 valide", () => {
    expect(decoderSlugUrl("autor%C3%A9gulation")).toBe("autorégulation");
  });
  it("laisse un slug ASCII intact", () => {
    expect(decoderSlugUrl("plan-ia-2026")).toBe("plan-ia-2026");
  });
  it("ne lève jamais sur une séquence invalide", () => {
    expect(decoderSlugUrl("%E9t%E9")).toBe("%E9t%E9");
    expect(decoderSlugUrl("abc%2")).toBe("abc%2");
  });
  it("rend le slug en NFC, forme du slug stocké (URL Google ou saisie décomposée)", () => {
    const nfd = "autore\u0301gulation";
    expect(decoderSlugUrl(nfd)).toBe("autor\u00e9gulation");
    expect(decoderSlugUrl("autore%CC%81gulation")).toBe("autor\u00e9gulation");
    expect(decoderSlugUrl("autor%C3%A9gulation")).toBe("autor\u00e9gulation");
  });
});
