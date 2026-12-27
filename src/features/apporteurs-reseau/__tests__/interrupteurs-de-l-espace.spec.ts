// Les deux interrupteurs qui décident ce que l'apporteur voit dans le menu de son espace
// (« Commissions / Stats / Factures » et « Challenge ») : ABSENT = ÉTEINT, allumé SEULEMENT par la
// valeur exacte « true », relu à chaque appel. Une variable mal posée en production laisse donc
// l'apporteur sans ces pages : ce comportement est voulu, il est verrouillé ici.
import { afterEach, describe, expect, it } from "vitest";

import { carteVisiteActive } from "../interrupteur-carte-visite";
import { challengesPrimesActifs } from "../interrupteur-challenges-primes";
import { challengesAnnonceActifs } from "../interrupteur-challenges-annonce";
import { challengesEspaceActifs } from "../interrupteur-challenges-espace";
import { mesCommissionsActive } from "../interrupteur-mes-commissions";
import { supportsFichesActifs } from "../supports/interrupteur";
import { ongletJourneeIaActif } from "../interrupteur-onglet-journee-ia";
import { kitReseauxActif } from "../supports/interrupteur-kit-reseaux";

const CAS = [
  ["APPORTEUR_MES_COMMISSIONS_ENABLED", mesCommissionsActive],
  ["APPORTEUR_CHALLENGES_ESPACE_ENABLED", challengesEspaceActifs],
  ["APPORTEUR_CHALLENGES_ANNONCE_ENABLED", challengesAnnonceActifs],
  ["APPORTEUR_CHALLENGES_PRIMES_ENABLED", challengesPrimesActifs],
  ["APPORTEUR_CARTE_VISITE_ENABLED", carteVisiteActive],
  ["APPORTEUR_SUPPORTS_FICHES_ENABLED", supportsFichesActifs],
  ["APPORTEUR_KIT_RESEAUX_ENABLED", kitReseauxActif],
  ["APPORTEUR_ONGLET_JOURNEE_IA_ENABLED", ongletJourneeIaActif],
] as const;

afterEach(() => {
  for (const [nom] of CAS) delete process.env[nom];
});

describe.each(CAS)("%s", (nom, actif) => {
  it("absent : éteint", () => {
    delete process.env[nom];
    expect(actif()).toBe(false);
  });

  it.each(["TRUE", "True", "1", "yes", " true", "true ", "false", ""])(
    "valeur « %s » : éteint (seule la valeur exacte « true » allume)",
    (valeur) => {
      process.env[nom] = valeur;
      expect(actif()).toBe(false);
    },
  );

  it("« true » : allumé, et relu à chaque appel (jamais figé à l'import)", () => {
    process.env[nom] = "true";
    expect(actif()).toBe(true);
    process.env[nom] = "false";
    expect(actif()).toBe(false);
  });
});
