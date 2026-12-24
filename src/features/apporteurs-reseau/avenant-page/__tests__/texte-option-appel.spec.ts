/** Avenant « option d'appel » : texte figé, remplissage, cases, versions admises, transitions. */
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  CASES_AVENANT_APPEL,
  EMPREINTE_MODELE_AVENANT_APPEL,
  TEXTE_AVENANT_APPEL_V1,
  VERSION_AVENANT_APPEL,
  remplirAcceptationAppel,
  remplirPropositionAppel,
  resumeDesChangementsAppel,
  sha256TexteAppel,
  texteLisibleAppel,
  versionContratPourAvenantAppel,
  type PartiesAvenantAppel,
} from "../texte-option-appel";
import { transitionAutoriseePage } from "../depot";
import { VERSION_AVENANT_PAGE } from "../texte";

const PARTIES: PartiesAvenantAppel = {
  societeIdentite: "société par actions simplifiée",
  apporteurPartie: "Camille ESSAI",
  apporteurStatut: "Entrepreneur individuel (hors micro)",
  apporteurSiren: "123 456 782",
  apporteurEtablissement: "dont le siège est 1 rue de l'Essai, 69000 Lyon",
  apporteurRepresentant: ", agissant en son nom propre",
  versionSignee: "2.9",
  dateContresignature: "1 décembre 2026",
  contratSigneSha256: "a".repeat(64),
};

describe("modèle figé", () => {
  it("garde son empreinte : aucune modification du texte validé", () => {
    const h = createHash("sha256").update(TEXTE_AVENANT_APPEL_V1, "utf8").digest("hex");
    expect(h).toBe("0793caea8fd6e737f186f817ceea9602ca240be61ea7d33591711fc2387e2a43");
    expect(EMPREINTE_MODELE_AVENANT_APPEL).toBe(h);
  });

  it("porte sa version et les douze champs attendus, rien d'autre", () => {
    expect(VERSION_AVENANT_APPEL).toBe("option-appel-v1");
    expect(TEXTE_AVENANT_APPEL_V1).toContain("Version du texte : `option-appel-v1`");
    const champs = [...TEXTE_AVENANT_APPEL_V1.matchAll(/\{\{([A-Z0-9_]+)\}\}/g)].map((x) => x[1]);
    expect(new Set(champs)).toEqual(
      new Set([
        "SOCIETE_IDENTITE",
        "APPORTEUR_PARTIE",
        "APPORTEUR_STATUT",
        "APPORTEUR_SIREN",
        "APPORTEUR_ETABLISSEMENT",
        "APPORTEUR_REPRESENTANT",
        "VERSION_SIGNEE",
        "DATE_CONTRESIGNATURE",
        "CONTRAT_SIGNE_SHA256",
        "APPORTEUR_SIGNATAIRE",
        "DATE_ACCEPTATION",
        "TEXTE_SHA256",
      ]),
    );
  });

  it("les deux cases reprennent mot pour mot les libellés du texte", () => {
    expect(CASES_AVENANT_APPEL).toHaveLength(2);
    for (const c of CASES_AVENANT_APPEL) {
      expect(TEXTE_AVENANT_APPEL_V1).toContain(`\n- [ ] ${c.texte}\n`);
    }
  });
});

describe("remplissage", () => {
  it("à la proposition : les parties, la clôture reste en place", () => {
    const t = remplirPropositionAppel(PARTIES);
    expect(t).toContain(
      "Camille ESSAI, Entrepreneur individuel (hors micro), SIREN 123 456 782, dont le siège est 1 rue de l'Essai, 69000 Lyon, agissant en son nom propre, ci-après",
    );
    expect(t).toContain("{{APPORTEUR_SIGNATAIRE}}");
    expect(t).toContain("{{DATE_ACCEPTATION}}");
    expect(t).toContain("{{TEXTE_SHA256}}");
    expect(t).not.toMatch(/\{\{(?!APPORTEUR_SIGNATAIRE|DATE_ACCEPTATION|TEXTE_SHA256)/);
  });

  it("un champ vide fait échouer", () => {
    expect(() => remplirPropositionAppel({ ...PARTIES, apporteurRepresentant: "" })).toThrow(
      /vide/,
    );
    expect(() => remplirPropositionAppel({ ...PARTIES, versionSignee: "  " })).toThrow(/vide/);
  });

  it("un champ inconnu fait échouer (dans le modèle comme dans l'objet reçu)", () => {
    expect(() => remplirPropositionAppel(PARTIES, "{{INCONNU}}")).toThrow(/inconnu/);
    expect(() =>
      remplirPropositionAppel({ ...PARTIES, dateAcceptation: "x" } as PartiesAvenantAppel),
    ).toThrow(/inconnu/);
  });

  it("une valeur ne réintroduit jamais un champ", () => {
    expect(() =>
      remplirPropositionAppel({ ...PARTIES, apporteurPartie: "{{TEXTE_SHA256}}" }),
    ).toThrow(/invalide/);
  });

  it("à l'acceptation : signataire, date et empreinte ; plus aucun champ", () => {
    const t = remplirPropositionAppel(PARTIES);
    const h = sha256TexteAppel(t);
    const r = remplirAcceptationAppel(t, {
      apporteurSignataire: "Camille ESSAI",
      dateAcceptation: "10 décembre 2026 à 10 h 00 (heure de Paris)",
      texteSha256: h,
    });
    expect(r).not.toContain("{{");
    expect(r).toContain(
      "Accepté en ligne par Camille ESSAI, le 10 décembre 2026 à 10 h 00 (heure de Paris).",
    );
    expect(r).toContain(`Empreinte du texte accepté : ${h}.`);
    expect(() =>
      remplirAcceptationAppel(t, {
        apporteurSignataire: "",
        dateAcceptation: "x",
        texteSha256: h,
      }),
    ).toThrow(/vide/);
  });

  it("le texte lu s'arrête avant les cases ; le résumé vient seul", () => {
    const t = remplirPropositionAppel(PARTIES);
    const lu = texteLisibleAppel(t);
    expect(lu).not.toContain("- [ ]");
    expect(lu).not.toContain("{{");
    expect(lu.endsWith("(article 13.3 du Contrat).")).toBe(true);
    const r = resumeDesChangementsAppel(t);
    expect(r.startsWith("### Résumé des changements")).toBe(true);
    expect(r).toContain("Ce qui vous est moins favorable");
    expect(r).not.toContain("### Article 1.");
  });
});

describe("versions du contrat admises : 2.8, 2.9, 2.11 seulement", () => {
  const A = new Date("2026-12-10T10:00:00Z");
  it.each([
    ["2.8", "2.8"],
    ["2.9", "2.9"],
    ["2.11", "2.11"],
    ["2.10", null],
    ["2.6", null],
    ["3.0", null],
    ["", null],
  ])("signé en %s → %s", (v, attendu) => {
    expect(versionContratPourAvenantAppel({ version: v }, null, A)).toBe(attendu);
  });

  it("signature illisible : refus", () => {
    expect(versionContratPourAvenantAppel(null, null, A)).toBeNull();
    expect(versionContratPourAvenantAppel({ version: 2.8 }, null, A)).toBeNull();
  });

  it("un avenant de contrat ENREGISTRÉ et en vigueur compte (2.6 → 2.8, 2.10 → 2.11)", () => {
    const av = (cible: string, at: string) => ({
      statut: "enregistre",
      enregistreAt: new Date(at),
      versionCible: cible,
    });
    expect(versionContratPourAvenantAppel({ version: "2.6" }, av("2.8", "2026-11-01"), A)).toBe(
      "2.8",
    );
    expect(versionContratPourAvenantAppel({ version: "2.10" }, [av("2.11", "2026-11-01")], A)).toBe(
      "2.11",
    );
    expect(versionContratPourAvenantAppel({ version: "2.9" }, av("2.11", "2026-11-01"), A)).toBe(
      "2.11",
    );
  });

  it("un avenant de contrat proposé, accepté sans enregistrement, ou pas encore en vigueur ne compte pas", () => {
    expect(
      versionContratPourAvenantAppel(
        { version: "2.6" },
        { statut: "accepte", enregistreAt: null, versionCible: "2.8" },
        A,
      ),
    ).toBeNull();
    expect(
      versionContratPourAvenantAppel(
        { version: "2.6" },
        { statut: "enregistre", enregistreAt: new Date("2026-12-20"), versionCible: "2.8" },
        A,
      ),
    ).toBeNull();
  });
});

describe("l'avenant n° 3 (2.12) ne retire pas le droit à l'option d'appel", () => {
  const A = new Date("2027-03-01T10:00:00Z");
  const av = (cible: string, at: string) => ({
    statut: "enregistre",
    enregistreAt: new Date(at),
    versionCible: cible,
  });

  it("signé 2.11 puis n° 3 : toujours 2.11", () => {
    expect(versionContratPourAvenantAppel({ version: "2.11" }, [av("2.12", "2027-01-15")], A)).toBe(
      "2.11",
    );
  });

  it("signé 2.9 puis n° 2 puis n° 3 : toujours 2.11", () => {
    expect(
      versionContratPourAvenantAppel(
        { version: "2.9" },
        [av("2.11", "2027-01-10"), av("2.12", "2027-02-10")],
        A,
      ),
    ).toBe("2.11");
  });

  it("contre-témoin : signataire DIRECT 2.12 : non admis", () => {
    expect(versionContratPourAvenantAppel({ version: "2.12" }, null, A)).toBeNull();
  });
});

describe("transitions de la table", () => {
  it("accepte → retire : permis pour option-appel-v1 SEULEMENT", () => {
    expect(transitionAutoriseePage("accepte", "retire", VERSION_AVENANT_APPEL)).toBe(true);
    expect(transitionAutoriseePage("accepte", "retire", VERSION_AVENANT_PAGE)).toBe(false);
    expect(transitionAutoriseePage("accepte", "retire")).toBe(false);
    expect(transitionAutoriseePage("accepte", "decline", VERSION_AVENANT_APPEL)).toBe(false);
    expect(transitionAutoriseePage("retire", "accepte", VERSION_AVENANT_APPEL)).toBe(false);
    expect(transitionAutoriseePage("propose", "accepte", VERSION_AVENANT_APPEL)).toBe(true);
  });
});
