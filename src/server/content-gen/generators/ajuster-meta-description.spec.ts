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
  it("une méta de 170 caractères sort à 160 au plus, à une fin de mot avec « … »", () => {
    const m = `${"mot ".repeat(42)}fin`.slice(0, 170);
    const r = ajusterMetaDescription(m);
    expect(r.length).toBeLessThanOrEqual(160);
    expect(r.length).toBeGreaterThanOrEqual(110);
    expect(r.endsWith("mot…")).toBe(true);
  });
  it("1re phrase trop courte (< 110) : coupe à 160 au plus, sans couper un mot", () => {
    const m = `${phrase(80)} ${"mot ".repeat(30)}`.trim();
    const r = ajusterMetaDescription(m);
    expect(r.length).toBeLessThanOrEqual(160);
    expect(r.endsWith("…")).toBe(true);
  });
  it("une méta de 100 caractères reste inchangée", () => {
    const m = phrase(100);
    expect(ajusterMetaDescription(m)).toBe(m);
  });
  it("jamais de points de suspension ajoutés", () => {
    for (const m of [`${phrase(130)} ${phrase(59)}`, "x".repeat(200)]) {
      expect(ajusterMetaDescription(m).endsWith("...")).toBe(false);
    }
  });
});
