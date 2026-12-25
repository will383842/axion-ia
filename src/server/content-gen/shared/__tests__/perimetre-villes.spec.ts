/**
 * Libellé du périmètre d'une campagne : « Une ville » ne doit s'afficher que
 * si UNE seule ville est visée. Le wizard pose toujours scope = "ville" ;
 * c'est `villeScopeMode` qui dit si la campagne vise la file globale ou un
 * choix de villes.
 */
import { describe, expect, it } from "vitest";
import { perimetreCampagneAvecVillesLabelFr } from "../campaign-labels";

describe("perimetreCampagneAvecVillesLabelFr", () => {
  it("file globale sans ville d'ancrage → aucune ville précise", () => {
    expect(
      perimetreCampagneAvecVillesLabelFr({
        scope: "ville",
        villeScopeMode: "global_queue",
        nbVillesChoisies: 0,
        nbVillesAncrees: 0,
      }),
    ).toBe("Aucune ville précise (articles nationaux)");
  });

  it("sous-ensemble de 3 villes → « Villes choisies (3) »", () => {
    expect(
      perimetreCampagneAvecVillesLabelFr({
        scope: "ville",
        villeScopeMode: "custom_subset",
        nbVillesChoisies: 3,
        nbVillesAncrees: 0,
      }),
    ).toBe("Villes choisies (3)");
  });

  it("sous-ensemble d'une seule ville → « Une ville »", () => {
    expect(
      perimetreCampagneAvecVillesLabelFr({
        scope: "ville",
        villeScopeMode: "custom_subset",
        nbVillesChoisies: 1,
        nbVillesAncrees: 0,
      }),
    ).toBe("Une ville");
  });

  it("sous-ensemble vide : repli sur les villes d'ancrage, comme l'orchestrateur", () => {
    expect(
      perimetreCampagneAvecVillesLabelFr({
        scope: "ville",
        villeScopeMode: "custom_subset",
        nbVillesChoisies: 0,
        nbVillesAncrees: 2,
      }),
    ).toBe("Villes choisies (2)");
  });

  it("file globale avec une seule ville d'ancrage (campagne ancienne) → « Une ville »", () => {
    expect(
      perimetreCampagneAvecVillesLabelFr({
        scope: "ville",
        villeScopeMode: "global_queue",
        nbVillesChoisies: 0,
        nbVillesAncrees: 1,
      }),
    ).toBe("Une ville");
  });

  it("un périmètre autre que « ville » garde son libellé", () => {
    expect(
      perimetreCampagneAvecVillesLabelFr({
        scope: "national",
        villeScopeMode: "global_queue",
        nbVillesChoisies: 0,
        nbVillesAncrees: 0,
      }),
    ).toBe("France entière");
  });
});
