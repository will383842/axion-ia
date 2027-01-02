/**
 * Contrat 2.13 = contrat 2.12 avec les 36 opérations de l'avenant n° 4 (11 pour le versement mensuel).
 * Contrat : texte validé le 27/12/2026, corrigé le 31/12/2026 avant toute proposition et toute signature ; dès la première, toute
 * modification exige une nouvelle version. Empreinte figée en dur.
 *
 * Mutations qui font rougir : changer un caractère d'un texte inséré ; retirer une opération ; modifier un texte
 * de la 2.8 à la 2.12 ; laisser une marque de relecture ; laisser une ancre absente sans erreur.
 */
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";

import { TEXTE_AVENANT_2_8 } from "../avenant/texte-avenant-2-8";
import { TEXTE_AVENANT_2_11 } from "../avenant/texte-avenant-2-11";
import { TEXTE_AVENANT_2_12 } from "../avenant/texte-avenant-2-12";
import { CONTRAT_V2_MARKDOWN } from "../contrat-v2";
import { CONTRAT_V2_9_MARKDOWN, CONTRAT_V2_10_MARKDOWN } from "../contrat-v2-9";
import { CONTRAT_V2_11_MARKDOWN } from "../contrat-v2-11";
import { CONTRAT_V2_12_MARKDOWN } from "../contrat-v2-12";
import {
  CONTRAT_V2_13_MARKDOWN,
  CONTRAT_VERSION_2_13,
  OPERATIONS_2_13,
  construireContrat2_13,
  LIGNE_FORMATION_LONGUE_2_13,
} from "../contrat-v2-13";
import { texteDuContrat } from "../contrat-pdf";
import { LIBELLE_ART_4_5_DEPUIS_2_11, texteAcceptation } from "../regles-dossier";

const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const annexe1 = (t: string) => t.slice(t.indexOf("## Annexe 1"), t.indexOf("## Annexe 2"));

describe("le texte 2.13", () => {
  it("empreinte du contrat 2.13 FIGÉE en dur", () => {
    expect(CONTRAT_VERSION_2_13).toBe("2.13");
    expect(sha(CONTRAT_V2_13_MARKDOWN)).toBe(
      "d6747a5c465372dcb447492b40ecd7979f1c63e8896444a299b412336524c632",
    );
  });

  it("36 opérations, chacune présente dans le texte ; aucune marque de relecture", () => {
    expect(OPERATIONS_2_13).toHaveLength(36);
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

  it("textes 2.8 et 2.10, avenants n° 1, 2 et 3 inchangés", () => {
    expect(
      [
        CONTRAT_V2_MARKDOWN,
        CONTRAT_V2_10_MARKDOWN,
        TEXTE_AVENANT_2_8,
        TEXTE_AVENANT_2_11,
        TEXTE_AVENANT_2_12,
      ].map(sha),
    ).toEqual([
      "d8884a8145c20fefe432dfffe860d0b7016a118800b126ade4623755b889663c",
      "413164efed0b8a8c30b89c1079062dc008635053145792b27d4965f850e4f464",
      "4c95404ca561be1a190680cf26b5c6b2bde16656c3b702defa8e020254febd14",
      "8865bc88de803a6180e704ff87027dacb478bda4bf60efe50e8cf9bbb5cbddb7",
      "a2aaf599e243f7e6edf53d9b8959234671e4d0c57fcd0342616e8f4171481192",
    ]);
  });

  it("versement mensuel : plus aucun ancien délai, une seule échéance, le 10 du mois qui suit", () => {
    const texte = CONTRAT_V2_13_MARKDOWN.replace(/\s+/g, " ");
    expect(texte).not.toMatch(
      /35 jours|deux jours ouvrés|au plus tard 30 jours|trentième jour|échéance de trente jours|trente jours de la réception de la facture/,
    );
    expect(texte).toContain(
      "**La date d'échéance de chaque autofacture est le 10 du mois qui suit le mois de l'encaissement intégral (article 5.1)",
    );
    expect(texte).toContain(
      "concernent la même autofacture, la plus tardive des échéances ainsi obtenues s'applique.",
    );
    // Les sommes encaissées avant le mois qui suit la prise d'effet gardent leur échéance.
    expect(texte).toContain("Les sommes encaissées avant ce jour gardent leur échéance.");
  });

  it("annexe 1 (grille) identique à la 2.12 : aucun montant de commission changé", () => {
    expect(annexe1(CONTRAT_V2_13_MARKDOWN).length).toBeGreaterThan(100);
    // Une seule ligne de plus qu'en 2.12 : « 3 jours ou plus » (audit d'argent n° 5).
    expect(annexe1(CONTRAT_V2_13_MARKDOWN).replace(`\n${LIGNE_FORMATION_LONGUE_2_13}`, "")).toBe(
      annexe1(CONTRAT_V2_12_MARKDOWN),
    );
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
