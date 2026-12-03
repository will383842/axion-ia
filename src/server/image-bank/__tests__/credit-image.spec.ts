import { describe, expect, it } from "vitest";
import { resolveImageCredit, imageMontrePortraitFondateur } from "../constants";

describe("crédit des images", () => {
  it("générique : Axion IA SAS seulement", () => {
    expect(resolveImageCredit({})).toBe("Axion IA SAS");
    expect(imageMontrePortraitFondateur({ subModule: "autre" })).toBe(false);
  });
  it("portrait du fondateur : collection ou marqueur explicite", () => {
    expect(resolveImageCredit({ subModule: "portrait-fondateur" })).toBe(
      "Williams Jullin / Axion IA SAS",
    );
    expect(resolveImageCredit({ customXmpData: { portraitFondateur: true } })).toBe(
      "Williams Jullin / Axion IA SAS",
    );
  });
  it("Unsplash garde le crédit du photographe", () => {
    expect(resolveImageCredit({ photographerName: "Jane Doe" })).toBe("Jane Doe");
  });
});
