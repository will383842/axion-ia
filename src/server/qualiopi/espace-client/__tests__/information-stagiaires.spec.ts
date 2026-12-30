/**
 * Les pièces au nom des stagiaires (ADR 0086, Q1) : fermées tant qu'ils ne sont pas informés, puis ouvertes
 * aux seules sessions commencées depuis, au jour de Paris près. Aux clauses et à la ligne déjà lue.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ depuis: null as Date | null }));
vi.mock("../information-stagiaires", () => ({
  get INFORMATION_STAGIAIRES_DEPUIS() {
    return etat.depuis;
  },
}));

import {
  construirePerimetre,
  documentsDeSessionVisiblesPar,
  documentsNominatifsVisiblesPar,
  sessionAuxNomsOuverts,
  sessionsAuxNomsOuverts,
  sessionsSansAutreEntreprise,
  type TypeDocument,
} from "../perimetre-espace-client";
import { clausesPiecesPour } from "../pieces-visibles";
import { assemblerPrestations, type SessionLue } from "../vue-prestations";
import { lire } from "./fausse-base.spec-util";
import {
  A,
  AVANT,
  DEVIS,
  DOCUMENTS,
  DOCUMENTS_PROJET,
  INFORMES,
  FACTURES,
  INSCRIPTIONS,
  INTRA_A,
  PROJETS_A_DOCUMENTS,
  SESSIONS,
} from "./jeu-d-essai.spec-util";

const P_A = construirePerimetre(A, [], null, [])!;
const LE = (iso: string) => new Date(iso);

beforeEach(() => {
  etat.depuis = null;
});

describe("la constante livrée", () => {
  it("est le lendemain de la mise en ligne des textes, à minuit UTC", async () => {
    const vraie = await vi.importActual<{ INFORMATION_STAGIAIRES_DEPUIS: Date | null }>(
      "../information-stagiaires",
    );
    expect(vraie.INFORMATION_STAGIAIRES_DEPUIS).toEqual(new Date("2026-12-29T00:00:00Z"));
  });
});

describe("stagiaires pas informés", () => {
  const vues = () => {
    const c = clausesPiecesPour(P_A, "responsable", INSCRIPTIONS, PROJETS_A_DOCUMENTS, INFORMES);
    return {
      devis: lire(DEVIS, c.devis),
      factures: lire(FACTURES, c.factures),
      session: lire(DOCUMENTS, c.conventions),
      certificats: lire(DOCUMENTS, c.certificats),
      projet: lire(DOCUMENTS_PROJET, c.documentsProjet),
    };
  };

  it("ni convention ni certificat ; devis, factures, programme et comptes rendus restent", () => {
    const fermees = vues();
    etat.depuis = LE("2026-01-01");
    const ouvertes = vues();
    expect(fermees.session).toEqual(["programme-intra-a", "programme-inter-a"]);
    expect(fermees.certificats).toEqual([]);
    expect(ouvertes.session).toContain("convention-intra-a");
    expect(ouvertes.certificats).toContain("certificat-intra-a");
    for (const nom of ["devis", "factures", "projet"] as const) {
      expect(fermees[nom].length, nom).toBeGreaterThan(0);
      expect(fermees[nom], nom).toEqual(ouvertes[nom]);
    }
  });

  it("aucune session ne peut nommer ses inscrits, ni sur le fichier d'une facture", () => {
    expect(lire(SESSIONS, sessionsAuxNomsOuverts())).toEqual([]);
    expect(lire(SESSIONS, sessionsSansAutreEntreprise(P_A))).toEqual([]);
    expect(sessionAuxNomsOuverts(LE("2099-01-01"))).toBe(false);
  });

  it("une date illisible ferme aussi", () => {
    etat.depuis = LE("pas une date");
    expect(lire(SESSIONS, sessionsAuxNomsOuverts())).toEqual([]);
    expect(sessionAuxNomsOuverts(LE("2099-01-01"))).toBe(false);
  });
});

describe("un type que personne n'a classé", () => {
  const inconnu = "type_de_demain";
  const types: TypeDocument[] = [];
  (types as string[]).push(inconnu);
  const documents = DOCUMENTS.filter((d) => d.id === "programme-intra-a").map((d) => ({
    ...d,
    id: "de-demain",
    type: inconnu,
  }));
  const vus = () => lire(documents, documentsDeSessionVisiblesPar(P_A, types, INFORMES));

  it("est tenu pour nominatif : fermé, puis soumis à la même date", () => {
    expect(vus()).toEqual([]);
    etat.depuis = LE("2026-01-01");
    expect(vus()).toEqual(["de-demain"]);
    etat.depuis = LE("2026-06-01");
    expect(vus()).toEqual([]);
  });
});

/** Une ligne de base et une ligne lue doivent répondre de même, pièce par pièce. */
function ouverte(debut: Date): boolean {
  const s = { ...INTRA_A, dateDebut: debut };
  const documents = DOCUMENTS.filter((d) =>
    ["convention-intra-a", "certificat-intra-a"].includes(d.id),
  ).map((d) => ({ ...d, session: { ...d.session!, dateDebut: debut } }));
  const reponses = [
    sessionAuxNomsOuverts(debut),
    lire([s], sessionsAuxNomsOuverts()).length === 1,
    lire(documents, documentsDeSessionVisiblesPar(P_A, ["convention"], INFORMES)).length === 1,
    lire(
      documents,
      documentsNominatifsVisiblesPar(P_A, ["certificat_realisation"], INSCRIPTIONS, INFORMES),
    ).length === 1,
  ];
  expect(new Set(reponses).size, `${debut.toISOString()} : ${reponses}`).toBe(1);
  return reponses[0]!;
}

describe("la frontière, au jour de Paris", () => {
  it.each([
    // Hiver : minuit à Paris est 23 h UTC la veille.
    ["2027-02-01", "2027-01-31T22:59:59.999Z", false],
    ["2027-02-01", "2027-01-31T23:00:00Z", true],
    ["2027-02-01", "2027-02-01T08:00:00Z", true],
    ["2027-02-01", "2027-01-31T08:00:00Z", false],
    // Été : 22 h UTC la veille.
    ["2027-07-01", "2027-06-30T21:59:59.999Z", false],
    ["2027-07-01", "2027-06-30T22:00:00Z", true],
    // Une heure dans la constante ne ferme pas la matinée ; son jour est celui de Paris.
    ["2027-02-01T15:00:00Z", "2027-02-01T08:00:00Z", true],
    ["2027-01-31T23:30:00Z", "2027-01-31T08:00:00Z", false],
    ["2027-01-31T23:30:00Z", "2027-02-01T08:00:00Z", true],
  ])("informés le %s, session du %s : %s", (depuis, debut, attendu) => {
    etat.depuis = LE(depuis);
    expect(ouverte(LE(debut))).toBe(attendu);
  });
});

describe("la vue d'une session fermée", () => {
  const session: SessionLue = {
    ...INTRA_A,
    numero: "SES-1",
    projetId: null,
    devisId: null,
    statut: "realisee",
    dateDebut: AVANT,
    dateFin: AVANT,
    inscriptions: INSCRIPTIONS.filter((i) => i.sessionId === INTRA_A.id),
    restitutions: [
      {
        clientId: "A",
        presencePct: 87,
        presenceEffectif: 6,
        satisfactionDixiemes: 45,
        satisfactionEffectif: 6,
        publieLe: AVANT,
      },
    ],
  };
  const vue = () =>
    assemblerPrestations(P_A, "responsable", {
      projets: [],
      devis: [],
      sessions: [session],
      missions: [],
      contratsCoaching: [],
    })[0]!.sessions[0]!;

  it("ni effectif ni chiffre ; la session et ses dates restent", () => {
    expect(vue()).toMatchObject({ nomsOuverts: false, nbInscrits: null, dateDebut: AVANT });
    expect(vue().presence).toEqual({ phrase: "Formation réalisée", taux: null });
    expect(vue().satisfaction).toBeUndefined();
    etat.depuis = AVANT;
    expect(vue()).toMatchObject({ nomsOuverts: true, nbInscrits: 1 });
    expect(vue().presence?.taux?.valeur).toBe(87);
    expect(vue().satisfaction?.valeur).toBe(4.5);
  });
});
