/**
 * Signature directe du contrat 2.11 : LA règle qui choisit la version à faire signer, et ce que la version 2.11
 * signée change (ou ne change pas) dans les règles qui lisent la signature.
 *
 * Mutations qui font rougir : rendre 2.11 interrupteur éteint ; faire passer en 2.11 un dossier déjà signé en 2.9 ;
 * redescendre en 2.9 un dossier déjà signé en 2.11 ; retirer « 2.11 » de la grille ; proposer un avenant à un
 * signataire direct 2.11.
 */
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ allume: false }));
vi.mock("../interrupteur-contrat-2-11", async (orig) => ({
  ...(await orig<typeof import("../interrupteur-contrat-2-11")>()),
  contrat2_11Actif: () => h.allume,
}));

import { avenantPourVersion, versionEnVigueur } from "../avenant/cible";
import { estEligibleAvenant } from "../avenant/console";
import { CONTRAT_V2_11_MARKDOWN, CONTRAT_VERSION_2_11 } from "../contrat-v2-11";
import { CONTRAT_V2_12_MARKDOWN, CONTRAT_VERSION_2_12 } from "../contrat-v2-12";
import { CONTRAT_V2_9_MARKDOWN, CONTRAT_VERSION_EN_SERVICE } from "../contrat-v2-9";
import { regleDe } from "../regle-attribution";
import { GRILLE_DE_LA_VERSION, grilleDeLaCommande, versionContratSignee } from "../regles";
import { LIBELLE_ART_4_5_DEPUIS_2_11, texteAcceptation } from "../regles-dossier";
import { choisirVersionASigner, signeEn2_11 } from "../version-a-signer";

describe("la version à faire signer", () => {
  it("éteint : la version en service, sans gabarit, quelle que soit la signature antérieure", () => {
    for (const anterieure of [null, undefined, { version: "2.9" }, { version: "2.11" }, "x"]) {
      expect(choisirVersionASigner({ allume: false, signatureAnterieure: anterieure })).toEqual({
        version: CONTRAT_VERSION_EN_SERVICE,
      });
    }
    expect(CONTRAT_VERSION_EN_SERVICE).toBe("2.9");
  });

  it("allumé, jamais signé : 2.11 et son texte", () => {
    const c = choisirVersionASigner({ allume: true, signatureAnterieure: null });
    expect(c).toEqual({ version: CONTRAT_VERSION_2_11, gabarit: CONTRAT_V2_11_MARKDOWN });
    expect(signeEn2_11(c)).toBe(true);
  });

  it("allumé, dossier déjà signé en 2.9 (renvoyé « à compléter ») : il garde la 2.9", () => {
    for (const v of ["2.9", "2.8", "2.6", "2.10"]) {
      const c = choisirVersionASigner({ allume: true, signatureAnterieure: { version: v } });
      expect(c, v).toEqual({ version: CONTRAT_VERSION_EN_SERVICE });
      expect(signeEn2_11(c)).toBe(false);
    }
  });

  it("allumé, signature antérieure illisible : jamais la 2.11 (on ne change pas un contrat signé)", () => {
    for (const s of [{}, { version: "" }, { version: 2.11 }, [], "2.11"]) {
      expect(choisirVersionASigner({ allume: true, signatureAnterieure: s })).toEqual({
        version: CONTRAT_VERSION_EN_SERVICE,
      });
    }
  });

  it("allumé, déjà signé en 2.11 : reste 2.11 (jamais redescendu)", () => {
    expect(
      choisirVersionASigner({ allume: true, signatureAnterieure: { version: "2.11" } }).version,
    ).toBe("2.11");
  });
});

describe("la version à faire signer, contrat 2.12", () => {
  const V2_11 = { version: CONTRAT_VERSION_2_11, gabarit: CONTRAT_V2_11_MARKDOWN };
  const V2_12 = { version: CONTRAT_VERSION_2_12, gabarit: CONTRAT_V2_12_MARKDOWN };
  const choisir = (signatureAnterieure: unknown, allume2_12: boolean, allume = true) =>
    choisirVersionASigner({ allume, allume2_12, signatureAnterieure });

  it("2.11 éteinte, 2.12 demandée : 2.9", () => {
    for (const s of [null, { version: "2.11" }, { version: "2.12" }]) {
      expect(choisir(s, true, false)).toEqual({ version: CONTRAT_VERSION_EN_SERVICE });
    }
  });

  it("jamais signé, 2.12 éteinte : 2.11", () => {
    expect(choisir(null, false)).toEqual(V2_11);
  });

  it("jamais signé, 2.12 allumée : 2.12", () => {
    expect(choisir(null, true)).toEqual(V2_12);
    expect(signeEn2_11(choisir(null, true))).toBe(true);
  });

  it("signé 2.11 : reste 2.11, même 2.12 allumée", () => {
    expect(choisir({ version: "2.11" }, true)).toEqual(V2_11);
  });

  it("signé 2.12 : reste 2.12, interrupteur 2.12 allumé ou éteint", () => {
    expect(choisir({ version: "2.12" }, true)).toEqual(V2_12);
    expect(choisir({ version: "2.12" }, false)).toEqual(V2_12);
  });

  it("signé 2.10 ou moins, ou illisible : 2.9", () => {
    for (const s of [{ version: "2.10" }, { version: "2.9" }, { version: "2.6" }, {}, "2.12"]) {
      expect(choisir(s, true), JSON.stringify(s)).toEqual({ version: CONTRAT_VERSION_EN_SERVICE });
    }
  });
});

describe("les cases annoncées par le texte 2.11", () => {
  it("la case « art. 4.5 » d'un contrat 2.11 dit « réservation d'un rendez-vous », celle de la 2.9 non", () => {
    expect(texteAcceptation("art_4_5", "2.11")).toBe(LIBELLE_ART_4_5_DEPUIS_2_11);
    expect(texteAcceptation("art_4_5", "2.9")).not.toBe(LIBELLE_ART_4_5_DEPUIS_2_11);
    expect(CONTRAT_V2_11_MARKDOWN).toContain("Validation par la réservation d'un rendez-vous");
  });
});

describe("règles d'un signataire direct 2.11 = celles d'un titulaire de l'avenant n° 2", () => {
  const avenantN2 = [
    {
      statut: "enregistre",
      versionCible: "2.11",
      enregistreAt: new Date("2027-01-05T09:00:00Z"),
      texteContratSha256: "a".repeat(64),
    },
  ];
  const recue = new Date("2027-02-01T09:00:00Z");

  it("grille : l'annexe 1 de la 2.11 est celle de la 2.9, mot pour mot", () => {
    const annexe1 = (t: string) => {
      const debut = t.indexOf("## Annexe 1 —");
      const fin = t.indexOf("## Annexe 1 bis");
      expect(debut).toBeGreaterThan(0);
      expect(fin).toBeGreaterThan(debut);
      return t.slice(debut, fin);
    };
    expect(annexe1(CONTRAT_V2_11_MARKDOWN)).toBe(annexe1(CONTRAT_V2_9_MARKDOWN));
  });

  it("grille : « 2.11 » a la grille v3 (comme 2.9), jamais l'escalade", () => {
    expect(GRILLE_DE_LA_VERSION["2.11"]).toBe("v3");
    expect(
      grilleDeLaCommande({
        signature: { version: "2.11" },
        declareeAt: recue,
        commandeSigneeAt: recue,
        avenant28EffetAt: null,
      }),
    ).toBe(
      grilleDeLaCommande({
        signature: { version: "2.9" },
        declareeAt: recue,
        commandeSigneeAt: recue,
        avenant28EffetAt: null,
      }),
    );
  });

  it("validation : même règle que 2.9 + avenant n° 2, interrupteur allumé ou éteint", () => {
    for (const allume of [true, false]) {
      h.allume = allume;
      for (const reservationSuffit of [true, false]) {
        expect(
          regleDe({ version: "2.11" }, true, null, recue, { reservationSuffit }),
          `${allume}/${reservationSuffit}`,
        ).toBe(regleDe({ version: "2.9" }, true, avenantN2, recue, { reservationSuffit }));
      }
    }
    h.allume = false;
  });

  it("parrainage : la version 2.11 se lit comme une version signée valable", () => {
    expect(versionContratSignee({ version: "2.11" })).toBe("2.11");
  });

  it("jamais éligible à un avenant de plus (n° 1 ou n° 2)", () => {
    for (const allume of [true, false]) {
      expect(avenantPourVersion(versionEnVigueur("2.11", null, recue), allume)).toBeNull();
    }
    expect(
      estEligibleAvenant({
        statut: "signe",
        signeParSocieteAt: recue,
        resilieAt: null,
        siren: "732829320",
        signatureApporteur: { version: "2.11" },
      }),
    ).toBe(false);
  });
});
