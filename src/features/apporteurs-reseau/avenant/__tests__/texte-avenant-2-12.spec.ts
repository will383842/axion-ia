/**
 * Avenant n° 3 : texte validé le 26/12/2026 ; toute modification exige une nouvelle version. Empreinte figée en dur.
 */
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { SEUIL_REMBOURSEMENT_EUR } from "@/content/journee-ia-commun";

import { PARAGRAPHE_GARANTIE_2_12 } from "../../contrat-v2-12";
import { TEXTE_AVENANT_2_11 } from "../texte-avenant-2-11";
import {
  CASES_AVENANT_2_12,
  TEXTE_AVENANT_2_12,
  TEXTE_AVENANT_2_12_SHA256,
  VERSIONS_SIGNEES_AVENANT_2_12,
  remplirTexteAvenant2_12,
} from "../texte-avenant-2-12";

const bloc = (t: string) => t.slice(t.indexOf("**Entre :**"), t.indexOf("### Préambule"));

const valeurs = {
  apporteurPartie: "Camille ESSAI",
  apporteurStatut: "Micro-entrepreneur",
  apporteurSiren: "552100554",
  apporteurEtablissement: "dont l'adresse est 1 rue fictive",
  apporteurRepresentant: "",
  versionSignee: "2.11",
  dateContresignature: "1 décembre 2026",
  contratSigneSha256: "c".repeat(64),
  apporteurSignataire: "Camille ESSAI",
  dateAcceptation: "10 février 2027",
  contrat2_12Sha256: "d".repeat(64),
};

describe("texte de l'avenant n° 3", () => {
  it("empreinte de l'avenant n° 3 FIGÉE en dur", () => {
    expect(TEXTE_AVENANT_2_12_SHA256).toBe(
      "a2aaf599e243f7e6edf53d9b8959234671e4d0c57fcd0342616e8f4171481192",
    );
    expect(createHash("sha256").update(TEXTE_AVENANT_2_12, "utf8").digest("hex")).toBe(
      TEXTE_AVENANT_2_12_SHA256,
    );
  });

  it("le bloc « Entre / et / liés par » est celui de l'avenant n° 2, à l'adresse sans complément près", () => {
    expect(bloc(TEXTE_AVENANT_2_11)).toContain("Elite Bureaux boîte 53, ");
    expect(bloc(TEXTE_AVENANT_2_12)).toBe(
      bloc(TEXTE_AVENANT_2_11).replace("Elite Bureaux boîte 53, ", ""),
    );
    expect(TEXTE_AVENANT_2_12).toContain("11 avenue Paul Verlaine, 38100 Grenoble");
  });

  it("le montant écrit en dur est SEUIL_REMBOURSEMENT_EUR", () => {
    const attendu = String(SEUIL_REMBOURSEMENT_EUR).replace(/\B(?=(\d{3})+$)/g, " ");
    expect(TEXTE_AVENANT_2_12).toContain(`ce montant est de ${attendu} € HT par an`);
  });

  it("cite le paragraphe « Garantie » de la 2.12", () => {
    expect(TEXTE_AVENANT_2_12).toContain(`> ${PARAGRAPHE_GARANTIE_2_12}\n`);
  });

  it("deux cases obligatoires, chacune mot pour mot dans le texte ; réservé à la 2.11", () => {
    expect(CASES_AVENANT_2_12.map((c) => c.obligatoire)).toEqual([true, true]);
    for (const c of CASES_AVENANT_2_12) expect(TEXTE_AVENANT_2_12).toContain(c.libelle);
    expect(VERSIONS_SIGNEES_AVENANT_2_12).toEqual(["2.11"]);
  });

  it("se remplit entièrement ; refuse une autre version ou une empreinte vide", () => {
    const t = remplirTexteAvenant2_12(valeurs);
    expect(t).not.toMatch(/\{\{/);
    expect(t).toContain(`\`${"d".repeat(64)}\``);
    expect(() => remplirTexteAvenant2_12({ ...valeurs, versionSignee: "2.9" })).toThrow();
    expect(() => remplirTexteAvenant2_12({ ...valeurs, contrat2_12Sha256: "" })).toThrow();
  });
});
