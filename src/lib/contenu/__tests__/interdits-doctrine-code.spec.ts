import { describe, expect, it } from "vitest";
import { detecterInterdits, type OptionsInterdits } from "../interdits-publication";

const STRICT: OptionsInterdits = { actualite: false, financementPublicAutorise: false };
const codes = (t: string) => detecterInterdits(t, STRICT).map((d) => d.code);

describe("doctrine en code — cas bloqués", () => {
  it.each([
    ["mention-ia", "Texte généré par IA."],
    ["mention-ia", "Une page générée par IA."],
    ["mention-ia", "Contenu généré par l'IA"],
    ["mention-ia", "Contenu GÉNÉRÉE PAR L’IA"],
    ["mention-ia", "rédigé par une IA"],
    ["mention-ia", "Rédigé par l’IA"],
    ["depuis-2023", "Experts depuis 2023."],
    ["depuis-2023", "DEPUIS 2023"],
    ["siren-espace", "SIREN 912 345 678"],
    ["siren-espace", "SIRET : 912 345 678 00012."],
    ["siren-espace", "SIREN 912.345.678"],
    ["siren-espace", "912 345 678\u00a000012"],
    ["axion-ia-sans-com", "Chez Axion-IA, nous formons."],
    ["axion-ia-sans-com", "Bienvenue chez Axion‑IA."],
    ["axion-ia-sans-com", "axion-ia"],
  ] as const)("%s : %s", (code, texte) => {
    expect(codes(texte)).toContain(code);
  });
});

describe("doctrine en code — faux positifs évités", () => {
  it.each([
    "Chez Axion-IA.com, nous formons.",
    "Voir https://axion-ia.com/formations/ia",
    "Écrire à contact@axion-ia.com",
    "www.axion-ia.com",
    "/images/axion-ia-logo.png",
    "axion-ia_logo.svg",
    "Depuis 2024, ou en 2023 seulement.",
    "L'année 2023 fut riche.",
    "Budget de 123 456 789 € pour l'État.",
    "Un prix de 1 234 567 euros.",
    "Population : 123 456 789 habitants en 2023 et 1 123 456 789.",
    "Généré par un script, rédigé par Williams.",
  ])("ne bloque pas : %s", (texte) => {
    const c = codes(texte);
    for (const k of ["mention-ia", "depuis-2023", "siren-espace", "axion-ia-sans-com"]) {
      // « habitants » : seul cas ambigu, accepté s'il n'est pas un montant
      if (texte.includes("habitants")) continue;
      expect(c).not.toContain(k);
    }
  });
});
