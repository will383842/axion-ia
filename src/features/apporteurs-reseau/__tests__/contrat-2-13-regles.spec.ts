/**
 * Version 2.13, réglage éteint par défaut : ce qu'elle change (cible, signature) et ce qu'elle ne change PAS (grille,
 * règle d'attribution, bascule, option d'appel). Une version inconnue échoue au lieu de passer pour la 2.8.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", async (orig) => ({
  ...(await orig<object>()),
  contrat2_11Actif: (env: Record<string, string | undefined> = process.env) =>
    env.APPORTEURS_CONTRAT_2_11 === "true",
}));

import { cleAvenantApporteur } from "../avenant/acceptation-regles";
import {
  AVENANT_N1,
  AVENANT_N2,
  AVENANT_N4,
  avenantPourVersion,
  numeroAvenantDe,
} from "../avenant/cible";
import { NUMERO_PAR_VERSION_CIBLE, cleContratAvenant, nomsDesPieces } from "../avenant/noms-pieces";
import { texteContratCible } from "../avenant/pieces";
import { resumeCeQuiChange } from "../avenant/resume-changements";
import { versionContratPourAvenantAppel } from "../avenant-page/texte-option-appel";
import { CONTRAT_V2_13_MARKDOWN } from "../contrat-v2-13";
import { contrat2_13Actif } from "../interrupteur-contrat-2-13";
import { basculeVersRendezVous, regleDe, sansAvenantGarantie } from "../regle-attribution";
import { GRILLE_DE_LA_VERSION, grilleDeLaCommande } from "../regles";
import { choisirVersionASigner } from "../version-a-signer";

const enregistre = (versionCible: string, jour = "2027-02-01") => ({
  statut: "enregistre",
  versionCible,
  enregistreAt: new Date(`${jour}T09:00:00Z`),
  texteContratSha256: "a".repeat(64),
});
const AVANT = new Date("2027-01-10T09:00:00Z");
const APRES = new Date("2027-03-01T09:00:00Z");

afterEach(() => vi.unstubAllEnvs());

describe("le réglage APPORTEURS_CONTRAT_2_13", () => {
  it("éteint par défaut ; exige la valeur exacte et le contrat 2.11", () => {
    expect(contrat2_13Actif({})).toBe(false);
    expect(contrat2_13Actif({ APPORTEURS_CONTRAT_2_13: "true" })).toBe(false);
    const complet = {
      APPORTEURS_CONTRAT_2_13: "true",
      APPORTEURS_CONTRAT_2_11: "true",
      APPORTEUR_VERSEMENT_MENSUEL_ENABLED: "true",
    };
    expect(contrat2_13Actif(complet)).toBe(true);
    expect(contrat2_13Actif({ ...complet, APPORTEURS_CONTRAT_2_13: "1" })).toBe(false);
    expect(contrat2_13Actif({ ...complet, APPORTEURS_CONTRAT_2_11: "false" })).toBe(false);
  });

  // La 2.13 promet le versement du 10 du mois : sans lui, l'espace dirait 30 jours à qui signe « le 10 ».
  it.each([undefined, "", "false", "1", "TRUE"])(
    "impossible sans le versement mensuel (%s)",
    (valeur) => {
      expect(
        contrat2_13Actif({
          APPORTEURS_CONTRAT_2_13: "true",
          APPORTEURS_CONTRAT_2_11: "true",
          APPORTEUR_VERSEMENT_MENSUEL_ENABLED: valeur,
        }),
      ).toBe(false);
    },
  );

  it("éteint : aucune cible ni signature en 2.13", () => {
    expect(avenantPourVersion("2.9", true)).toBe(AVENANT_N2);
    expect(avenantPourVersion("2.6", true)).toBe(AVENANT_N1);
    expect(choisirVersionASigner({ allume: true, signatureAnterieure: null }).version).toBe("2.11");
  });
});

describe("allumé", () => {
  it("avenant n° 4 pour 2.6, 2.8, 2.9 et 2.11 ; n° 1 avant ; rien pour 2.10, 2.12, 2.13", () => {
    for (const v of ["2.6", "2.8", "2.9", "2.11"])
      expect(avenantPourVersion(v, true, false, true), v).toBe(AVENANT_N4);
    expect(avenantPourVersion("2.5", true, false, true)).toBe(AVENANT_N1);
    for (const v of ["2.10", "2.12", "2.13"])
      expect(avenantPourVersion(v, true, true, true), v).toBeNull();
    expect(numeroAvenantDe("2.13")).toBe(4);
  });

  it("qui n'a jamais signé reçoit la 2.13 ; un contrat signé garde sa version", () => {
    const choisir = (signatureAnterieure: unknown, allume2_13 = true) =>
      choisirVersionASigner({ allume: true, allume2_13, signatureAnterieure });
    expect(choisir(null)).toEqual({ version: "2.13", gabarit: CONTRAT_V2_13_MARKDOWN });
    expect(choisir({ version: "2.11" }).version).toBe("2.11");
    expect(choisir({ version: "2.13" }, false).version).toBe("2.13");
  });
});

describe("mêmes règles avant et après l'avenant", () => {
  it.each(["2.9", "2.11"])("signataire %s : même grille", (version) => {
    const grille = (avenant28EffetAt: Date | null) =>
      grilleDeLaCommande({
        signature: { version },
        declareeAt: APRES,
        commandeSigneeAt: APRES,
        avenant28EffetAt,
      });
    expect(grille(AVANT)).toBe(grille(null));
    expect(GRILLE_DE_LA_VERSION["2.13"]).toBe(GRILLE_DE_LA_VERSION[version]);
  });

  it("signataire 2.11 : même règle d'attribution ; signataire 2.9 : celle de la 2.11 après l'effet", () => {
    const options = { reservationSuffit: true };
    const avenants = [enregistre("2.13")];
    const regle = (version: string, a: unknown, le: Date) =>
      regleDe({ version }, true, a, le, options);
    expect(regle("2.11", avenants, APRES)).toBe(regle("2.11", [], APRES));
    expect(regle("2.9", avenants, AVANT)).toBe("rendez_vous");
    expect(regle("2.9", avenants, APRES)).toBe(regle("2.9", [enregistre("2.11")], APRES));
    expect(regle("2.6", avenants, AVANT)).toBeNull();
  });

  it("contrat 2.6 passé par l'avenant n° 4 : les présentations en attente ne basculent pas", () => {
    const avenant = sansAvenantGarantie([enregistre("2.13")]);
    expect(avenant).toEqual([]);
    expect(
      basculeVersRendezVous({
        statut: "reservee",
        recueAt: AVANT,
        apporteur: { statut: "signe", signature: { version: "2.6" }, avenant },
        silenceAtteint: false,
        aUneLigne: false,
        rebond: false,
        actif: true,
        maintenant: APRES,
      }),
    ).toEqual({ bascule: false, motif: "version" });
  });

  it("l'option d'appel reste proposée et valable", () => {
    for (const signee of ["2.6", "2.9", "2.11"])
      expect(
        versionContratPourAvenantAppel({ version: signee }, [enregistre("2.13")], APRES),
        signee,
      ).toBe("2.13");
    expect(versionContratPourAvenantAppel({ version: "2.13" }, [], APRES)).toBe("2.13");
  });
});

describe("pièces et titres : jamais « 2.8 » par défaut", () => {
  it("chaque version cible a ses noms, sa clé, son texte et son résumé", () => {
    const versions = Object.keys(NUMERO_PAR_VERSION_CIBLE);
    expect(new Set(versions.map((v) => nomsDesPieces(v).preuve)).size).toBe(versions.length);
    for (const v of versions) {
      expect(cleContratAvenant("id", "b".repeat(64), v), v).toContain(`contrat-${v}-`);
      expect(cleAvenantApporteur("id", "b".repeat(64), APRES, v), v).toContain(`avenant-${v}-`);
      expect(resumeCeQuiChange(v), v).not.toBeNull();
    }
    expect(texteContratCible("2.13")).toBe(CONTRAT_V2_13_MARKDOWN);
  });

  it("version inconnue : erreur", () => {
    expect(() => nomsDesPieces("2.14")).toThrow(/inconnue/);
    expect(() => cleContratAvenant("id", "b".repeat(64), "2.14")).toThrow(/inconnue/);
    expect(() => cleAvenantApporteur("id", "b".repeat(64), APRES, "2.14")).toThrow(/inconnue/);
    expect(() => texteContratCible("2.14")).toThrow(/inconnue/);
  });
});
