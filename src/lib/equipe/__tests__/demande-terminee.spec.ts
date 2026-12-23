/** `demande-terminee.ts` : le même verdict que la carte, y compris sur une ligne partielle. */
import { describe, expect, it } from "vitest";

import { demandeTerminee, type LigneDemandeTerminee } from "../demande-terminee";

const MAINTENANT = new Date("2026-12-15T10:00:00Z");
const HIER = new Date("2026-12-14T10:00:00Z");

describe("demandeTerminee", () => {
  it.each<[string, LigneDemandeTerminee, boolean]>([
    ["ligne vide : en cours", {}, false],
    ["issue « en cours »", { issue: "en_cours" }, false],
    ["issue posée", { issue: "gagnee" }, true],
    ["visio réservée", { calendlyEventId: "evt" }, true],
    ["demande archivée", { relancesMotif: "archivee" }, true],
    ["client joint : rappelé, pas terminé", { rappelAxionIssue: "joint" }, false],
    ["issue de rappel inconnue : ignorée", { rappelAxionIssue: "autre" }, false],
    ["deux relances après un appel", { rappelAxionAt: HIER, relance2At: HIER }, true],
    ["deux relances sans aucun appel", { relance2At: HIER }, false],
    ["régime appel, attribuée", { regime: "appel_v4", appelEtat: "attribuee" }, true],
    ["régime appel, option en cours", { regime: "appel_v4", appelEtat: "option" }, false],
    [
      "régime appel, réservée par un autre apporteur",
      { regime: "appel_v4", repriseMotif: "autre_declaration" },
      true,
    ],
    ["le même motif hors régime appel", { repriseMotif: "autre_declaration" }, false],
  ])("%s", (_nom, ligne, attendu) => {
    expect(demandeTerminee(ligne, MAINTENANT)).toBe(attendu);
  });
});
