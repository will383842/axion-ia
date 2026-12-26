/**
 * Contrat 2.12 = contrat 2.11 avec UN seul paragraphe remplacé (« Garantie »).
 * Contrat : texte validé le 26/12/2026 ; toute modification exige une nouvelle version. Empreinte figée en dur.
 *
 * Mutations qui font rougir : toucher une autre ligne ; toucher l'article 4.5 ; modifier la 2.9 ou la 2.11 ;
 * remplacer sans erreur un paragraphe absent ou en double ; changer un seul caractère du texte 2.12.
 */
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { CONTRAT_V2_11_MARKDOWN } from "../contrat-v2-11";
import {
  CONTRAT_V2_12_MARKDOWN,
  CONTRAT_VERSION_2_12,
  PARAGRAPHE_GARANTIE_2_12,
  construireContrat2_12,
} from "../contrat-v2-12";
import { TEXTE_CONTRAT_2_12_SHA256 } from "../avenant/texte-avenant-2-12";
import { CONTRAT_V2_9_MARKDOWN } from "../contrat-v2-9";
import { GRILLE_DE_LA_VERSION, grilleDeLaCommande } from "../regles";
import { LIBELLE_ART_4_5_DEPUIS_2_11, texteAcceptation } from "../regles-dossier";

const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const DEBUT = "**Garantie.** La Société vend la Journée IA";

const article45 = (t: string) => {
  const debut = t.indexOf("**4.5 — ");
  const fin = t.indexOf("**4.5 bis — ");
  expect(debut).toBeGreaterThan(0);
  expect(fin).toBeGreaterThan(debut);
  return t.slice(debut, fin);
};

describe("le texte 2.12", () => {
  it("exactement une ligne diffère de la 2.11 : le paragraphe « Garantie »", () => {
    const a = CONTRAT_V2_11_MARKDOWN.split("\n");
    const b = CONTRAT_V2_12_MARKDOWN.split("\n");
    expect(b).toHaveLength(a.length);
    const diff = a.flatMap((l, i) => (l === b[i] ? [] : [i]));
    expect(diff).toHaveLength(1);
    expect(a[diff[0]!]!.startsWith(DEBUT)).toBe(true);
    expect(b[diff[0]!]).toBe(PARAGRAPHE_GARANTIE_2_12);
    expect(CONTRAT_VERSION_2_12).toBe("2.12");
  });

  it("article 4.5 identique", () => {
    expect(article45(CONTRAT_V2_12_MARKDOWN)).toBe(article45(CONTRAT_V2_11_MARKDOWN));
  });

  it("paragraphe absent ou en double : erreur", () => {
    expect(() => construireContrat2_12("aucun paragraphe")).toThrow(/Garantie/);
    expect(() => construireContrat2_12(`${DEBUT} a\n${DEBUT} b`)).toThrow(/Garantie/);
    expect(construireContrat2_12(`x\n${DEBUT} a\ny`)).toBe(`x\n${PARAGRAPHE_GARANTIE_2_12}\ny`);
  });

  it("empreinte du contrat 2.12 FIGÉE en dur", () => {
    expect(TEXTE_CONTRAT_2_12_SHA256).toBe(
      "b6fa88f9c467a015375eaa90e7f58161651c9023ebe98486b844dbd444802c04",
    );
    expect(sha(CONTRAT_V2_12_MARKDOWN)).toBe(TEXTE_CONTRAT_2_12_SHA256);
  });

  it("empreintes 2.9 et 2.11 inchangées", () => {
    expect(sha(CONTRAT_V2_9_MARKDOWN)).toBe(
      "379d3331b5d247ea5f97c129312d3af06c07d848032cab854eca5f291b1f93f7",
    );
    expect(sha(CONTRAT_V2_11_MARKDOWN)).toBe(
      "1b4a6055df99c2a90e6e00115e425aace2e7cf3669345905aa16f29e05a22aa1",
    );
  });
});

describe("règles d'un contrat 2.12 = celles de la 2.11", () => {
  const le = new Date("2027-02-01T09:00:00Z");
  const grille = (version: string) =>
    grilleDeLaCommande({
      signature: { version },
      declareeAt: le,
      commandeSigneeAt: le,
      avenant28EffetAt: null,
    });

  it("même grille (v3), donc mêmes montants", () => {
    expect(GRILLE_DE_LA_VERSION["2.12"]).toBe("v3");
    expect(grille("2.12")).toBe(grille("2.11"));
  });

  it("mêmes reprises : case « art. 4.5 » de la 2.11", () => {
    expect(texteAcceptation("art_4_5", "2.12")).toBe(LIBELLE_ART_4_5_DEPUIS_2_11);
  });
});
