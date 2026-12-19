// @vitest-environment node

/**
 * Verrou — l'état des comptes rendus IA ne s'allume que par la valeur EXACTE
 * `active` de `COMPTES_RENDUS_VISIO_ETAT` (V1, décision de Will).
 *
 * Éteint par défaut : variable absente, vide, `oui`, `true`, `ACTIVE`, ` active`
 * → `pending_activation`. Contre-témoins : rien, « oui », « true ».
 */

import { describe, expect, it } from "vitest";

import { lireEtatComptesRendus } from "@/server/visio/visio-annonce";
import { modeEffectif } from "../ouverture";

describe("seule la valeur exacte « active » allume les comptes rendus", () => {
  it("🔑 « active » donne active, et ouvre", () => {
    const etat = lireEtatComptesRendus({ COMPTES_RENDUS_VISIO_ETAT: "active" });
    expect(etat).toBe("active");
    expect(modeEffectif("ouvert", etat === "active").mode).toBe("ouvert");
  });

  it.each([
    ["rien (variable absente)", {}],
    ["undefined", { COMPTES_RENDUS_VISIO_ETAT: undefined }],
    ["vide", { COMPTES_RENDUS_VISIO_ETAT: "" }],
    ["« oui »", { COMPTES_RENDUS_VISIO_ETAT: "oui" }],
    ["« true »", { COMPTES_RENDUS_VISIO_ETAT: "true" }],
    ["« ACTIVE »", { COMPTES_RENDUS_VISIO_ETAT: "ACTIVE" }],
    ["« active » avec espace", { COMPTES_RENDUS_VISIO_ETAT: " active" }],
    ["« pending_activation »", { COMPTES_RENDUS_VISIO_ETAT: "pending_activation" }],
  ])("🔴 contre-témoin : %s reste éteint (ouvert retombe sur pilote)", (_nom, env) => {
    const etat = lireEtatComptesRendus(env);
    expect(etat).toBe("pending_activation");
    expect(modeEffectif("ouvert", etat === "active").mode).toBe("pilote");
  });
});
