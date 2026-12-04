// Les deux interrupteurs qui décident ce que l'apporteur voit dans le menu de son espace
// (« Commissions / Stats / Factures » et « Challenge ») : ABSENT = ÉTEINT, allumé SEULEMENT par la
// valeur exacte « true », relu à chaque appel. Une variable mal posée en production laisse donc
// l'apporteur sans ces pages : ce comportement est voulu, il est verrouillé ici.
import { afterEach, describe, expect, it } from "vitest";

import { challengesEspaceActifs } from "../interrupteur-challenges-espace";
import { mesCommissionsActive } from "../interrupteur-mes-commissions";

const CAS = [
  ["APPORTEUR_MES_COMMISSIONS_ENABLED", mesCommissionsActive],
  ["APPORTEUR_CHALLENGES_ESPACE_ENABLED", challengesEspaceActifs],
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
