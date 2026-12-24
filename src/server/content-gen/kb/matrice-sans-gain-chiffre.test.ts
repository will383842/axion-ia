// @vitest-environment node
/**
 * La matrice métier nourrit les rédacteurs automatiques et les pages /secteurs : aucun gain chiffré
 * sans source ne doit y revenir (ni pourcentage, ni durée promise, ni retour sur investissement).
 * Les scénarios « avant » décrivent le problème et restent hors de ce contrôle, sauf les pourcentages.
 */
import { describe, expect, it } from "vitest";
import { SECTOR_PAIN_MATRIX } from "./sector-pain-matrix";

const PARTOUT =
  /\d\s*%|ROI (?:visible|immédiat|en |sur |calculé)|= ROI|rembourse|rentabilise|rentabilisé|couvre(?:nt)? (?:largement|l['’]investissement)|d(?:è|e)s le lendemain|vaut bien plus|ETP (?:d['’]accueil )?libéré|vrai(?:e?s)? (?:cas|documents?|tâches?|chiffres|données|réponses|OF)(?![\p{L}])/iu;

/** Une durée ou une quantité donnée comme résultat (hors format de l'offre : « 1h de coaching », « 24h/24 »). */
const RESULTAT_CHIFFRE =
  /\d+\s*(?:secondes?|minutes?|jours?|k€|ETP)(?![\p{L}])|(?<!En )(?<!\d)\d+\s*(?:h(?!\/24)|heures?)(?![\p{L}])|vendredis après-midi/iu;

describe("matrice métier : aucun gain chiffré sans source", () => {
  it.each(SECTOR_PAIN_MATRIX.map((e) => [`${e.secteur}/${e.verticale}`, e] as const))(
    "%s",
    (_nom, e) => {
      const { taches: _taches, ...textes } = e;
      expect(JSON.stringify(textes)).not.toMatch(PARTOUT);
      for (const texte of [
        e.benefitMeasured,
        e.afterScenario,
        e.objectionReply ?? "",
        e.typicalBudgetSignal,
      ]) {
        expect(texte).not.toMatch(RESULTAT_CHIFFRE);
      }
    },
  );
});
