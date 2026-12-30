// IMP-42 : le registre des interrupteurs est complet et sûr (tout éteint par défaut, risques nommés).
import { describe, expect, it } from "vitest";

import { CLES_EQUIPE, LIBELLES_INTERRUPTEURS } from "@/server/equipe/interrupteurs";
import { lireAutresReglages, lireVariables } from "../interrupteurs-lecture";
import { RISQUES_EQUIPE, VARIABLES_APPORTEUR } from "../interrupteurs-registre";

describe("registre des interrupteurs", () => {
  it("chaque clé equipe.* a un libellé et une phrase « ce que ça change »", () => {
    for (const cle of Object.values(CLES_EQUIPE)) {
      expect(LIBELLES_INTERRUPTEURS[cle].nom.length).toBeGreaterThan(3);
      expect(LIBELLES_INTERRUPTEURS[cle].allume.length).toBeGreaterThan(3);
    }
  });

  it("aucun libellé n'expose un code interne (#1..#18, W26, G1, G6, PUB-1b, A5, §3, 503)", () => {
    const CODES = /#\d+|\bW\d+\b|\bG\d+\b|\bPUB-\w+|\bA5\b|§|\b503\b/;
    for (const [cle, l] of Object.entries(LIBELLES_INTERRUPTEURS)) {
      for (const texte of [l.nom, l.allume, l.eteint]) {
        expect(texte, `${cle} : « ${texte} »`).not.toMatch(CODES);
      }
    }
  });

  it("les clés sensibles existent dans la liste fermée", () => {
    const toutes = new Set<string>(Object.values(CLES_EQUIPE));
    for (const cle of Object.keys(RISQUES_EQUIPE)) expect(toutes.has(cle)).toBe(true);
    expect(RISQUES_EQUIPE["equipe.affectation_forcee"]).toBe("argent");
    expect(RISQUES_EQUIPE["equipe.invitation_groupee"]).toBe("envois");
  });

  it("l'écran « À appeler maintenant » a son interrupteur, rangé avec les demandes", () => {
    expect(CLES_EQUIPE.consoleAppels).toBe("equipe.console_appels");
    expect(LIBELLES_INTERRUPTEURS["equipe.console_appels"].eteint).toContain("sans aucune requête");
  });

  it("l'annonce d'un challenge est lue par le site et par le worker", () => {
    const v = VARIABLES_APPORTEUR.find((x) => x.nom === "APPORTEUR_CHALLENGES_ANNONCE_ENABLED");
    expect(v?.conteneur).toBe("site-et-worker");
  });

  it("variable absente ou autre que « true » exact = éteinte", () => {
    const vide = lireVariables({});
    expect(vide.every((v) => !v.actif)).toBe(true);
    const env = { APPORTEUR_ESPACE_V10_ENABLED: "TRUE", APPORTEUR_KIT_RESEAUX_ENABLED: "true" };
    const l = lireVariables(env);
    expect(l.find((v) => v.nom === "APPORTEUR_ESPACE_V10_ENABLED")?.actif).toBe(false);
    expect(l.find((v) => v.nom === "APPORTEUR_KIT_RESEAUX_ENABLED")?.actif).toBe(true);
  });

  it("les variables touchant l'argent ou les envois sont marquées", () => {
    const risque = (n: string) => VARIABLES_APPORTEUR.find((v) => v.nom === n)?.risque;
    expect(risque("APPORTEUR_CHALLENGES_PRIMES_ENABLED")).toBe("argent");
    expect(risque("APPORTEUR_CHANGEMENT_IBAN_ENABLED")).toBe("argent");
    expect(risque("APPORTEUR_CHALLENGES_ANNONCE_ENABLED")).toBe("envois");
  });
});

describe("réglages montrés sans valeur", () => {
  it("« posé » ou « absent », et « true » exact pour un interrupteur", () => {
    const l = lireAutresReglages({
      APPORTEUR_VERIFIER_PLAFOND: "15",
      CRM_SYNC_ENABLED: "1",
    });
    expect(l.find((r) => r.nom === "APPORTEUR_VERIFIER_PLAFOND")?.pose).toBe(true);
    expect(l.find((r) => r.nom === "CRM_SYNC_ENABLED")?.pose).toBe(false);
    expect(JSON.stringify(l)).not.toContain("15");
  });

  it("les réglages lus aussi par le worker le disent", () => {
    for (const nom of ["CARNET_ENABLED", "CARTE_VISITE_ENABLED", "COMPLETER_ENABLED"]) {
      const v = VARIABLES_APPORTEUR.find((x) => x.nom === `APPORTEUR_${nom}`);
      expect(v?.conteneur).toBe("site-et-worker");
    }
  });
});
