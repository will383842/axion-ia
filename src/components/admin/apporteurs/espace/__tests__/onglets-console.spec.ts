import { describe, expect, it } from "vitest";

import { estKitReseaux, ongletDepuisSegments } from "../onglets-console";

describe("ongletDepuisSegments", () => {
  it("« supports » désigne l'onglet Supports", () => {
    expect(ongletDepuisSegments(["supports"])).toBe("supports");
  });
  it("« supports/kit-reseaux » se résout sur l'onglet Supports, en sous-page kit", () => {
    expect(ongletDepuisSegments(["supports", "kit-reseaux"])).toBe("supports");
    expect(estKitReseaux(["supports", "kit-reseaux"])).toBe(true);
    expect(estKitReseaux(["supports"])).toBe(false);
    expect(ongletDepuisSegments(["supports", "autre"])).toBeNull();
  });
  it("accueil par défaut, segment inconnu ou multiple : null", () => {
    expect(ongletDepuisSegments(undefined)).toBe("accueil");
    expect(ongletDepuisSegments(["inconnu"])).toBeNull();
    expect(ongletDepuisSegments(["supports", "x"])).toBeNull();
  });
});
