/**
 * ⛔ Les deux codes d'alerte des e-mails d'argent aux apporteurs sont au catalogue : sans
 * résolution automatique (ils naissent d'un geste, pas du balayage) et avec un guichet. Hors
 * catalogue, `creerOuDedup` recréerait chaque jour une alerte résolue à la main.
 */
import { describe, expect, it } from "vitest";

import { ALERTE_CATALOGUE } from "./catalogue";

describe("codes d'alerte des e-mails d'argent aux apporteurs", () => {
  it.each([
    "apporteur_email_argent_non_parti",
    "apporteur_email_argent_renvoi_abandonne",
    "apporteur_changement_iban_confirme",
    "apporteur_contrat_demande",
    "apporteur_changement_iban_oppose",
    "email_envois_retardes_limite",
  ])("%s : au catalogue, resolutionAuto false, avec un guichet", (code) => {
    expect(ALERTE_CATALOGUE[code]).toBeDefined();
    expect(ALERTE_CATALOGUE[code]?.resolutionAuto).toBe(false);
    expect(ALERTE_CATALOGUE[code]?.guichet).toBeTruthy();
  });
});
