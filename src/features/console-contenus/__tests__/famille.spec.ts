import { describe, expect, it } from "vitest";
import { familleDe } from "../famille";

describe("familleDe", () => {
  it("actualité : isNews ou blog_from_rss, même avec une ville", () => {
    expect(familleDe({ isNews: true })).toBe("actualite");
    expect(familleDe({ contentType: "blog_from_rss" })).toBe("actualite");
    expect(familleDe({ isNews: true, anchorVilleSlug: "lyon" })).toBe("actualite");
  });

  it("ville : ancrage ville ou type local", () => {
    expect(familleDe({ anchorVilleSlug: "lyon" })).toBe("ville");
    for (const t of [
      "landing_ville",
      "faq_geo",
      "case_study_local",
      "top_x_in_y",
      "how_to_x_in_y",
      "best_for_x_in_y",
    ]) {
      expect(familleDe({ contentType: t })).toBe("ville");
    }
  });

  it("guide : tout le reste, y compris des champs vides ou nuls", () => {
    expect(familleDe({})).toBe("guide");
    expect(familleDe({ contentType: "blog_article", anchorVilleSlug: "" })).toBe("guide");
    expect(familleDe({ isNews: false, contentType: null, anchorVilleSlug: null })).toBe("guide");
  });
});
