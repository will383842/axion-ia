import { describe, expect, it } from "vitest";
import { garderVocabulaire } from "../textes/vocabulaire";
import { ENTETE_FACULTATIF, TITRE_CARTE_TEXTE } from "../textes/commun";
import { PHRASE_DIAGNOSTIC, PHRASE_SERVICES, PHRASE_STATUT_JE } from "../textes/descriptif";
import { ACCROCHE } from "../textes/accroche";
import { RESEAUX } from "../catalogue-reseaux";
import { CAMILLE, JULIEN } from "./__fixtures__/personnes";
import { kitDe } from "../catalogue-reseaux";

describe("garderVocabulaire", () => {
  it.each([
    ["Axion-IA est là", "sans « .com »"],
    ["un indépendant", "indépendant"],
    ["Indépendante", "indépendant"],
    ["apporteur d'affaires", "apporteur"],
    ["Voici !", "exclamation"],
    ["objectif de 10 clients", "formule interdite"],
  ])("refuse « %s » (%s)", (t) => expect(garderVocabulaire(t).length).toBeGreaterThan(0));

  it("accepte Axion-IA.com, l'adresse courte et la mention", () => {
    expect(
      garderVocabulaire("Collaboratrice Axion-IA.com à Lyon. axion-ia.com/fr/equipe/x"),
    ).toEqual([]);
  });
});

describe("textes fixes du kit", () => {
  const fixes = [
    ENTETE_FACULTATIF,
    TITRE_CARTE_TEXTE,
    PHRASE_DIAGNOSTIC,
    PHRASE_SERVICES,
    PHRASE_STATUT_JE,
    ACCROCHE,
  ];
  it("constantes propres", () => {
    for (const t of fixes) expect(garderVocabulaire(t), t).toEqual([]);
  });
  it("catalogue rendu pour les 2 fixtures : parcours, libellés, avertissements", () => {
    for (const p of [CAMILLE, JULIEN]) {
      for (const r of kitDe(p).reseaux) {
        const textes = [r.nom, r.pourquoi, r.dureeEstimee, r.champLien, ...r.avertissements];
        for (const e of r.etapesAdaptees) textes.push(e.titre, e.texte, e.repereEcran ?? "");
        for (const v of r.visuels) textes.push(v.libelle, v.usage);
        for (const t of textes) expect(garderVocabulaire(t), `${r.cle}: ${t}`).toEqual([]);
      }
    }
    expect(RESEAUX).toHaveLength(5);
  });
});
