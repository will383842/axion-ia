/**
 * Avenant n° 4 : texte validé le 26/12/2026 ; toute modification exige une nouvelle version. Empreinte figée en dur.
 */
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";

import { PARAGRAPHE_GARANTIE_2_12 } from "../../contrat-v2-12";
import { OPERATIONS_2_13 } from "../../contrat-v2-13";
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
    const attendue = "6791594f46571c495cc45d9297557b836703ee511a881824ca7edde91439e71b";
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
