// Correctif E2 point 5 : les noms de champs cités dans les erreurs sont ceux affichés à l'écran (libellé de la question).
import { describe, expect, it } from "vitest";

import {
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
} from "@/lib/equipe/donnees/questionnaires";

import { TEXTES_MA_PAGE_V2 as T } from "./textes-v2";

const libelle = (id: string) =>
  [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2].find((q) => q.id === id)!.libelle;

describe("textes d'erreur v2 : noms de champs affichés à l'écran", () => {
  it("chemin_ia et pourquoi_axion citent le libellé exact de la question", () => {
    expect(T.erreurs["chemin_ia"]).toContain(`« ${libelle("chemin_ia")} »`);
    expect(T.erreurs["pourquoi_axion"]).toContain(`« ${libelle("pourquoi_axion")} »`);
  });
  it("la présentation et l'étape citent le début ou la totalité du libellé affiché", () => {
    expect(T.erreurs["presentation"]).toContain(`« ${libelle("presentation")} »`);
    expect(T.erreurs["etape_courte"]).toContain(`« ${libelle("etape_1_texte")} »`);
  });
  it("le nom court d'un champ à longueur minimale commence par son libellé affiché", () => {
    for (const id of ["presentation", "chemin_ia", "pourquoi_axion"])
      expect(libelle(id).startsWith(T.nomsChamps[id]!)).toBe(true);
  });
});
