/** Cas des pièces au dessin charte v3 « formation » (REFONTE-493). Données FICTIVES seulement. */
import React from "react";
import type { DocumentProps } from "@react-pdf/renderer";
import type { OrganismeIdentite } from "../../organisme";
import { IDENTITE } from "./fixtures-documents-formation";

export type Piece493 =
  "convocation" | "programme" | "livret" | "satisfaction" | "satisfaction-remplie" | "grille";

export interface Cas493 {
  readonly piece: Piece493;
  readonly nom: string;
  readonly data: Record<string, unknown>;
  readonly identite: OrganismeIdentite;
}

const NOM_LONG = "Marie-Christine de La Rochebrochard-Villeneuve";
const ENTREPRISE_LONGUE =
  "Fédération interdépartementale des coopératives agricoles et artisanales du Grand Est réunies";
const INTITULE_LONG =
  "Automatiser les tâches administratives avec l'intelligence artificielle dans une petite entreprise";

const SANS_NDA = { ...IDENTITE, nda: "", representantLegalNom: "" } as OrganismeIdentite;

const convocation = {
  numero: "AXI-DOC-2026-043",
  intituleFormation: "L'IA au quotidien dans votre métier",
  dateDebut: "01/06/2026",
  dateFin: "02/06/2026",
  horaires: "09h00–12h30, 13h30–17h00",
  dureeHeures: 14,
  modalite: "présentiel",
  lieu: "5 rue des Docks, 42000 Saint-Étienne",
  nomFormateur: "Sam Formateur",
  contactEmail: "contact@axion-ia.com",
  nomStagiaire: "Claire Fontaine",
  entreprise: "SCI Exemple",
  materielAPrevoir: "Un ordinateur portable et son chargeur.",
  versionTexte: 2,
};

const programme = {
  numero: "AXI-DOC-2026-042",
  intitule: "L'IA au quotidien dans votre métier",
  versionProgramme: "v1",
  dateEdition: "05/05/2026",
  dureeHeures: 14,
  modalite: "Présentiel",
  lieu: "Dans les locaux de l'entreprise",
  publicVise: "Équipes administratives",
  prerequis: "",
  niveau: "Tous niveaux",
  accessibleHandicap: true,
  objectifs: [
    "Repérer les tâches à confier à l'IA",
    "Rédiger une demande claire",
    "Contrôler le résultat obtenu",
  ],
  modules: [
    [
      "Comprendre ce que l'IA fait",
      "Ce que l'IA fait et ne fait pas",
      "Les tâches de votre métier",
    ],
    ["Rédiger une demande claire", "Les bases d'une bonne demande", "Atelier pratique"],
    ["Contrôler une réponse", "Repérer une erreur", "Atelier de correction"],
    ["Protéger les données", "Ce qui ne se partage pas", "Mise en situation finale"],
  ].map(([titre, a, b], i) => ({
    titre: `Module ${i + 1} — ${titre}`,
    dureeMin: 210,
    sequences: [
      { titre: a, dureeMin: 90 },
      { titre: b, dureeMin: 120 },
    ],
  })),
  methodesPedagogiques: "Apports courts, ateliers pratiques et mises en situation.",
  moyensTechniques: "Un ordinateur portable par stagiaire.",
  ressourcesPedagogiques: ["Support de formation remis en PDF", "Grille de demandes types"],
  modalitesEvaluation: "Quiz final et mise en situation notée.",
  sanction: "Attestation de fin de formation",
  referentHandicapEmail: "handicap@axion-ia.com",
};

const livret = {
  numero: "AXI-LA-2026-001",
  contactPedagogique: {
    nomPrenom: "Alex Dirigeant",
    email: "contact@axion-ia.com",
    telephone: "+33 4 00 00 00 00",
  },
  contactAdministratif: { nomPrenom: "Camille Admin", email: "admin@axion-ia.com" },
  dateVersion: "05/05/2026",
  versionTexte: 2,
  formulaireReclamationActif: true,
};

const satisfaction = {
  numero: "AXI-DOC-2026-044",
  intituleFormation: "L'IA au quotidien dans votre métier",
  dateSession: "02/06/2026",
};

const remplie = {
  reference: "SAT-ABC123",
  moment: "chaud",
  nomStagiaire: "Claire Fontaine",
  intituleFormation: "L'IA au quotidien dans votre métier",
  debutSession: "01/06/2026 09h00",
  finSession: "02/06/2026 17h00",
  reponduLe: "02/06/2026 17h05",
  tireeLe: "30/12/2026 10h00",
  saisieOrganisme: false,
  noteGlobale: 5,
  commentaire: "Très utile.",
  objectifsAtteints: null,
  pointsForts: null,
  axesAmelioration: null,
};

const grille = {
  numero: "AXI-DOC-2026-045",
  intituleFormation: "L'IA au quotidien dans votre métier",
  dateEvaluation: "02/06/2026",
  typeEvaluation: "finale",
  nomFormateur: "Sam Formateur",
  nomStagiaire: "Claire Fontaine",
  competences: [
    { libelle: "Rédiger une demande claire", note: 3, observations: "Acquis dès le matin." },
    { libelle: "Contrôler une réponse", note: 2 },
    { libelle: "Protéger les données", note: 3 },
  ],
  recommandations: "Poursuivre la pratique sur les courriers.",
};

const cas = (
  piece: Piece493,
  nom: string,
  data: Record<string, unknown>,
  identite: OrganismeIdentite = IDENTITE,
): Cas493 => ({ piece, nom, data, identite });

export const CAS_493: readonly Cas493[] = [
  cas("convocation", "presentiel", convocation),
  cas("convocation", "distanciel", {
    ...convocation,
    modalite: "distanciel",
    lieu: undefined,
    outilVisio: "Zoom",
    mentionLienVisio: "Lien envoyé avant la formation",
    idReunion: "123 456 789",
    contactTelephone: "+33 4 00 00 00 00",
    financement: "opco",
    numeroOrdrePriseEnCharge: "PC-2026-0042",
  }),
  cas(
    "convocation",
    "long-specimen",
    {
      ...convocation,
      estCopie: true,
      intituleFormation: INTITULE_LONG,
      nomStagiaire: NOM_LONG,
      entreprise: ENTREPRISE_LONGUE,
      materielAPrevoir:
        "Un ordinateur portable et son chargeur, un accès à votre messagerie professionnelle et un exemple de document à traiter.",
    },
    SANS_NDA,
  ),
  cas("convocation", "essai", { ...convocation, numero: "AXI-ESSAI-2026-001" }),
  cas("programme", "complet", programme),
  cas("programme", "sans-module", {
    ...programme,
    modules: [],
    objectifs: [],
    ressourcesPedagogiques: undefined,
    accessibleHandicap: false,
    niveau: undefined,
    versionProgramme: undefined,
    moyensTechniques: undefined,
  }),
  cas(
    "programme",
    "long-specimen",
    { ...programme, estSpecimen: true, estCopie: true, intitule: INTITULE_LONG },
    SANS_NDA,
  ),
  cas("livret", "v2", livret),
  cas("livret", "v1", { ...livret, versionTexte: undefined, contactAdministratif: undefined }),
  cas("livret", "long", {
    ...livret,
    estCopie: true,
    formulaireReclamationActif: false,
    contactPedagogique: { nomPrenom: NOM_LONG, email: "contact@axion-ia.com" },
  }),
  cas("livret", "sans-referent", { ...livret, seminaire: true }, {
    ...SANS_NDA,
    referentHandicapNom: "",
  } as OrganismeIdentite),
  cas("satisfaction", "vierge", satisfaction),
  cas(
    "satisfaction",
    "long",
    { ...satisfaction, intituleFormation: INTITULE_LONG, nomStagiaire: NOM_LONG, estCopie: true },
    SANS_NDA,
  ),
  cas("satisfaction-remplie", "chaud", remplie),
  cas("satisfaction-remplie", "saisie-organisme", {
    ...remplie,
    moment: "froid",
    saisieOrganisme: true,
    noteGlobale: null,
    commentaire: null,
    pointsForts: "Atelier pratique",
  }),
  cas("grille", "notee", grille),
  cas(
    "grille",
    "vierge-longue",
    {
      ...grille,
      typeEvaluation: "initiale",
      nomStagiaire: NOM_LONG,
      competences: Array.from({ length: 12 }, (_, i) => ({
        libelle: `Compétence ${i + 1} : ${INTITULE_LONG}`,
      })),
      recommandations: undefined,
    },
    SANS_NDA,
  ),
];

export function element493(C: unknown, c: Cas493): React.ReactElement<DocumentProps> {
  return React.createElement(C as React.ComponentType<Record<string, unknown>>, {
    data: c.data,
    identite: c.identite,
  }) as unknown as React.ReactElement<DocumentProps>;
}

/** Mots d'un texte : lettres et chiffres, minuscules (apostrophes et ponctuation ignorées). */
export const mots = (texte: string): string[] =>
  [...new Set(texte.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].sort();
