import { describe, expect, it } from "vitest";

import { ongletDepuisSegments } from "../onglets-console";

describe("ongletDepuisSegments", () => {
  it("« supports » désigne l'onglet Supports", () => {
    expect(ongletDepuisSegments(["supports"])).toBe("supports");
  });
  it("accueil par défaut, segment inconnu ou multiple : null", () => {
    expect(ongletDepuisSegments(undefined)).toBe("accueil");
    expect(ongletDepuisSegments(["inconnu"])).toBeNull();
    expect(ongletDepuisSegments(["supports", "x"])).toBeNull();
  });
});
