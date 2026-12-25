import { describe, expect, it } from "vitest";
import { getBrandVoiceForContentType } from "../brand-voice";
import { META_TITLE_RULE } from "../../shared/titre-unique";

describe("C18 — consignes du générateur", () => {
  it("la réponse directe en tête d'article vise 40-60 mots", () => {
    const bloc = getBrandVoiceForContentType("qa_derived");
    const m = bloc.match(/directAnswer : (\d+)-(\d+) mots/);
    expect(m).not.toBeNull();
    expect(Number(m?.[1])).toBe(40);
    expect(Number(m?.[2])).toBe(60);
  });

  it("META_TITLE_RULE ne cible pas seulement les TPE/PME", () => {
    expect(META_TITLE_RULE).not.toMatch(/TPE\s*\/\s*PME/i);
    expect(META_TITLE_RULE).not.toMatch(/pour vous/i);
    expect(META_TITLE_RULE).not.toMatch(/Payez moins/i);
  });
});
