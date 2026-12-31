/** Cas des documents de session au dessin charte v3 (REFONTE-511). Données FICTIVES seulement. */
import React from "react";
import type { DocumentProps } from "@react-pdf/renderer";

import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import type { OrganismeIdentite } from "../../organisme";
import { IDENTITE } from "./fixtures-documents-formation";

export type Piece511 =
  | "reglement"
  | "positionnement"
  | "positionnement-rempli"
  | "organisation"
  | "emargement"
  | "evaluation";

export interface Cas511 {
  readonly piece: Piece511;
  readonly nom: string;
  readonly data: Record<string, unknown>;
  readonly identite: OrganismeIdentite;
}

export const NOM_LONG = "Marie-Christine de La Rochebrochard-Villeneuve-Saint-Hippolyte";
export const ENTREPRISE_LONGUE =
  "Fédération interdépartementale des coopératives agricoles et artisanales du Grand Est réunies";
export const ADRESSE_LONGUE =
  "Bâtiment B, 3e étage, Centre d'affaires des Deux Rivières, 1250 avenue du Général de Gaulle, 42000 Saint-Étienne";

/** Texte long d'environ `n` signes, mots ordinaires. */
export function texteLong(n: number, graine = "Nos équipes souhaitent gagner du temps"): string {
  const phrase = `${graine} sur les tâches répétitives, sans perdre la main sur la qualité du travail rendu. `;
  return phrase
    .repeat(Math.ceil(n / phrase.length))
    .slice(0, n)
    .trim();
}

const SANS_NDA = { ...IDENTITE, nda: "", adresseSiege: ADRESSE_LONGUE } as OrganismeIdentite;

const reglement = { numero: "AXI-DOC-2026-050", dateVersion: "2 octobre 2026" };

const positionnement = {
  numero: "AXI-DOC-2026-051",
  intituleFormation: "L'IA au quotidien dans votre métier",
  dateSession: "02/06/2026",
};

const reponses = {
  fonction: "Assistante de direction",
  secteur: "Immobilier",
  outilsUtilises: null,
  frequenceUsage: "Jamais",
  attentes: "Gagner du temps sur les annonces",
  tacheVisee: "Les comptes rendus de visite",
  niveaux: [
    { objectif: "Rédiger une demande claire", niveau: 2, libelle: "Quelques notions" },
    { objectif: "Contrôler une réponse avant de s'en servir", niveau: 1, libelle: "Aucune notion" },
    { objectif: "Protéger les données de l'entreprise", niveau: 3, libelle: "À l'aise" },
  ],
  besoinAdaptation: true,
  precisionDansLaReponse: true,
  saisieAdmin: false,
  saisieOrganisme: {
    objectifsAtteints: null,
    pointsForts: null,
    axesAmelioration: null,
    commentaire: null,
  },
};

const rempli = {
  reference: "POS-1a2b3c4d",
  nomStagiaire: "Camille Martin",
  intituleFormation: "IA générative pour l'immobilier",
  debutSession: "5 septembre 2026 à 09:00",
  reponduLe: "4 septembre 2026 à 23:12",
  chronologie: "avant le début de la session",
  reponduAvantDebut: true,
  tireeLe: "14 septembre 2026 à 14:30",
  positionnement: reponses,
};

const jour = (i: number, confirmes = true) => ({
  date: `${String(i + 1).padStart(2, "0")}/06/2026`,
  heureDebut: "09:00",
  heureFin: "17:00",
  formateur: i === 1 ? "Paul Remplaçant" : "",
  horairesConfirmes: confirmes,
});

const organisation = {
  numero: "AXI-DOC-2026-052",
  intitule: "IA appliquée — Atelier Exemple (Lyon)",
  numeroSession: "AXI-SESS-2026-042",
  dateEdition: "02/08/2026",
  dureeHeures: 7,
  modalite: "Présentiel",
  lieu: "Sur site — 10 avenue du Client, 69001 Lyon",
  effectifPrevu: 5,
  jours: [jour(0)],
  rythme: "1 journée continue, le 01/06/2026.",
  formateurPrincipal: "Jeanne Formatrice",
  referentHandicapEmail: "handicap@axion-ia.com",
};

const NOMS = ["Camille Martin", "Claire Fontaine", "Hugo Bernard", "Léa Dubois", "Noé Petit"];
const EMPREINTE = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";

export function feuille(stagiaires: number, jours: number, extra: Record<string, unknown> = {}) {
  return {
    numero: "AXI-DOC-2026-053",
    intituleFormation: "L'IA au quotidien dans votre métier",
    numeroSession: "AXI-SESS-2026-042",
    lieu: "Sur site — 10 avenue du Client, 69001 Lyon",
    nda: "84421234567",
    totalSignatures: stagiaires * jours * 2,
    journees: Array.from({ length: jours }, (_, j) => ({
      dateLisible: `${j + 1} juin 2026`,
      horaires: "09:00 – 12:30 et 13:30 – 17:00",
      formateurNom: "Jeanne Formatrice",
      modules: ["Repérer les tâches à confier à l'IA", "Rédiger une demande claire"],
      entetes: ["Matin", "Après-midi"],
      lignes: Array.from({ length: stagiaires }, (_, i) => ({
        nom: `${NOMS[i % NOMS.length]}${i >= NOMS.length ? ` ${Math.floor(i / NOMS.length) + 1}` : ""}`,
        entreprise: "SCI Exemple",
        cases: j === 0 && i % 2 === 0 ? ["Signé 09:04", ""] : ["", ""],
        ancrage: j === 0 && i % 2 === 0 ? `1 · ${EMPREINTE.slice(0, 10)}` : "—",
      })),
      contresignatures: j === 0 ? ["Matin — Jeanne Formatrice, signé 12:32"] : [],
      contresignaturesManquantes: j === 0 ? ["Après-midi"] : [],
    })),
    ...extra,
  };
}

const evaluation = {
  reference: "EVAL-1a2b3c4d",
  nomStagiaire: "Claire Fontaine",
  intituleFormation: "L'IA au quotidien dans votre métier",
  evalueeLe: "02/06/2026 à 16:40",
  tireeLe: "30/12/2026 à 10:00",
  scoreObtenu: 8,
  scoreMax: 9,
  scorePct: 89,
  niveauGlobal: "acquis",
  reussite: true,
  competences: [
    { libelle: "Rédiger une demande claire", note: 3, observations: "Acquis dès le matin." },
    { libelle: "Contrôler une réponse", note: 2 },
    { libelle: "Protéger les données", note: 3 },
  ],
  recommandations: "Garder une liste des demandes qui fonctionnent.",
};

const cas = (
  piece: Piece511,
  nom: string,
  data: Record<string, unknown>,
  identite: OrganismeIdentite = IDENTITE,
): Cas511 => ({ piece, nom, data, identite });

export const CAS_511: readonly Cas511[] = [
  cas("reglement", "normal", reglement),
  cas("reglement", "copie sans NDA", { ...reglement, estCopie: true }, SANS_NDA),
  cas("positionnement", "vierge", positionnement),
  cas("positionnement", "prérempli long", {
    ...positionnement,
    estCopie: true,
    intituleFormation: texteLong(200, "Automatiser les tâches administratives"),
    nomStagiaire: NOM_LONG,
    entreprise: ENTREPRISE_LONGUE,
  }),
  cas("positionnement-rempli", "normal", rempli),
  cas("positionnement-rempli", "long", {
    ...rempli,
    nomStagiaire: NOM_LONG,
    positionnement: {
      ...reponses,
      attentes: texteLong(6000),
      tacheVisee: texteLong(3000),
      outilsUtilises: texteLong(400),
    },
  }),
  cas("positionnement-rempli", "saisie organisme", {
    ...rempli,
    positionnement: {
      ...reponses,
      saisieAdmin: true,
      besoinAdaptation: null,
      saisieOrganisme: {
        objectifsAtteints: texteLong(300),
        pointsForts: null,
        axesAmelioration: null,
        commentaire: "",
      },
    },
  }),
  cas("organisation", "une journée", organisation),
  cas("organisation", "cinq jours longs", {
    ...organisation,
    estCopie: true,
    intitule: texteLong(220, "Automatiser les tâches administratives"),
    lieu: ADRESSE_LONGUE,
    dureeHeures: 35,
    jours: [0, 1, 2, 3, 4].map((i) => jour(i, i !== 2)),
    rythme: "5 journées consécutives, du 01/06/2026 au 05/06/2026.",
  }),
  cas("organisation", "calendrier absent", {
    ...organisation,
    jours: [],
    formateurPrincipal: "",
    estSpecimen: true,
    specimenMotif: "Numéro de déclaration d'activité manquant.",
  }),
  cas("emargement", "1 stagiaire 1 jour", feuille(1, 1)),
  cas("emargement", "15 stagiaires 1 jour", feuille(15, 1)),
  cas("emargement", "15 stagiaires 5 jours", feuille(15, 5)),
  cas("emargement", "50 stagiaires 1 jour", feuille(50, 1)),
  cas("emargement", "50 stagiaires 5 jours", feuille(50, 5)),
  cas("emargement", "1 stagiaire 5 jours", feuille(1, 5)),
  cas(
    "emargement",
    "tirage copie noms longs",
    feuille(3, 1, {
      estCopie: true,
      reimpression:
        "Réimpression à jour du 02/06/2026 à 18:00 (heure de Paris) — pièce d'origine : AXI-DOC-2026-053",
      lieu: ADRESSE_LONGUE,
      journees: [
        {
          ...feuille(3, 1).journees[0]!,
          lignes: [NOM_LONG, NOM_LONG, ""].map((nom) => ({
            nom,
            entreprise: ENTREPRISE_LONGUE,
            cases: ["Signé 09:04 (écart de 40 h) — poste formateur", ""],
            ancrage: `12 · ${EMPREINTE.slice(0, 10)}`,
          })),
        },
      ],
    }),
  ),
  cas("evaluation", "normal", evaluation),
  cas("evaluation", "long", {
    ...evaluation,
    nomStagiaire: NOM_LONG,
    recommandations: texteLong(6000),
    competences: Array.from({ length: 30 }, (_, i) => ({
      libelle: `Compétence ${i + 1} : ${texteLong(90, "Rédiger et contrôler une demande")}`,
      note: ((i % 3) + 1) as 1 | 2 | 3,
      observations: i % 4 === 0 ? texteLong(200) : "",
    })),
  }),
  cas("evaluation", "sans compétence ni recommandation", {
    ...evaluation,
    competences: [],
    recommandations: null,
    reussite: false,
    niveauGlobal: "non_acquis",
  }),
  ...FORMATIONS_V2.map((f) =>
    cas("organisation", `formation ${f.numero}`, { ...organisation, intitule: f.titreFr }),
  ),
  ...FORMATIONS_V2.map((f) =>
    cas("evaluation", `formation ${f.numero}`, {
      ...evaluation,
      intituleFormation: f.titreFr,
      competences: f.objectifsFr.map((o) => ({ libelle: o, note: 3 })),
    }),
  ),
  ...FORMATIONS_V2.map((f) =>
    cas("emargement", `formation ${f.numero}`, {
      ...feuille(12, 2),
      intituleFormation: f.titreFr,
    }),
  ),
];

export function element511(composant: unknown, c: Cas511): React.ReactElement<DocumentProps> {
  return React.createElement(composant as React.ComponentType<Record<string, unknown>>, {
    data: c.data,
    identite: c.identite,
  }) as unknown as React.ReactElement<DocumentProps>;
}
