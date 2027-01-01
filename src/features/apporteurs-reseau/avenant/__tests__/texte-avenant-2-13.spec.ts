/**
 * Avenant n° 4 : texte validé le 27/12/2026, corrigé le 31/12/2026 avant toute proposition ; dès la première, toute modification
 * exige une nouvelle version. Empreinte figée en dur.
 */
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";

import { PARAGRAPHE_GARANTIE_2_12 } from "../../contrat-v2-12";
import { LIGNE_FORMATION_LONGUE_2_13, OPERATIONS_2_13 } from "../../contrat-v2-13";
import { resumeCeQuiChange } from "../resume-changements";
import {
  CASES_AVENANT_2_13,
  TEXTE_AVENANT_2_13,
  TEXTE_AVENANT_2_13_SHA256,
  VERSIONS_SIGNEES_AVENANT_2_13,
  casesAvenant2_13,
  remplirTexteAvenant2_13,
} from "../texte-avenant-2-13";

const valeurs = {
  apporteurPartie: "Camille ESSAI",
  apporteurStatut: "Micro-entrepreneur",
  apporteurSiren: "552100554",
  apporteurEtablissement: "dont l'adresse est 1 rue fictive",
  apporteurRepresentant: "",
  versionSignee: "2.9",
  dateContresignature: "1 décembre 2026",
  contratSigneSha256: "c".repeat(64),
  apporteurSignataire: "Camille ESSAI",
  dateAcceptation: "10 février 2027",
  contrat2_13Sha256: "d".repeat(64),
};

describe("texte de l'avenant n° 4", () => {
  it("empreinte de l'avenant n° 4 FIGÉE en dur", () => {
    const attendue = "87cccbe581703edd3175bdfead91ffc14a8b2ee63006b1dde24532b0c2775d47";
    expect(TEXTE_AVENANT_2_13_SHA256).toBe(attendue);
    expect(createHash("sha256").update(TEXTE_AVENANT_2_13, "utf8").digest("hex")).toBe(attendue);
    expect(TEXTE_AVENANT_2_13).not.toContain("⟦");
  });

  it("cite chaque texte du contrat modifié, et le paragraphe « Garantie » mot pour mot", () => {
    const cites = TEXTE_AVENANT_2_13.replace(/^> ?/gm, "");
    for (const o of OPERATIONS_2_13) expect(cites, o.n).toContain(o.texte);
    expect(TEXTE_AVENANT_2_13).toContain(`> ${PARAGRAPHE_GARANTIE_2_12}\n`);
    expect(cites).toContain(`${REGLE_REMBOURSEMENT.phrase} ${REGLE_REMBOURSEMENT.condition}`);
  });

  it("3.38 : même règle « 3 jours ou plus » que la ligne du contrat", () => {
    const [nom, , reference, commission] = LIGNE_FORMATION_LONGUE_2_13.split("|")
      .map((c) => c.trim())
      .filter(Boolean);
    expect(TEXTE_AVENANT_2_13).toContain(
      `> ${nom}. Prix de référence HT : ${reference}. Commission : ${commission}.`,
    );
  });

  it("annonce le versement mensuel comme moins favorable, et le résumé de l'écran aussi", () => {
    expect(TEXTE_AVENANT_2_13).toContain("**Un seul virement par mois (moins favorable)**");
    expect(resumeCeQuiChange("2.13")?.filter((l) => l.startsWith("Un seul virement"))).toEqual([
      expect.stringMatching(/le 10 du mois suivant, soit jusqu'à 40 jours.*\(moins favorable\)\.$/),
    ]);
  });

  it("cases : quatre en 2.6, 2.8 et 2.9, deux en 2.11 ; seule la dernière est facultative", () => {
    expect(CASES_AVENANT_2_13.map((c) => c.obligatoire)).toEqual([true, true, true, false]);
    for (const c of CASES_AVENANT_2_13) expect(TEXTE_AVENANT_2_13).toContain(c.libelle);
    for (const v of ["2.6", "2.8", "2.9"]) expect(casesAvenant2_13(v)).toHaveLength(4);
    expect(casesAvenant2_13("2.11")).toHaveLength(2);
    expect(VERSIONS_SIGNEES_AVENANT_2_13).toEqual(["2.6", "2.8", "2.9", "2.11"]);
  });

  it("se remplit entièrement ; refuse une empreinte vide", () => {
    const t = remplirTexteAvenant2_13(valeurs);
    expect(t).not.toMatch(/\{\{/);
    expect(t).toContain(`\`${"d".repeat(64)}\``);
    expect(() => remplirTexteAvenant2_13({ ...valeurs, contrat2_13Sha256: "" })).toThrow();
  });
});
