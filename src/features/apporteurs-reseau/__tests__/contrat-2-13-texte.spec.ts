/**
 * Contrat 2.13 = contrat 2.12 avec les 23 opérations de l'avenant n° 4.
 * Contrat : texte validé le 26/12/2026 ; toute modification exige une nouvelle version. Empreinte figée en dur.
 *
 * Mutations qui font rougir : changer un caractère d'un texte inséré ; retirer une opération ; modifier la 2.9, la
 * 2.11 ou la 2.12 ; laisser une marque de relecture ; laisser une ancre absente sans erreur.
 */
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";

import { CONTRAT_V2_9_MARKDOWN } from "../contrat-v2-9";
import { CONTRAT_V2_11_MARKDOWN } from "../contrat-v2-11";
import { CONTRAT_V2_12_MARKDOWN } from "../contrat-v2-12";
import {
  CONTRAT_V2_13_MARKDOWN,
  CONTRAT_VERSION_2_13,
  OPERATIONS_2_13,
  construireContrat2_13,
} from "../contrat-v2-13";
import { texteDuContrat } from "../contrat-pdf";
import { LIBELLE_ART_4_5_DEPUIS_2_11, texteAcceptation } from "../regles-dossier";

const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const annexe1 = (t: string) => t.slice(t.indexOf("## Annexe 1"), t.indexOf("## Annexe 2"));

describe("le texte 2.13", () => {
  it("empreinte du contrat 2.13 FIGÉE en dur", () => {
    expect(CONTRAT_VERSION_2_13).toBe("2.13");
    expect(sha(CONTRAT_V2_13_MARKDOWN)).toBe(
      "53fc48ee4855ccc117a7034e560f99d6cb5a26a114399e377b6b1c093b56bc61",
    );
  });

  it("23 opérations, chacune présente dans le texte ; aucune marque de relecture", () => {
    expect(OPERATIONS_2_13).toHaveLength(23);
    for (const o of OPERATIONS_2_13) expect(CONTRAT_V2_13_MARKDOWN, o.n).toContain(o.texte);
    expect(CONTRAT_V2_13_MARKDOWN).not.toContain("⟦");
  });

  it("une ancre absente ou en double fait échouer", () => {
    expect(() => construireContrat2_13("rien")).toThrow(/ancre/);
    expect(() =>
      construireContrat2_13(`${CONTRAT_V2_12_MARKDOWN}${CONTRAT_V2_12_MARKDOWN}`),
    ).toThrow(/ancre/);
  });

  it("textes 2.9, 2.11 et 2.12 inchangés", () => {
    expect(sha(CONTRAT_V2_9_MARKDOWN)).toBe(
      "379d3331b5d247ea5f97c129312d3af06c07d848032cab854eca5f291b1f93f7",
    );
    expect(sha(CONTRAT_V2_11_MARKDOWN)).toBe(
      "1b4a6055df99c2a90e6e00115e425aace2e7cf3669345905aa16f29e05a22aa1",
    );
    expect(sha(CONTRAT_V2_12_MARKDOWN)).toBe(
      "b6fa88f9c467a015375eaa90e7f58161651c9023ebe98486b844dbd444802c04",
    );
  });

  it("annexe 1 (grille) identique à la 2.12 : aucun montant de commission changé", () => {
    expect(annexe1(CONTRAT_V2_13_MARKDOWN).length).toBeGreaterThan(100);
    expect(annexe1(CONTRAT_V2_13_MARKDOWN)).toBe(annexe1(CONTRAT_V2_12_MARKDOWN));
  });

  it("la phrase de remboursement de l'article 8.3 bis est celle publiée", () => {
    expect(CONTRAT_V2_13_MARKDOWN).toContain(
      `« ${REGLE_REMBOURSEMENT.phrase} ${REGLE_REMBOURSEMENT.condition} »`,
    );
  });

  it("se remplit sans champ restant ; même case « art. 4.5 » que la 2.11", () => {
    const texte = texteDuContrat(
      {
        identite: "Camille ESSAI",
        denomination: null,
        statutJuridique: "micro_entrepreneur",
        siren: "552100554",
        siret: null,
        siege: "1 rue fictive",
        qualite: "entrepreneur individuel",
        grilleDate: "1 janvier 2027",
      } as unknown as Parameters<typeof texteDuContrat>[0],
      CONTRAT_VERSION_2_13,
      CONTRAT_V2_13_MARKDOWN,
    );
    expect(texte).not.toContain("{{");
    expect(texteAcceptation("art_4_5", "2.13")).toBe(LIBELLE_ART_4_5_DEPUIS_2_11);
  });
});
