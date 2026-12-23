/**
 * @vitest-environment node
 *
 * Une demande `appel_v4` close parce qu'un AUTRE apporteur a réservé l'entreprise (`close_autre`, motif de reprise
 * `autre_declaration`, posé par `cloture-autre-declaration.ts`) est TERMINÉE pour l'équipe : jamais « à appeler »,
 * jamais en alerte, jamais en relance, et le résumé du jour ne la compte pas.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { etatRappel, type LigneRappel } from "@/lib/equipe/etat-rappel";

import { construireFileAppels, type EntreeAppel } from "../file-appels";
import { construireCarte, type EntreeCarte } from "../file-rappel";

const paris = (l: string) => new Date(`${l}:00+01:00`);
const RECUE = paris("2026-12-08T09:30"); // mardi
const CLOSE = paris("2026-12-08T10:00");

function ligne(over: Partial<LigneRappel> = {}): LigneRappel {
  return {
    informe: "avec_coordonnees",
    creeAt: RECUE,
    transmiseAt: RECUE,
    fenetreRappelFinAt: null,
    rappelPersonneAt: null,
    repriseAt: CLOSE,
    repriseMotif: "autre_declaration",
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    calendlyEventId: null,
    issue: "en_cours",
    regime: "appel_v4",
    appelEtat: "close_autre",
    appelPrisAt: paris("2026-12-08T09:40"),
    appelJusquAt: paris("2026-12-08T13:40"),
    gardeJusquAt: paris("2026-12-08T11:30"),
    ...over,
  };
}

const C = { emailNonRemis: false, prenom: "Marie" };
// Juste après la clôture, puis bien après le seuil d'alerte (plusieurs jours ouvrés).
const INSTANTS = [paris("2026-12-08T10:05"), paris("2026-12-14T15:00")];

describe("demande close par la déclaration d'un autre apporteur : terminée", () => {
  it("etatRappel : phase « termine », à toute heure, option ou proposition", () => {
    for (const maintenant of INSTANTS) {
      for (const appelEtat of ["close_autre"]) {
        for (const appelPrisAt of [paris("2026-12-08T09:40"), null]) {
          const e = etatRappel(ligne({ appelEtat, appelPrisAt }), C, maintenant);
          expect(e).toMatchObject({ phase: "termine", motifFin: "autre_apporteur" });
        }
      }
    }
  });

  it("même si l'équipe avait noté « pas joint » : pas de relance du client", () => {
    const e = etatRappel(ligne({ rappelAxionIssue: "pas_joint" }), C, INSTANTS[1]!);
    expect(e.phase).toBe("termine");
  });

  it("une demande reprise pour un autre motif reste à appeler (non-régression)", () => {
    const e = etatRappel(
      ligne({ appelEtat: "echue", repriseMotif: "appel_echu" as LigneRappel["repriseMotif"] }),
      C,
      INSTANTS[0]!,
    );
    expect(e.phase).not.toBe("termine");
  });

  it("file d'appels : aucune carte, dans aucune section", () => {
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

  it("file de rappel : carte terminée, sans geste, avec un libellé clair", () => {
    const entree: EntreeCarte = {
      id: "d1",
      entreprise: "Atelier Test",
      prenom: "Marie",
      lieu: "Lyon",
      recueAt: RECUE,
      rappelSouhaite: true,
      telephone: "0102030405",
      emailNonRemis: false,
      ligne: ligne(),
    };
    const c = construireCarte(entree, INSTANTS[1]!);
    expect(c.phase).toBe("termine");
    expect(c.etiquette).toBe("Terminé · entreprise réservée par un autre apporteur");
    expect(JSON.stringify(c)).not.toContain("rendue à l'équipe");
  });

  it("résumé du jour : la requête « à appeler » écarte l'état close_autre", () => {
    const src = readFileSync(join(__dirname, "..", "resume-du-jour.ts"), "utf8");
    const o = src.slice(src.indexOf("), o AS ("), src.indexOf("SELECT\n      (SELECT count(*)"));
    expect(o).toContain("appel_etat IS DISTINCT FROM 'close_autre'");
  });
});
