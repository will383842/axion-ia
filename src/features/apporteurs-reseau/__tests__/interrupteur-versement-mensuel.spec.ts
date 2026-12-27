import { afterEach, describe, expect, it, vi } from "vitest";

import { VARIABLES_APPORTEUR } from "../console/interrupteurs-registre";
import { versementMensuelActif } from "../interrupteur-versement-mensuel";

const NOM = "APPORTEUR_VERSEMENT_MENSUEL_ENABLED";

describe("interrupteur du versement mensuel", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, "", "1", "TRUE", " true", "false"])("« %s » : éteint", (valeur) => {
    vi.stubEnv(NOM, valeur);
    expect(versementMensuelActif()).toBe(false);
  });

  it("seul « true » allume", () => {
    vi.stubEnv(NOM, "true");
    expect(versementMensuelActif()).toBe(true);
  });

  it("l'écran « Interrupteurs » l'annonce comme touchant l'argent, site et worker", () => {
    const v = VARIABLES_APPORTEUR.find((x) => x.nom === NOM);
    expect(v?.risque).toBe("argent");
    expect(v?.conteneur).toBe("site-et-worker");
  });
});
