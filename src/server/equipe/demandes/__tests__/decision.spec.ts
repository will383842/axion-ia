/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { decisionInformation, type EntreeDecision } from "../decision";

const SIRET = "73282932000074";
const BASE: EntreeDecision = {
  interrupteurInformer: true,
  reglage: "active",
  accordV2: true,
  opposeCollaborateur: false,
  siret: SIRET,
  entrepriseLibre: true,
};
const avec = (sur: Partial<EntreeDecision>): EntreeDecision => ({ ...BASE, ...sur });

describe("decisionInformation [E2]", () => {
  it("1. tout est réuni, entreprise libre : avec coordonnées", () => {
    expect(decisionInformation(BASE)).toEqual({ motif: "avec_coordonnees", avecCoordonnees: true });
  });
  it("2. interrupteur éteint : non envoyé (interrupteur)", () => {
    expect(decisionInformation(avec({ interrupteurInformer: false }))).toEqual({
      motif: "non_envoye_interrupteur",
      avecCoordonnees: false,
    });
  });
  it("3. pause : non envoyé (pause)", () => {
    expect(decisionInformation(avec({ reglage: "pause" }))).toEqual({
      motif: "non_envoye_pause",
      avecCoordonnees: false,
    });
  });
  it("4. accord v2 absent : non envoyé (accord manquant)", () => {
    expect(decisionInformation(avec({ accordV2: false }))).toEqual({
      motif: "non_envoye_accord_manquant",
      avecCoordonnees: false,
    });
  });
  it("5. opposition : non envoyé (opposition)", () => {
    expect(decisionInformation(avec({ opposeCollaborateur: true }))).toEqual({
      motif: "non_envoye_opposition",
      avecCoordonnees: false,
    });
  });
  it("6. pas de SIRET : sans coordonnées (sans SIRET)", () => {
    expect(decisionInformation(avec({ siret: null }))).toEqual({
      motif: "sans_coordonnees_sans_siret",
      avecCoordonnees: false,
    });
  });
  it("7. entreprise déjà suivie : sans coordonnées (déjà suivie)", () => {
    expect(decisionInformation(avec({ entrepriseLibre: false }))).toEqual({
      motif: "sans_coordonnees_deja_suivie",
      avecCoordonnees: false,
    });
  });
  it("8. contrôle impossible (null) : sans coordonnées, dans le doute", () => {
    expect(decisionInformation(avec({ entrepriseLibre: null }))).toEqual({
      motif: "sans_coordonnees_deja_suivie",
      avecCoordonnees: false,
    });
  });
  it("ordre : l'interrupteur l'emporte sur tout, la pause sur l'accord, l'accord sur l'opposition", () => {
    const tout = avec({
      interrupteurInformer: false,
      reglage: "pause",
      accordV2: false,
      opposeCollaborateur: true,
      siret: null,
      entrepriseLibre: null,
    });
    expect(decisionInformation(tout).motif).toBe("non_envoye_interrupteur");
    expect(decisionInformation({ ...tout, interrupteurInformer: true }).motif).toBe(
      "non_envoye_pause",
    );
    expect(
      decisionInformation({ ...tout, interrupteurInformer: true, reglage: "active" }).motif,
    ).toBe("non_envoye_accord_manquant");
    expect(
      decisionInformation({
        ...tout,
        interrupteurInformer: true,
        reglage: "active",
        accordV2: true,
      }).motif,
    ).toBe("non_envoye_opposition");
  });
  it("dossier plus actif ou entreprise du collaborateur : rien n'est transmis, quel que soit le reste", () => {
    expect(decisionInformation(avec({ dossierActif: false }))).toEqual({
      motif: "non_envoye_dossier_inactif",
      avecCoordonnees: false,
    });
    expect(decisionInformation(avec({ dossierActif: true, memeEntreprise: true }))).toEqual({
      motif: "non_envoye_meme_entreprise",
      avecCoordonnees: false,
    });
    // Sans SIRET, ou entreprise déjà suivie : le contrôle passe avant.
    expect(decisionInformation(avec({ siret: null, dossierActif: false })).motif).toBe(
      "non_envoye_dossier_inactif",
    );
    expect(decisionInformation(avec({ entrepriseLibre: false, memeEntreprise: true })).motif).toBe(
      "non_envoye_meme_entreprise",
    );
    // Le dossier plus actif l'emporte ; l'interrupteur et la page provisoire restent premiers.
    expect(decisionInformation(avec({ dossierActif: false, memeEntreprise: true })).motif).toBe(
      "non_envoye_dossier_inactif",
    );
    expect(
      decisionInformation(avec({ interrupteurInformer: false, dossierActif: false })).motif,
    ).toBe("non_envoye_interrupteur");
    expect(decisionInformation(avec({ pageProvisoire: true, memeEntreprise: true })).motif).toBe(
      "non_envoye_page_provisoire",
    );
    // Contrôles passés : rien ne change.
    expect(decisionInformation(avec({ dossierActif: true, memeEntreprise: false }))).toEqual({
      motif: "avec_coordonnees",
      avecCoordonnees: true,
    });
  });
  it("lecture du dossier en échec : échec fermé (non_envoye_erreur), jamais de coordonnées", () => {
    for (const sur of [
      { dossierActif: null },
      { memeEntreprise: null },
      { dossierActif: true, memeEntreprise: null },
      { dossierActif: null, memeEntreprise: false },
    ] satisfies Partial<EntreeDecision>[]) {
      expect(decisionInformation(avec(sur))).toEqual({
        motif: "non_envoye_erreur",
        avecCoordonnees: false,
      });
    }
  });
  it("sans contrôle du dossier (entrées absentes), ne produit jamais non_envoye_erreur", () => {
    for (const interrupteurInformer of [true, false])
      for (const reglage of ["active", "pause"] as const)
        for (const accordV2 of [true, false])
          for (const opposeCollaborateur of [true, false])
            for (const siret of [null, SIRET])
              for (const entrepriseLibre of [true, false, null])
                expect(
                  decisionInformation({
                    interrupteurInformer,
                    reglage,
                    accordV2,
                    opposeCollaborateur,
                    siret,
                    entrepriseLibre,
                  }).motif,
                ).not.toBe("non_envoye_erreur");
  });
});
