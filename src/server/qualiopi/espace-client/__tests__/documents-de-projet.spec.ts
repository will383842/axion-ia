// @vitest-environment node
/** Espace client (ADR 0086, lot L9) : les documents de projet. Fermé par défaut, borné par deux dates sûres. */
import { describe, expect, it } from "vitest";

import { ROLES_ESPACE_CLIENT } from "../acces-membre";
import {
  construirePerimetre,
  DOCUMENTS_SURS_DEPUIS,
  documentsProjetVisiblesPar,
  projetMontreSesDocuments,
  projetsADocuments,
  TRACE_SURE_DEPUIS,
  type ProjetADocuments,
} from "../perimetre-espace-client";
import { clausesPiecesPour, peutVoir } from "../pieces-visibles";
import { correspond, lire } from "./fausse-base.spec-util";
import {
  A,
  B,
  DOCUMENT_CACHE,
  DOCUMENTS_PROJET,
  INFORMES,
  E,
  FUSION_D,
  FUSION_F,
  PROJETS_A_DOCUMENTS,
  SUR,
} from "./jeu-d-essai.spec-util";

const P_A = construirePerimetre(A, [], null, [])!;
const PERIMETRES = [
  P_A,
  construirePerimetre(B, [], null, [])!,
  construirePerimetre(E, [], null, [])!,
  construirePerimetre(A, [FUSION_D, FUSION_F], null, [])!,
];
const PROJET = PROJETS_A_DOCUMENTS.find((p) => p.id === "a")!;
const DOCUMENT = DOCUMENTS_PROJET.find((d) => d.id === "a")!;
const avant = (d: Date) => new Date(d.getTime() - 1);

const montre = (doc: Partial<typeof DOCUMENT> = {}, projet: Partial<ProjetADocuments> = {}) =>
  lire([{ ...DOCUMENT, ...doc }], documentsProjetVisiblesPar(P_A, [{ ...PROJET, ...projet }]))
    .length === 1;

describe("ce qui est montré", () => {
  it("un compte rendu envoyé, sain, récent, d'un projet récent et typé", () => {
    expect(montre()).toBe(true);
  });

  it.each(["pdf", "docx", "xlsx", "pptx", "png", "jpg"])("au format %s", (fichierFormat) => {
    expect(montre({ fichierFormat })).toBe(true);
  });

  it.each(ROLES_ESPACE_CLIENT)("%s : selon son rôle, jamais un cas caché", (role) => {
    const c = clausesPiecesPour(P_A, role, [], PROJETS_A_DOCUMENTS, INFORMES).documentsProjet;
    const attendu = ["a", "projet-venu-de-c", "projet-venu-de-d", "projet-venu-de-f"];
    expect(lire(DOCUMENTS_PROJET, c)).toEqual(peutVoir(role, "documents_projet") ? attendu : []);
  });
});

describe("ce qui suffit à cacher", () => {
  it.each(Object.entries(DOCUMENT_CACHE))("document : %s", (_cas, plus) => {
    expect(montre(plus)).toBe(false);
  });

  it.each<[string, Partial<ProjetADocuments>]>([
    ["de coaching, par son suivi", { suivi: { type: "coaching" } }],
    ["de coaching, par son activité", { activite: "un_a_un" }],
    ["de coaching, par son devis", { devisDeCoaching: true }],
    ["sans suivi", { suivi: null }],
    ["d'un type inconnu", { suivi: { type: "constructor" } }],
    ["d'une autre entreprise", { clientId: "B" }],
  ])("projet %s", (_cas, plus) => {
    expect(montre({}, plus)).toBe(false);
  });

  it("aucun projet : une clause qui ne rend rien, jamais tout", () => {
    expect(lire(DOCUMENTS_PROJET, documentsProjetVisiblesPar(P_A, []))).toEqual([]);
  });

  it("un document qui porte une autre entreprise que son projet", () => {
    expect(montre({ clientId: "B" })).toBe(false);
  });
});

describe("les deux dates sûres", () => {
  it("sont celles relevées : la trace, puis le lendemain de la mise en ligne de la PR 5419", () => {
    expect(TRACE_SURE_DEPUIS.toISOString()).toBe("2026-12-27T20:00:00.000Z");
    expect(DOCUMENTS_SURS_DEPUIS.toISOString()).toBe("2026-12-29T00:00:00.000Z");
  });

  it("le document : à la borne oui, une milliseconde avant non, même après celle du projet", () => {
    expect(montre({ createdAt: DOCUMENTS_SURS_DEPUIS })).toBe(true);
    expect(montre({ createdAt: avant(DOCUMENTS_SURS_DEPUIS) })).toBe(false);
    expect(avant(DOCUMENTS_SURS_DEPUIS) > TRACE_SURE_DEPUIS).toBe(true);
  });

  it("le projet : à la borne oui, une milliseconde avant non, même pour un document récent", () => {
    expect(montre({}, { createdAt: TRACE_SURE_DEPUIS })).toBe(true);
    expect(montre({}, { createdAt: avant(TRACE_SURE_DEPUIS) })).toBe(false);
  });

  it("une borne de la fiche plus tardive l'emporte", () => {
    const tard = new Date(SUR.getTime() + 1);
    const p = construirePerimetre({ ...A, passageEnEntrepriseLe: tard }, [], null, [])!;
    const lus = (createdAt: Date) =>
      lire([{ ...DOCUMENT, createdAt }], documentsProjetVisiblesPar(p, [{ ...PROJET, createdAt }]));
    expect(lus(SUR)).toEqual([]);
    expect(lus(tard)).toEqual(["a"]);
  });
});

describe("la clause des projets et le prédicat disent la même chose", () => {
  it("projet par projet, pour chaque périmètre ; le devis n'est jugé que par le prédicat", () => {
    let vus = 0;
    for (const p of PERIMETRES) {
      for (const projet of PROJETS_A_DOCUMENTS.filter((x) => !x.devisDeCoaching)) {
        const parClause = correspond({ ...projet }, projetsADocuments(p));
        expect(projetMontreSesDocuments(p, projet), projet.id).toBe(parClause);
        if (parClause) vus += 1;
      }
    }
    expect(vus).toBeGreaterThan(5);
  });
});
