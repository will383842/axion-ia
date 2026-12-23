import { describe, expect, it } from "vitest";
import { prefetchPourHref } from "./prefetch-appel";

describe("prefetchPourHref (H2)", () => {
  it("coupe le préchargement des liens vers /appel", () => {
    for (const h of [
      "/appel",
      "/appel?depuis=entete",
      "/fr/appel",
      "/fr/appel?rdv=diagnostic&depuis=pied",
      "/book-a-call",
      { pathname: "/appel", query: { depuis: "entete" } },
    ]) {
      expect(prefetchPourHref(h), JSON.stringify(h)).toBe(false);
    }
  });

  it("laisse le comportement par défaut ailleurs, sous-pages /appel/<type> comprises", () => {
    for (const h of [
      "/",
      "/formations",
      "/fr/appel/apporteur",
      "/appelant",
      "/contact?x=/appel",
      { pathname: "/contact" },
    ]) {
      expect(prefetchPourHref(h), JSON.stringify(h)).toBeUndefined();
    }
  });
});
