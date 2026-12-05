import { describe, expect, it } from "vitest";
import { motsInterdits } from "../garde-independance";

describe("garde-independance", () => {
  it("refuse « Vous devez »", () => {
    expect(motsInterdits("Vous devez envoyer votre photo.", "prive")).not.toEqual([]);
    expect(motsInterdits("Vous devez envoyer votre photo.", "public")).not.toEqual([]);
  });
  it("refuse « objectif » en public", () => {
    expect(motsInterdits("Aucun objectif ne vous est assigné.", "public")).toContain(
      "« objectif »",
    );
  });
  it("accepte « apporteur d'affaires indépendant » en privé, le refuse en public", () => {
    expect(motsInterdits("Je suis apporteur d'affaires indépendant.", "prive")).toEqual([]);
    expect(motsInterdits("Je suis apporteur d'affaires indépendant.", "public")).not.toEqual([]);
  });
  it("Grenoble : accepté avec villePropre Grenoble, refusé sinon", () => {
    expect(motsInterdits("Je suis à Grenoble.", "public", { villePropre: "Grenoble" })).toEqual([]);
    expect(motsInterdits("Je suis à Grenoble.", "public")).not.toEqual([]);
    expect(motsInterdits("Je suis à Grenoble.", "public", { villePropre: "Lyon" })).not.toEqual([]);
  });
  it("normalise l'apostrophe typographique", () => {
    expect(motsInterdits("apporteur d’affaires", "public")).not.toEqual([]);
  });
});
