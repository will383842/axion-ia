import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { CONTRAT_VERSION } from "../../contrat-v2";
import { CONTRAT_V2_11_MARKDOWN, CONTRAT_VERSION_2_11 } from "../../contrat-v2-11";
import { CONTRAT_VERSION_EN_SERVICE } from "../../contrat-v2-9";
import { VERSION_AVENANT_CIBLE } from "../console-texte";
import { NOM_CONTRAT_2_11_JOINT } from "../noms-pieces";
import {
  CASES_AVENANT_2_11,
  MARQUEUR_CLAUSE_TRANSITOIRE_2_11,
  TEXTE_AVENANT_2_11,
  TEXTE_CONTRAT_2_11_SHA256,
  VERSION_AVENANT_CIBLE_2_11,
  remplirTexteAvenant2_11,
  type ValeursAvenant2_11,
} from "../texte-avenant-2-11";

const VALEURS: ValeursAvenant2_11 = {
  apporteurPartie: "Martin Dupont",
  apporteurStatut: "entrepreneur individuel",
  apporteurSiren: "123456782",
  apporteurEtablissement: "",
  apporteurRepresentant: "",
  versionSignee: "2.9",
  dateContresignature: "1er décembre 2026",
  contratSigneSha256: "a".repeat(64),
  apporteurSignataire: "Martin Dupont",
  dateAcceptation: "5 janvier 2027",
  contrat2_11Sha256: TEXTE_CONTRAT_2_11_SHA256,
};

describe("avenant n° 2 (2.11) : préparé, pas activé", () => {
  it("la cible en service reste 2.8 ; la cible 2.11 est prévue à part", () => {
    expect(VERSION_AVENANT_CIBLE).toBe("2.8");
    expect(VERSION_AVENANT_CIBLE).toBe(CONTRAT_VERSION);
    expect(VERSION_AVENANT_CIBLE_2_11).toBe("2.11");
    expect(VERSION_AVENANT_CIBLE_2_11).toBe(CONTRAT_VERSION_2_11);
    // Le contrat en service n'est pas la 2.11 : rien n'est proposé.
    expect(CONTRAT_VERSION_EN_SERVICE).toBe("2.9");
  });

  it("la clause transitoire distingue la réservation après / avant la date d'effet", () => {
    expect(TEXTE_AVENANT_2_11).toContain(MARQUEUR_CLAUSE_TRANSITOIRE_2_11);
    expect(TEXTE_AVENANT_2_11).toContain(
      "Un rendez-vous réservé avant la date d'effet reste régi par la règle",
    );
    expect(TEXTE_AVENANT_2_11).toContain(
      "se détermine par la date de sa réservation et non par celle de la",
    );
  });

  it("le modèle se remplit sans champ résiduel et porte l'empreinte du contrat 2.11", () => {
    const t = remplirTexteAvenant2_11(VALEURS);
    expect(t).not.toContain("{{");
    expect(t).toContain(TEXTE_CONTRAT_2_11_SHA256);
    expect(t).toContain("Avenant n° 2");
    expect(() => remplirTexteAvenant2_11({ ...VALEURS, contrat2_11Sha256: "" })).toThrow(
      /CONTRAT_JOINT_SHA256/,
    );
    expect(() => remplirTexteAvenant2_11({ ...VALEURS, apporteurSiren: "" })).toThrow(
      /APPORTEUR_SIREN/,
    );
  });

  it("vocabulaire : aucun « ! », jamais « garanti », aucun prix", () => {
    expect(TEXTE_AVENANT_2_11).not.toContain("!");
    expect(TEXTE_AVENANT_2_11.toLowerCase()).not.toContain("garanti");
    expect(TEXTE_AVENANT_2_11.replace("capital de 1 000 €", "")).not.toMatch(/\d\s?(€|euros)/);
    // (le seul « 1 000 € » du modèle est le capital de la Société, repris de l'avenant n° 1)
    expect(TEXTE_CONTRAT_2_11_SHA256).toMatch(/^[0-9a-f]{64}$/);
    expect(CONTRAT_V2_11_MARKDOWN.length).toBeGreaterThan(1000);
  });

  it("le PDF réutilise les rendus existants, génériques en version (rendu non exécuté : react-pdf est simulé dans les tests)", () => {
    const src = readFileSync(join(__dirname, "..", "acceptation-pdf.tsx"), "utf8");
    // Le contrat joint se rend avec `version` en paramètre, l'avenant avec `versionCible` : aucune « 2.8 » en dur.
    expect(src).toMatch(/rendreContratAvenantPdf\(e: \{\s*texte: string;\s*version: string;/);
    expect(src).toMatch(/rendreAvenantPdf\(e: \{[^}]*versionCible: string;/s);
    expect(NOM_CONTRAT_2_11_JOINT).toBe("Contrat-apporteur-Axion-IA-version-2.11.pdf");
  });

  it("l'avenant est réservé aux contrats signés en 2.8 ou 2.9", () => {
    expect(TEXTE_AVENANT_2_11).toContain(
      "Le présent avenant est réservé aux apporteurs liés par la version 2.8 ou 2.9 du contrat.",
    );
    expect(() => remplirTexteAvenant2_11({ ...VALEURS, versionSignee: "2.8" })).not.toThrow();
    expect(() => remplirTexteAvenant2_11({ ...VALEURS, versionSignee: "2.9" })).not.toThrow();
    expect(() => remplirTexteAvenant2_11({ ...VALEURS, versionSignee: "2.7" })).toThrow();
    expect(() => remplirTexteAvenant2_11({ ...VALEURS, versionSignee: "2.11" })).toThrow();
  });

  it("chaque case d'acceptation figure dans l'avenant ; seule la quatrième est facultative", () => {
    expect(CASES_AVENANT_2_11).toHaveLength(4);
    for (const c of CASES_AVENANT_2_11) expect(TEXTE_AVENANT_2_11).toContain(`« ${c.libelle}`);
    expect(CASES_AVENANT_2_11.map((c) => c.obligatoire)).toEqual([true, true, true, false]);
    expect(new Set(CASES_AVENANT_2_11.map((c) => c.cle)).size).toBe(4);
  });
});
