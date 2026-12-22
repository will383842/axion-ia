/**
 * C45 : rapport sur les titres du plan 2027. Chaque titre doit porter au moins une réalisation du
 * catalogue (sinon il reste exposé au refus `pas_de_matiere`), et ses ids doivent exister.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TITRES_2027_PRIORITE } from "../titres-2027-donnees";
import { REALISATIONS } from "../../../realisations-concretes/donnees.generated";
import { besoinDepuisSujetPlan365 } from "../../chaine/branchement/adaptateurs";

const connus = new Set(REALISATIONS.map((r) => r.id));

describe("titres 2027 : réalisations du catalogue", () => {
  const avant = process.env.CONTENU_SITUATIONS_V1;
  beforeEach(() => {
    process.env.CONTENU_SITUATIONS_V1 = "true";
  });
  afterEach(() => {
    if (avant === undefined) delete process.env.CONTENU_SITUATIONS_V1;
    else process.env.CONTENU_SITUATIONS_V1 = avant;
  });

  it("aucun id de réalisation inconnu du catalogue", () => {
    const inconnus = TITRES_2027_PRIORITE.flatMap((t) =>
      (t.realisationIds ?? []).filter((id) => !connus.has(id)).map((id) => `${t.id}:${id}`),
    );
    expect(inconnus).toEqual([]);
  });

  it("rapport : titres sans réalisation, et situations non vides pour tous les autres", () => {
    const sans = TITRES_2027_PRIORITE.filter((t) => (t.realisationIds ?? []).length === 0);
    const sansSituations = TITRES_2027_PRIORITE.filter(
      (t) =>
        (t.realisationIds ?? []).length > 0 &&
        !besoinDepuisSujetPlan365(t, "x").strateg.contextePlan?.situations,
    );
    console.warn(
      `[C45] ${TITRES_2027_PRIORITE.length} titres ; sans réalisation : ${sans.length}${
        sans.length > 0 ? ` (${sans.map((t) => t.id).join(", ")})` : ""
      } ; avec ids mais situations vides : ${sansSituations.length}`,
    );
    expect(sansSituations.map((t) => t.id)).toEqual([]);
    // Ces titres restent exposés au refus `pas_de_matiere` : à vider en leur associant une réalisation.
    expect(sans.map((t) => t.id).sort()).toEqual(["C492", "C644", "C714"]);
  });
});
