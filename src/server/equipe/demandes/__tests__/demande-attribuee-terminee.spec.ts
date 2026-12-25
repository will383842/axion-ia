/**
 * @vitest-environment node
 *
 * Une demande `appel_v4` attribuée à un apporteur par la console (`attribuee` : même apporteur ; `forcee` : autre
 * apporteur) est TERMINÉE pour l'équipe : jamais « à appeler », jamais en alerte, absente du résumé du jour.
 * Elle porte un libellé visible, et dit si l'appel du client n'est pas noté.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { etatRappel, type LigneRappel } from "@/lib/equipe/etat-rappel";

import { construireFileAppels, type EntreeAppel } from "../file-appels";
import { construireCarte, type EntreeCarte } from "../file-rappel";

const paris = (l: string) => new Date(`${l}:00+01:00`);
const RECUE = paris("2026-12-08T09:30");

function ligne(over: Partial<LigneRappel> = {}): LigneRappel {
  return {
    informe: "avec_coordonnees",
    creeAt: RECUE,
    transmiseAt: RECUE,
    fenetreRappelFinAt: null,
    rappelPersonneAt: null,
    repriseAt: null,
    repriseMotif: null,
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    calendlyEventId: null,
    issue: "en_cours",
    regime: "appel_v4",
    appelEtat: "attribuee",
    appelPrisAt: null,
    appelJusquAt: null,
    gardeJusquAt: paris("2026-12-08T11:30"),
    ...over,
  };
}

const C = { emailNonRemis: false, prenom: "Marie" };
const INSTANTS = [paris("2026-12-08T12:00"), paris("2026-12-14T15:00")];

describe("demande attribuée à un apporteur : terminée", () => {
  it("etatRappel : phase « termine », à toute heure, attribuée ou forcée", () => {
    for (const maintenant of INSTANTS) {
      for (const appelEtat of ["attribuee", "forcee"]) {
        const repriseAt = appelEtat === "forcee" ? RECUE : null;
        const e = etatRappel(
          ligne({ appelEtat, repriseAt, repriseMotif: repriseAt ? "will" : null }),
          C,
          maintenant,
        );
        expect(e).toMatchObject({ phase: "termine", motifFin: "attribuee" });
      }
    }
  });

  it("file d'appels : aucune carte", () => {
    const entree: EntreeAppel = {
      id: "d1",
      entreprise: "Atelier Test",
      ville: "Lyon",
      siren: "123456789",
      recueAt: RECUE,
      telephone: "01 02 03 04 05",
      test: false,
      prenom: "Marie",
      prenomAutre: null,
      informe: "avec_coordonnees",
      emailNonRemis: false,
      promesseClientAt: RECUE,
      essais: 0,
      souhaits: ["rappel"],
      ligne: ligne(),
    };
    for (const maintenant of INSTANTS) {
      const f = construireFileAppels([entree], maintenant);
      expect(f.aAppeler).toHaveLength(0);
      expect(JSON.stringify(f)).not.toContain("Atelier Test");
    }
  });

  const carte = (l: LigneRappel) => {
    const entree: EntreeCarte = {
      id: "d1",
      entreprise: "Atelier Test",
      prenom: "Marie",
      lieu: "Lyon",
      recueAt: RECUE,
      rappelSouhaite: true,
      telephone: "0102030405",
      emailNonRemis: false,
      ligne: l,
    };
    return construireCarte(entree, INSTANTS[1]!);
  };

  it("file de rappel : « Attribuée à un apporteur » + « Appel du client non noté » sans échange noté", () => {
    const c = carte(ligne());
    expect(c.phase).toBe("termine");
    expect(c.etiquette).toBe("Attribuée à un apporteur · Appel du client non noté");
  });

  it("file de rappel : échange noté → libellé simple", () => {
    expect(carte(ligne({ rappelPersonneAt: RECUE })).etiquette).toBe("Attribuée à un apporteur");
    expect(carte(ligne({ rappelAxionIssue: "joint", rappelAxionAt: RECUE })).etiquette).toBe(
      "Attribuée à un apporteur",
    );
  });

  it("résumé du jour : la requête « à appeler » écarte les deux états", () => {
    const src = readFileSync(join(__dirname, "..", "resume-du-jour.ts"), "utf8");
    const o = src.slice(src.indexOf("), o AS ("), src.indexOf("SELECT\n      (SELECT count(*)"));
    expect(o).toContain("appel_etat IS DISTINCT FROM 'attribuee'");
    expect(o).toContain("appel_etat IS DISTINCT FROM 'forcee'");
  });
});
