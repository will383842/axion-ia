import { describe, expect, it } from "vitest";
import { ANCIENS_ONGLETS, ONGLET_PAR_DEFAUT, ONGLETS, resoudreOnglet } from "../_v2/onglets";

/** Les 11 onglets de l'ancien « Pilotage SEO & IA » (PilotageV2.tsx avant le lot C2). */
const ANCIENNES_CLES = [
  "aujourdhui",
  "ensemble",
  "pages",
  "requetes",
  "opportunites",
  "propositions",
  "en_mesure",
  "indexation",
  "moteurs_ia",
  "sante",
  "equipe",
] as const;

describe("onglets de l'écran Visibilité", () => {
  it("7 onglets, dans l'ordre de la maquette", () => {
    expect(ONGLETS.map((o) => o.cle)).toEqual([
      "sante",
      "prospects",
      "google",
      "exploration",
      "ia-bing",
      "equipe",
      "depenses",
    ]);
    expect(ONGLETS.map((o) => o.libelle)).toEqual([
      "Santé",
      "Prospects",
      "Google",
      "Exploration",
      "IA et Bing",
      "Équipe",
      "Dépenses",
    ]);
  });

  it("tout ancien onglet tombe sur un nouvel onglet", () => {
    const nouvelles = new Set<string>(ONGLETS.map((o) => o.cle));
    for (const ancien of ANCIENNES_CLES) {
      expect(ANCIENS_ONGLETS[ancien], `table : ${ancien}`).toBeDefined();
      expect(nouvelles.has(resoudreOnglet(ancien)), `résolu : ${ancien}`).toBe(true);
    }
    // La table ne contient aucune clé que l'ancien écran n'avait pas.
    expect(Object.keys(ANCIENS_ONGLETS).sort()).toEqual([...ANCIENNES_CLES].sort());
  });

  it("correspondance exacte de la maquette", () => {
    expect(resoudreOnglet("aujourdhui")).toBe("sante");
    expect(resoudreOnglet("sante")).toBe("sante");
    for (const k of ["ensemble", "pages", "requetes", "indexation"]) {
      expect(resoudreOnglet(k), k).toBe("google");
    }
    expect(resoudreOnglet("moteurs_ia")).toBe("ia-bing");
    for (const k of ["opportunites", "propositions", "en_mesure", "equipe"]) {
      expect(resoudreOnglet(k), k).toBe("equipe");
    }
  });

  it("un nouvel onglet se résout à lui-même", () => {
    for (const o of ONGLETS) expect(resoudreOnglet(o.cle)).toBe(o.cle);
  });

  it("absent ou inconnu : onglet par défaut (y compris les clés d'objet héritées)", () => {
    expect(resoudreOnglet(undefined)).toBe(ONGLET_PAR_DEFAUT);
    expect(resoudreOnglet("n-importe-quoi")).toBe(ONGLET_PAR_DEFAUT);
    expect(resoudreOnglet("constructor")).toBe(ONGLET_PAR_DEFAUT);
    expect(resoudreOnglet("__proto__")).toBe(ONGLET_PAR_DEFAUT);
  });
});
