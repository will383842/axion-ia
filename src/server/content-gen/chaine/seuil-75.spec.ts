/**
 * Seuil de publication à 75 : la note seule ne rachète jamais un défaut grave.
 * La porte réelle (verdict, réglages par défaut) puis la règle unique `publicationAutorisee`.
 */
import { describe, expect, it } from "vitest";
import { contenuValide, contexteValide } from "../porte-qualite/__tests__/fixtures";
import { decider } from "../porte-qualite/decision-unique";
import { evaluerPorte } from "../porte-qualite/porte";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import { publicationAutorisee, type ResultatCritere, type SortiePorte } from "./contrat-porte";

const porte = (note: number, titre?: string) =>
  evaluerPorte(
    contenuValide(titre ? { titre } : {}),
    contexteValide({ penalites: { avertissements: 100 - note } }),
  );

/** Sortie complète du contrat : tous les bloquants « ok », sauf `enDefaut`. */
function sortie(note: number, enDefaut?: ResultatCritere["id"]): SortiePorte {
  return {
    versionPorte: "v1",
    verdict: "publiable",
    note,
    criteres: CRITERES_BLOQUANTS.map((id) => ({
      id,
      etat: id === enDefaut ? "echec" : "ok",
      preuve: "",
      raison: "",
    })),
  };
}
const autorisee = (s: SortiePorte) => publicationAutorisee({ etat: "ok", sortie: s });

describe("seuil de publication à 75", () => {
  it("note 80 avec un défaut grave : refusé", () => {
    const v = porte(80, "IA certifiée Qualiopi");
    expect(v.note).toBe(80);
    expect(v.verdict).toBe("bloque");
    expect(decider(v).bloque).toBe(true);
    // Critère dur (B01) comme dérogeable (B05) : la note ne change rien.
    expect(autorisee(sortie(80, "B01"))).toBe(false);
    expect(autorisee(sortie(80, "B05"))).toBe(false);
  });

  it("note 76 sans défaut grave : accepté", () => {
    const v = porte(76);
    expect(v.verdict).toBe("publiable");
    expect(decider(v).bloque).toBe(false);
    expect(autorisee(sortie(76))).toBe(true);
  });

  it("note 74 : non accepté", () => {
    const v = porte(74);
    expect(v.verdict).toBe("a_corriger");
    expect(decider(v).bloque).toBe(true);
    expect(autorisee(sortie(74))).toBe(false);
  });
});
