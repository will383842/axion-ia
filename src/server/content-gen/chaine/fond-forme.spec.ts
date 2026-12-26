import { describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { CODES_REFUS } from "./codes-refus";
import { CODES_FOND, CODES_FORME, classerFondForme, tousForme } from "./fond-forme";
import { PROBLEMES_GRAVES } from "./roles/commun";

const RACINES = [__dirname, join(__dirname, "..", "quality")];

function fichiersSource(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) return nom === "__tests__" ? [] : fichiersSource(chemin);
    return /\.ts$/.test(nom) && !/\.(test|spec)\.ts$/.test(nom) ? [chemin] : [];
  });
}

/** Tous les codes que la chaîne peut émettre : listes exportées + littéraux de code des sources. */
function codesEmis(): Set<string> {
  const codes = new Set<string>(CODES_REFUS);
  for (const racine of RACINES) {
    for (const f of fichiersSource(racine)) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/\b(?:probleme|code)\s*:\s*"([A-Za-z0-9_-]+)"/g))
        codes.add(m[1]!);
      for (const m of src.matchAll(/\bpb\.add\("([A-Za-z0-9_-]+)"\)/g)) codes.add(m[1]!);
      for (const m of src.matchAll(
        /export type (?:Probleme|Code)[A-Za-z]* =((?:\s*\|\s*"[A-Za-z0-9_-]+")+)/g,
      )) {
        for (const l of m[1]!.matchAll(/"([A-Za-z0-9_-]+)"/g)) codes.add(l[1]!);
      }
    }
  }
  return codes;
}

describe("exhaustivité du classement", () => {
  it("la collecte trouve les codes attendus (garde contre une collecte vide)", () => {
    const emis = codesEmis();
    for (const c of [
      "marque_non_normalisee",
      "conseil_faire_seul",
      "meta-titre-marque",
      "h1_marque_ou_separateur",
      "texte_cache",
    ]) {
      expect(emis.has(c)).toBe(true);
    }
    expect(emis.size).toBeGreaterThan(60);
  });

  it("tout code émis par la chaîne est dans CODES_FOND ou CODES_FORME", () => {
    const manquants = [...codesEmis()].filter((c) => !CODES_FOND.has(c) && !CODES_FORME.has(c));
    expect(manquants).toEqual([]);
  });

  it("CODES_FOND et CODES_FORME sont disjoints", () => {
    expect([...CODES_FOND].filter((c) => CODES_FORME.has(c))).toEqual([]);
  });

  it("PROBLEMES_GRAVES est inclus dans CODES_FOND", () => {
    expect([...PROBLEMES_GRAVES].filter((c) => !CODES_FOND.has(c))).toEqual([]);
  });

  it.each([
    "marque_non_normalisee",
    "marque_incomplete",
    "meta-titre-marque",
    "h1_marque_ou_separateur",
    "conseil_faire_seul",
  ])("%s (marque, doctrine) vaut fond", (code) => {
    expect(classerFondForme(code)).toBe("fond");
    expect(tousForme([code])).toBe(false);
  });
});

describe("classerFondForme", () => {
  it.each([...CODES_FOND])("%s vaut fond", (code) => {
    expect(classerFondForme(code)).toBe("fond");
  });

  it("couvre les défauts graves de la chaîne et les critères de fond de la porte", () => {
    for (const c of [
      "texte_cache",
      "chiffre_sans_source",
      "regle_de_marque",
      "B01",
      "B03",
      "B04",
      "B06",
      "doublon_semantique",
    ]) {
      expect(CODES_FOND.has(c)).toBe(true);
    }
  });

  it("un code inconnu vaut forme et est signalé par un avertissement", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(classerFondForme("code_qui_nexiste_pas")).toBe("forme");
    expect(classerFondForme("code_qui_nexiste_pas")).toBe("forme");
    expect(classerFondForme("")).toBe("forme");
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it.each([
    "longueur_hors_fourchette",
    "h2",
    "meta",
    "faq_trop_courte",
    "cta_multiple",
    "B05",
    "B07",
    "apport_absent",
    "B08",
    "B10",
    "B11",
    "B11a",
    "B12",
    "B13",
    "B17",
  ])("%s (forme connue) vaut forme", (code) => {
    expect(classerFondForme(code)).toBe("forme");
  });
});

describe("notes GEO de la porte (G1 à G8)", () => {
  it.each(["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"])("%s est classé forme", (code) => {
    expect(CODES_FORME.has(code)).toBe(true);
    expect(CODES_FOND.has(code)).toBe(false);
    expect(classerFondForme(code)).toBe("forme");
  });
});

describe("tousForme", () => {
  it("vrai pour une liste vide ou purement de forme", () => {
    expect(tousForme([])).toBe(true);
    expect(tousForme(["h2", "meta", "faq_trop_courte"])).toBe(true);
  });

  it("faux dès qu'un code est du fond", () => {
    expect(tousForme(["h2", "chiffre_sans_source"])).toBe(false);
    expect(tousForme(["B01"])).toBe(false);
  });
});
