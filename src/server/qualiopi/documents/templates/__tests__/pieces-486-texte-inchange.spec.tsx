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
import { ContratCadrePdf as ContratAvant } from "../archives/contrat-cadre.v4-premier-dessin";
import { ContratCadrePdf } from "../contrat-cadre";
import { LettreMissionV2Pdf as LettreAvant } from "../archives/lettre-mission-v2.v3-premier-dessin";
import { LettreMissionV2Pdf } from "../lettre-mission-v2";
import { ConventionTripartitePdf } from "../convention-tripartite";
import { ConventionPdf } from "../convention";
import {
  CONTRAT_486,
  CONTRAT_ORGANISME_486,
  CONVENTION_486,
  IDENTITE_486,
  TRIPARTITE_486,
  lettre486,
} from "./cas-486.spec-util";

/** Mots d'un rendu, sans ponctuation isolée ni puces ; apostrophes et casse normalisées. */
export function mots(composant: unknown, data: unknown, identite: unknown): Map<string, number> {
  return sacDeMots(
    collectPdfText(
      React.createElement(composant as React.ComponentType<object>, { data, identite } as object),
    ),
  );
}

/** La SUITE des mots d'un texte : un mot déplacé, coupé ou recollé la change. */
export function suiteDeMots(texte: string): string[] {
  return texte
    .replace(/’/g, "'")
    .split(/\s+/)
    .map((m) => m.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%€]+$/gu, "").toLowerCase())
    .filter((mot) => mot !== "");
}

export function sacDeMots(texte: string): Map<string, number> {
  const sac = new Map<string, number>();
  for (const mot of suiteDeMots(texte)) sac.set(mot, (sac.get(mot) ?? 0) + 1);
  return sac;
}

/** Mots présents dans `a` en plus grand nombre que dans `b`. */
export function enPlus(a: Map<string, number>, b: Map<string, number>): string[] {
  return [...a].filter(([m, n]) => n > (b.get(m) ?? 0)).map(([m]) => m);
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

/** Fiche 486, point 4 : la puce du report, avant et après (article 46.3 des CGV). */
const PUCE_AVANT =
  "Dans tous les cas, la prestation est reportable une fois sans frais à une date convenue entre les parties, le report se substituant alors à l'annulation ; l'acompte versé reste alors imputé sur le prix.";
const PUCE_APRES =
  "À la demande du client, la prestation est reportable une fois sans frais, si la demande est faite par écrit au plus tard 15 jours ouvrés avant la date de début, à une date convenue dans les 3 mois suivant la date initiale ; le report se substitue alors à l'annulation et l'acompte versé reste imputé sur le prix. Une demande plus tardive vaut annulation, sauf accord écrit de l'organisme. Si aucune date n'est convenue dans ce délai du fait du client, la prestation est réputée annulée par lui à la date de sa demande de report. Si la prestation reportée est annulée, les sommes ci-dessus se calculent par rapport à la nouvelle date, sans pouvoir être inférieures à celles qui étaient dues à la date de la demande de report (articles 46.3 et 49.5 des conditions générales de vente). Le report décidé par l'organisme reste sans frais pour le client.";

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

const CADRE = { avant: ContratAvant, apres: ContratCadrePdf };

const CADRES = [
  { nom: "indépendant", data: CONTRAT_486, identite: IDENTITE_486 },
  {
    nom: "organisme certifié",
    data: {
      ...CONTRAT_ORGANISME_486,
      axion: { ...CONTRAT_ORGANISME_486.axion, certificateur: "Certificateur Exemple" },
    },
    identite: AVEC_MENTIONS,
  },
];

/** Texte des feuillets seuls : ni en-tête, ni bandeau, ni pied. */
function corpsDesFeuillets(node: React.ReactNode): string {
  if (Array.isArray(node)) return node.map(corpsDesFeuillets).join(" ");
  if (!React.isValidElement(node)) return "";
  const el = node as React.ReactElement<{ children?: React.ReactNode }>;
  if (typeof el.type === "function") {
    if (el.type.name === "Feuillet") return collectPdfText(el.props.children);
    return corpsDesFeuillets((el.type as (p: unknown) => React.ReactNode)(el.props));
  }
  return corpsDesFeuillets(el.props.children);
}

/** La ligne de version, que le dessin accepté place dans le bandeau. */
const LIGNE_VERSION =
  "Version 4 du 14 octobre 2026 · Annexe 1 version 2 · Annexe 2 version 2 · Annexe 3 version 1 · Annexe 4 version 1";

describe("REFONTE-486 — contrat-cadre : mêmes mots, clause après clause", () => {
  for (const c of CADRES) {
    it(`${c.nom} : le corps est identique, la ligne de version passe au bandeau`, () => {
      const plat = (composant: unknown, data: unknown) =>
        sacDeMots(
          corpsDesFeuillets(
            React.createElement(
              composant as React.ComponentType<object>,
              { data, identite: c.identite } as object,
            ),
          ),
        );
      const avant = plat(CADRE.avant, c.data);
      const apres = plat(CADRE.apres, { ...c.data, dessin: 3 });
      expect([...avant.values()].reduce((a, b) => a + b, 0)).toBeGreaterThan(4000);
      // REFONTE-507 — pas seulement les mêmes mots : la même SUITE, ligne de version retirée.
      const suite = (composant: unknown, data: unknown) =>
        suiteDeMots(
          corpsDesFeuillets(
            React.createElement(
              composant as React.ComponentType<object>,
              { data, identite: c.identite } as object,
            ),
          ),
        ).join(" ");
      const version = suiteDeMots(LIGNE_VERSION).join(" ");
      const ancienne = suite(CADRE.avant, c.data);
      expect(ancienne).toContain(version);
      expect(suite(CADRE.apres, { ...c.data, dessin: 3 })).toBe(
        ancienne.replace(`${version} `, ""),
      );
      expect(enPlus(apres, avant)).toEqual([]);
      expect(ecart(avant, apres)).toEqual(
        Object.fromEntries([...sacDeMots(LIGNE_VERSION)].map(([m, n]) => [m, -n])),
      );
      expect(
        collectPdfText(
          React.createElement(ContratCadrePdf, {
            data: { ...c.data, dessin: 3 },
            identite: c.identite,
          }),
        ),
      ).toContain(LIGNE_VERSION);
    });
  }
});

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
      // Fiche 486, point 5 : le titre « Convention de formation professionnelle » perd son dernier
      // mot (la tripartite ne le portait pas).
      const titre = p.avant === BIPARTITE.avant ? { professionnelle: -1 } : {};
      const attendu = new Map(Object.entries(ecart(sacDeMots(PUCE_AVANT), sacDeMots(PUCE_APRES))));
      for (const [m, n] of Object.entries({ ...SLOGAN_AJOUTE, ...ANCIEN_BANDEAU, ...titre })) {
        attendu.set(m, (attendu.get(m) ?? 0) + n);
      }
      expect(ecart(avant, apres)).toEqual(
        Object.fromEntries([...attendu].filter(([, n]) => n !== 0)),
      );
      const plat = collectPdfText(
        React.createElement(
          p.apres as React.ComponentType<object>,
          {
            data: p.data,
            identite: p.identite,
          } as object,
        ),
      )
        .replace(/’/g, "'")
        .replace(/\s+/g, " ");
      expect(plat).toContain(PUCE_APRES);
      expect(plat).not.toContain("Dans tous les cas, la prestation est reportable");
    });
  }
});

describe("REFONTE-486 — lettre de mission : mêmes mots, « Fait à » corrigé", () => {
  const { dessin: _dessin, ...data } = lettre486();

  // Chaque branche conditionnelle du gabarit (REFONTE-507) : `lettre486` a toujours un mandat.
  const BRANCHES = {
    "indépendant avec mandat": {},
    "sans mandat d'autofacturation": { autofacturation: false },
    organisme: {
      partie: {
        forme: "organisme" as const,
        denomination: "Organisme Exemple",
        siret: "98765432100025",
        nda: "82000000000",
        intervenant: "Dominique Exemple",
      },
    },
    déplacement: {
      deplacement: { forfaitParJourHtCents: 8_000, joursDeplacement: 2, totalHtCents: 16_000 },
    },
    "financeur en attente": { financeurEnAttente: true },
    handicap: {
      formation: { ...data.formation, adaptationHandicap: "supports agrandis, pauses" },
    },
    "plusieurs mois d'échéances": { echeancesParMois: ["30/06/2026", "31/07/2026"] },
  };

  for (const [nom, branche] of Object.entries(BRANCHES)) {
    it(`${nom} : « Fait à <ville>, le … » ; le reste est identique hors cadre de page`, () => {
      const d = { ...data, ...branche };
      const avant = mots(LettreAvant, d, IDENTITE_486);
      const apres = mots(LettreMissionV2Pdf, { ...d, dessin: 3 }, IDENTITE_486);
      // « Fait à Le 06/05/2026 » → « Fait à Saint-Étienne, le 06/05/2026 ».
      // Retiré : l'ancien en-tête (raison sociale, adresse, numéros), tous gardés par le pied.
      // « Saint-Étienne » : retiré avec l'adresse, rendu par « Fait à Saint-Étienne ».
      expect(ecart(avant, apres)).toEqual({
        ...SLOGAN_AJOUTE,
        n: 1,
        "1": -1,
        rue: -1,
        de: -1,
        la: -1,
        formation: -1,
        "42000": -1,
        "axion-ia": -1,
        sas: -1,
        siret: -1,
        "12345678900011": -1,
        nda: -1,
        "84000000000": -1,
      });
      const plat = collectPdfText(
        React.createElement(LettreMissionV2Pdf, {
          data: { ...d, dessin: 3 },
          identite: IDENTITE_486,
        }),
      ).replace(/\s+/g, " ");
      expect(plat).toContain("4. Facture et paiement");
    });
  }

  it("jamais « Fait à Le » ; ville inconnue : « Le … » seul", () => {
    const texte = (rcsVille: string) =>
      collectPdfText(
        React.createElement(LettreMissionV2Pdf, {
          data: { ...data, dessin: 3 },
          identite: { ...IDENTITE_486, rcsVille },
        }),
      ).replace(/\s+/g, " ");
    expect(texte("Saint-Étienne")).toContain("Fait à Saint-Étienne, le 06/05/2026");
    expect(texte("")).toContain("Le 06/05/2026");
    expect(texte("")).not.toContain("Fait à");
    expect(texte("Saint-Étienne")).not.toContain("Fait à Le");
  });
});
