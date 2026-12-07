// Une fiche de test se REPÈRE (étiquette, filtre) ; ce module ne cache ni ne
// supprime rien : il ne rend qu'un booléen.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { ficheDeTestProbable } from "../fiche-de-test-probable";

describe("fiche de test probable", () => {
  it.each([
    [{ nom: "Marie Durand", email: "equipe@axion-ia.com" }, true],
    [{ nom: "Marie Durand", email: "m@AXION-IA.COM" }, true],
    [{ nom: "test-will", email: "x@exemple.fr" }, true],
    [{ nom: "Essai Candidat", email: "x@exemple.fr" }, true],
    [{ nom: "Julie Robert", email: "test.julie@exemple.fr" }, true],
    [{ nom: "Julie Robert", email: "essai123@exemple.fr" }, true],
  ])("repère %j", (p, attendu) => {
    expect(ficheDeTestProbable(p)).toBe(attendu);
  });

  it.each([
    [{ nom: "Marie Durand", email: "marie@exemple.fr" }],
    [{ nom: "Paul Testard", email: "paul@exemple.fr" }],
    [{ nom: "Léa Contestable", email: "contest@exemple.fr" }],
    [{ nom: "Sam Essaim", email: "sam@exemple.fr" }],
    [{ nom: null, email: null }],
  ])("laisse passer %j", (p) => {
    expect(ficheDeTestProbable(p)).toBe(false);
  });

  it("ne supprime rien : le module ne touche ni la base ni le disque", () => {
    const src = readFileSync(join(__dirname, "../fiche-de-test-probable.ts"), "utf8");
    expect(src).not.toMatch(/prisma|delete|unlink|softDelete|corbeille/i);
  });
});
