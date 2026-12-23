import { afterEach, describe, expect, it, vi } from "vitest";
import { CHIFFRES_PUBLICS } from "@/content/chiffres-publics";
import {
  CHIFFRES_VERIFIES,
  REGLE_CHIFFRES_SOURCES,
  chiffresDepuisRegistre,
  chiffresPourGenerateurs,
  sectionChiffresVerifies,
  type ChiffreVerifie,
} from "../chiffres-verifies";

afterEach(() => vi.unstubAllEnvs());

describe("chiffres-verifies", () => {
  it("chaque entrée a une source, une URL https et une date AAAA-MM-JJ", () => {
    for (const c of CHIFFRES_VERIFIES) {
      expect(c.source.length).toBeGreaterThan(0);
      expect(c.url.startsWith("https://")).toBe(true);
      expect(c.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("liste vide : aucune section ajoutée au prompt", () => {
    expect(sectionChiffresVerifies([])).toBe("");
  });

  it("liste non vide : la section cite valeur, source, date et URL", () => {
    const exemple: ChiffreVerifie = {
      valeur: "00 %",
      libelle: "Exemple de test.",
      annee: 2025,
      source: "Source de test",
      url: "https://exemple.test/page",
      date: "2026-10-24",
    };
    const out = sectionChiffresVerifies([exemple]);
    expect(out).toContain("CHIFFRES VÉRIFIÉS");
    expect(out).toContain("00 %");
    expect(out).toContain("Source de test");
    expect(out).toContain("2026-10-24");
    expect(out).toContain("https://exemple.test/page");
  });

  it("la règle commune interdit l'exigence de statistiques et les chiffres inventés", () => {
    expect(REGLE_CHIFFRES_SOURCES).toContain("CHIFFRES VÉRIFIÉS");
    expect(REGLE_CHIFFRES_SOURCES).not.toMatch(/au moins 2 statistiques/i);
  });
});

describe("registre des chiffres publics (AUD-L21a)", () => {
  it("chaque entrée du registre donne une ligne avec valeur, année, source et URL https", () => {
    const liste = chiffresDepuisRegistre();
    expect(liste).toHaveLength(CHIFFRES_PUBLICS.length);
    CHIFFRES_PUBLICS.forEach((p, i) => {
      const c = liste[i]!;
      expect(c.url.startsWith("https://")).toBe(true);
      const ligne = sectionChiffresVerifies([c]);
      expect(ligne).toContain(`- ${c.valeur} : ${p.citation}`);
      expect(ligne).toContain(`(${p.source}, ${p.annee}, vérifié le ${p.consulteLe}, ${p.url})`);
    });
  });

  it("valeur : unité après une espace, sauf pour les dates", () => {
    const valeurs = chiffresDepuisRegistre().map((c) => c.valeur);
    expect(valeurs).toContain("40 %");
    expect(valeurs).toContain("8 points");
    expect(valeurs).toContain("2 août 2026");
    expect(valeurs.some((v) => /\sdate$/.test(v))).toBe(false);
  });

  it.each([undefined, "", "false", "1", "TRUE", " true"])(
    "réglage %j : liste et section vides",
    (v) => {
      const liste = chiffresPourGenerateurs({ CONTENU_CHIFFRES_REGISTRE_V1: v });
      expect(liste).toEqual([]);
      expect(sectionChiffresVerifies(liste)).toBe("");
    },
  );

  it("réglage éteint : la section par défaut est la chaîne vide (prompt inchangé)", () => {
    vi.stubEnv("CONTENU_CHIFFRES_REGISTRE_V1", "");
    expect(sectionChiffresVerifies()).toBe("");
  });

  it("réglage « true » : une ligne par entrée du registre", () => {
    vi.stubEnv("CONTENU_CHIFFRES_REGISTRE_V1", "true");
    const lignes = sectionChiffresVerifies()
      .split("\n")
      .filter((l) => l.startsWith("- "));
    expect(lignes).toHaveLength(CHIFFRES_PUBLICS.length);
  });
});
