// @vitest-environment node

/**
 * REFONTE-486 — le dessin change, les MOTS non. Chaque pièce est rendue avec son gabarit d'avant
 * (archive) et avec le gabarit courant ; les deux sacs de mots sont comparés. Les seuls écarts
 * admis sont écrits ici, mot par mot : le cadre de page (slogan, rappel d'en-tête, pagination) et,
 * pour les conventions, les deux changements de texte demandés par la fiche.
 */

import React from "react";
import { describe, expect, it } from "vitest";

import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";

import { ConventionTripartitePdf as TripartiteAvant } from "../archives/convention-tripartite.v10";
import { ConventionPdf as ConventionAvant } from "../archives/convention.v13";
import { ConventionTripartitePdf } from "../convention-tripartite";
import { ConventionPdf } from "../convention";
import { CONVENTION_486, IDENTITE_486, TRIPARTITE_486 } from "./cas-486.spec-util";

/** Mots d'un rendu, sans ponctuation isolée ni puces ; apostrophes et casse normalisées. */
export function mots(composant: unknown, data: unknown, identite: unknown): Map<string, number> {
  const texte = collectPdfText(
    React.createElement(composant as React.ComponentType<object>, { data, identite } as object),
  );
  const sac = new Map<string, number>();
  for (const m of texte.replace(/’/g, "'").split(/\s+/)) {
    const mot = m.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%€]+$/gu, "").toLowerCase();
    if (mot !== "") sac.set(mot, (sac.get(mot) ?? 0) + 1);
  }
  return sac;
}

/** Écart, mot par mot, de `apres` par rapport à `avant` (positif : ajouté). */
export function ecart(
  avant: Map<string, number>,
  apres: Map<string, number>,
): Record<string, number> {
  const d: Record<string, number> = {};
  for (const m of new Set([...avant.keys(), ...apres.keys()])) {
    const n = (apres.get(m) ?? 0) - (avant.get(m) ?? 0);
    if (n !== 0) d[m] = n;
  }
  return d;
}

/** Le slogan court, ajouté une fois dans le bandeau (les rappels `render` ne sont pas collectés). */
const SLOGAN_AJOUTE = {
  nous: 1,
  transformons: 1,
  votre: 1,
  entreprise: 1,
  "l'ia": 1,
  est: 1,
  le: 1,
  moyen: 1,
};

/** L'ancien bandeau répétait la raison sociale et « Organisme de formation » ; le pied les garde. */
const ANCIEN_BANDEAU = { "axion-ia": -1, sas: -1, organisme: -1, de: -1, formation: -1 };

const CLAUSE_OPCO = {
  opco: "OPCO Exemple",
  dateLimite: "30/05/2026",
  seuil: { type: "pourcentage", bps: 5000 },
};
const SANS_NDA = { ...IDENTITE_486, nda: "" };
const AVEC_MENTIONS = {
  ...IDENTITE_486,
  qualiopi: "FR-2026-001",
  mentionTvaRegime: "TVA non applicable, article 293 B du CGI.",
};

const BIPARTITE = { avant: ConventionAvant, apres: ConventionPdf };
const TRI = { avant: TripartiteAvant, apres: ConventionTripartitePdf };

const PIECES = [
  { nom: "convention", ...BIPARTITE, data: CONVENTION_486, identite: IDENTITE_486 },
  {
    nom: "convention : certification, clause OPCO, sans acompte, écart, journée IA",
    ...BIPARTITE,
    data: {
      ...CONVENTION_486,
      certificationObtenue: true,
      conditionSuspensiveOpco: CLAUSE_OPCO,
      acomptePercent: 0,
      ecartEffectif: "3 inscrits pour 2 places prévues.",
      journeeIa: true,
      estSpecimen: true,
      estCopie: true,
    },
    identite: SANS_NDA,
  },
  {
    nom: "convention : TVA et numéro Qualiopi saisis",
    ...BIPARTITE,
    data: { ...CONVENTION_486, certificationObtenue: true },
    identite: AVEC_MENTIONS,
  },
  { nom: "convention tripartite", ...TRI, data: TRIPARTITE_486, identite: IDENTITE_486 },
  {
    nom: "convention tripartite : clause OPCO, montant à déterminer",
    ...TRI,
    data: {
      ...TRIPARTITE_486,
      conditionSuspensiveOpco: CLAUSE_OPCO,
      montantPrisEnCharge: null,
      resteAChargeClient: null,
    },
    identite: AVEC_MENTIONS,
  },
];

describe("REFONTE-486 — mêmes mots qu'avant", () => {
  for (const p of PIECES) {
    const avant = mots(p.avant, p.data, p.identite);
    const apres = mots(p.apres, p.data, p.identite);
    it(`${p.nom} : seul le cadre de page change`, () => {
      expect(ecart(avant, apres)).toEqual({ ...SLOGAN_AJOUTE, ...ANCIEN_BANDEAU });
    });
  }
});
