import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PAGES_OUVERTES } from "../../interrupteurs";
import { entreeParSlug } from "../../registre";
import { CONTRATS_COMPATIBLES, JAMAIS_OUVERTES, RETIREES, SEUILS, VAGUES_PAGES } from "../config";

const PRIMES = "primes-et-challenges-apporteur-d-affaires";
const toutes = VAGUES_PAGES.flatMap((v) => v.slugs);
const contenus = readdirSync(join(__dirname, "../../contenus"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -5));

describe("les groupes d'ouverture", () => {
  it("sept vagues, de vague-2 à vague-8, aux tailles prévues", () => {
    expect(VAGUES_PAGES.map((v) => `${v.nom}:${v.slugs.length}`)).toEqual([
      "vague-2:14",
      "vague-3:16",
      "vague-4:13",
      "vague-5:15",
      "vague-6:10",
      "vague-7:10",
      "vague-8:12",
    ]);
  });

  it("90 sujets uniques, tous au registre", () => {
    expect(toutes).toHaveLength(90);
    expect(new Set(toutes).size).toBe(90);
    for (const s of toutes) expect(entreeParSlug(s), s).toBeTruthy();
  });

  it("plancher + vagues + page des primes = les 104 contenus écrits", () => {
    expect(existsSync(join(__dirname, `../../contenus/${PRIMES}.json`))).toBe(true);
    expect([...PAGES_OUVERTES, ...toutes, PRIMES].sort()).toEqual([...contenus].sort());
  });

  it("la page des primes n'est dans aucune vague et figure aux interdites", () => {
    expect(toutes).not.toContain(PRIMES);
    expect(entreeParSlug(PRIMES)!.numero).toBe("102");
    expect(JAMAIS_OUVERTES).toContain(PRIMES);
    expect(RETIREES).toEqual([]);
  });

  it("contrat et seuils", () => {
    expect(CONTRATS_COMPATIBLES).toEqual(["2.11"]);
    expect(SEUILS).toEqual({
      minJoursV2: 3,
      indexeesV2: 4,
      exploreesV2: 10,
      minJours: 4,
      partExploree: 0.5,
      partIndexee: 0.4,
      repliJours: 14,
      sansMesureJours: 3,
      alerteJours: 21,
    });
  });
});
