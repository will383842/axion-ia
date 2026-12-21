import { describe, expect, it } from "vitest";
import { ajusterMetaDescription } from "./ajuster-meta-description";

const phrase = (n: number): string => `${"a".repeat(n - 1)}.`;

describe("ajusterMetaDescription", () => {
  it("≤ 160 : inchangée", () => {
    const m = phrase(150);
    expect(ajusterMetaDescription(m)).toBe(m);
  });
  it("190 caractères en 2 phrases dont la 1re fait 130 : garde la 1re", () => {
    const p1 = phrase(130);
    const m = `${p1} ${phrase(59)}`;
    expect(m.length).toBe(190);
    expect(ajusterMetaDescription(m)).toBe(p1);
  });
  it("1re phrase de 170 : texte inchangé", () => {
    const m = `${phrase(170)} ${phrase(20)}`;
    expect(ajusterMetaDescription(m)).toBe(m);
  });
  it("1re phrase trop courte (< 120) : texte inchangé", () => {
    const m = `${phrase(80)} ${phrase(100)}`;
    expect(ajusterMetaDescription(m)).toBe(m);
  });
  it("jamais de points de suspension ajoutés", () => {
    for (const m of [
      `${phrase(130)} ${phrase(59)}`,
      `${phrase(170)} ${phrase(20)}`,
      "x".repeat(200),
    ]) {
      const r = ajusterMetaDescription(m);
      expect(r.endsWith("…")).toBe(m.endsWith("…"));
      expect(r.endsWith("...")).toBe(false);
    }
  });
});
