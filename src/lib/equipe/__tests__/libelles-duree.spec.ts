import { describe, expect, it } from "vitest";
import { libelleDureeOuvree } from "@/lib/equipe/libelles-duree";

describe("libelleDureeOuvree", () => {
  it.each([
    [0, "0 min"],
    [45, "45 min"],
    [60, "1 h 00"],
    [130, "2 h 10"],
    [125, "2 h 05"],
    [600, "10 h 00"],
    [601, "2 j ouvrés"], // au-delà de 10 h ouvrées : jours ouvrés (10 h par jour), arrondis au supérieur
    [1200, "2 j ouvrés"],
    [1201, "3 j ouvrés"],
  ])("%i min → %s", (minutes, attendu) => {
    expect(libelleDureeOuvree(minutes)).toBe(attendu);
  });

  it("une durée négative ou non finie est ramenée à 0 min", () => {
    expect(libelleDureeOuvree(-5)).toBe("0 min");
    expect(libelleDureeOuvree(Number.NaN)).toBe("0 min");
  });
});
