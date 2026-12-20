import { describe, expect, it } from "vitest";
import { gabaritPourJob } from "../gabarits";

const job = (contentType: string, plan365?: Record<string, unknown>) =>
  ({ contentType, inputPayload: plan365 ? { plan365 } : {} }) as never;

describe("gabaritPourJob", () => {
  it("faq + repère → faq", () => {
    expect(gabaritPourJob(job("blog_from_title", { modele: "faq", typeDuTitre: 1 }), "")).toBe(
      "faq",
    );
  });
  it("actualité → analyse, guide-pilier → guide", () => {
    expect(
      gabaritPourJob(job("blog_from_title", { modele: "actualite", typeDuTitre: 1 }), ""),
    ).toBe("analyse");
    expect(
      gabaritPourJob(job("blog_from_title", { modele: "guide-pilier", typeDuTitre: 1 }), ""),
    ).toBe("guide");
  });
  it("sans repère → analyse (comme avant)", () => {
    expect(gabaritPourJob(job("blog_from_title", { modele: "faq" }), "")).toBe("analyse");
    expect(gabaritPourJob(job("blog_from_title"), "")).toBe("analyse");
  });
  it("autre contentType → inchangé", () => {
    expect(gabaritPourJob(job("comparison"), "")).toBe("comparatif");
    expect(gabaritPourJob(null, "")).toBe("analyse");
  });
});
