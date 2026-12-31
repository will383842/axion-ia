/** Cas des pièces au dessin « prestige » (REFONTE-483). Données FICTIVES seulement. */
import type { AttestationData } from "../attestation";
import type { AttestationPartielleData } from "../attestation-partielle";
import type { CertificatRealisationData } from "../certificat-realisation";
import type { OrganismeIdentite } from "../../organisme";
import { IDENTITE } from "./fixtures-documents-formation";

/** 64 caractères hexadécimaux, comme `makeQrToken`, manifestement factices. */
export const JETON = "0123456789abcdef".repeat(4);
const COMPETENCES = [
  "Rédiger une demande claire à l'IA",
  "Contrôler et corriger une réponse",
  "Protéger les données de l'entreprise",
  "Repérer les tâches à confier à l'IA",
  "Préparer un modèle de courrier réutilisable",
  "Résumer un long document sans le déformer",
  "Vérifier les sources citées par un assistant",
  "Organiser ses dossiers pour qu'une automatisation les lise",
  "Expliquer à son équipe ce que l'IA peut et ne peut pas faire",
  "Mesurer le temps passé sur une tâche avant et après",
];

const NOM_LONG = { nom: "de La Rochebrochard-Villeneuve", prenom: "Marie-Christine" };
const ENTREPRISE_LONGUE =
  "Fédération interdépartementale des coopératives agricoles et artisanales du Grand Est réunies";
const INTITULE_LONG =
  "Automatiser les tâches administratives avec l'intelligence artificielle dans une petite entreprise";

const attestation = (
  competences: number,
  autre: Partial<AttestationData> = {},
): AttestationData => ({
  numero: "AXI-ATT-2026-001",
  dateEmission: "06/06/2026",
  identite: IDENTITE,
  beneficiaire: {
    nom: "Fontaine",
    prenom: "Claire",
    entreprise: "Atelier Fictif",
    fonction: "Responsable administrative",
  },
  formation: {
    intitule: "L'IA au quotidien dans votre métier",
    objectifs:
      "Repérer les tâches à confier à l'IA, rédiger une demande claire, contrôler le résultat obtenu.",
    dureeHeures: 14,
    dateDebut: "01/06/2026",
    dateFin: "02/06/2026",
    modalite: "presentiel",
    formateur: "Sam Formateur",
  },
  resultats: {
    heuresSuivies: 13.5,
    heuresTotales: 14,
    evaluationObtenue: "Réussite — score 88 %",
    competencesAcquises: COMPETENCES.slice(0, competences).join(", "),
    competencesListe: COMPETENCES.slice(0, competences),
    competencesReserves: "Partiellement acquis : automatisation",
  },
  qrToken: JETON,
  ...autre,
});

const base = attestation(4);
const sansNda: OrganismeIdentite = { ...IDENTITE, nda: "" };
const sansSignataire: OrganismeIdentite = {
  ...IDENTITE,
  representantLegalNom: "",
  representantLegalQualite: "",
};
const plusieursDates = { dateDebut: "01/06/2026, 08/06/2026, 15/06/2026", dateFin: "29/06/2026" };
const longue = attestation(10, {
  beneficiaire: {
    ...NOM_LONG,
    entreprise: ENTREPRISE_LONGUE,
    fonction: "Responsable administrative et financière",
  },
  formation: {
    ...base.formation,
    intitule: INTITULE_LONG,
    objectifs: `${base.formation.objectifs} ${base.formation.objectifs} ${base.formation.objectifs}`,
  },
});

const partielle = (suivies: number, a: AttestationData = base): AttestationPartielleData => ({
  ...a,
  numero: "AXI-ATT-2026-002",
  resultats: {
    heuresSuivies: suivies,
    heuresTotales: 14,
    ...(suivies > 0 ? { evaluationObtenue: "Non validée — score 40 %" } : {}),
    competencesPartiellesValidees:
      suivies > 0 ? COMPETENCES[0]! : "Évaluation des acquis non réalisée",
    ...(suivies > 0 ? { competencesListe: [COMPETENCES[0]!] } : {}),
    competencesReserves: "Non évalués : automatisation",
  },
});

const certificat = (autre: Partial<CertificatRealisationData> = {}): CertificatRealisationData => ({
  numero: "AXI-CERT-2026-001",
  dateEmission: "06/06/2026",
  identite: IDENTITE,
  entreprise: {
    raisonSociale: "Atelier Fictif",
    siret: "98765432100011",
    adresse: "10 avenue du Client, 42000 Saint-Étienne",
  },
  stagiaire: { nom: "Fontaine", prenom: "Claire", fonction: "Responsable administrative" },
  intituleAction: "L'IA au quotidien dans votre métier",
  dateDebut: "01/06/2026",
  dateFin: "02/06/2026",
  dureeHeures: 13.5,
  modalite: "presentiel",
  qrToken: JETON,
  ...autre,
});

const certificatLong = certificat({
  stagiaire: { ...NOM_LONG, fonction: "Responsable administrative et financière" },
  entreprise: {
    raisonSociale: ENTREPRISE_LONGUE,
    siret: "98765432100011",
    adresse:
      "Bâtiment B, Zone d'activités des Trois Vallées, 1245 boulevard de la Liberté, 42100 Saint-Étienne Cedex 2",
  },
  intituleAction: INTITULE_LONG,
  modalite: "hybride",
});

/** La même pièce sans jeton de vérification (champ absent, pas `undefined`). */
function sansJeton<T extends { qrToken?: string }>(data: T): T {
  const copie = { ...data };
  delete copie.qrToken;
  return copie;
}

export interface CasPrestige {
  readonly piece: "attestation" | "partielle" | "certificat";
  readonly nom: string;
  readonly data: AttestationData | AttestationPartielleData | CertificatRealisationData;
}

export const CAS_PRESTIGE: readonly CasPrestige[] = [
  { piece: "attestation", nom: "courant", data: attestation(3) },
  { piece: "attestation", nom: "une-competence", data: attestation(1) },
  { piece: "attestation", nom: "quatre-competences", data: base },
  { piece: "attestation", nom: "dix-competences-tout-long", data: longue },
  {
    piece: "attestation",
    nom: "sans-nda-sans-signataire",
    data: attestation(3, { identite: { ...sansSignataire, nda: "" } }),
  },
  {
    piece: "attestation",
    nom: "specimen",
    data: attestation(3, { identite: sansNda, estSpecimen: true }),
  },
  {
    piece: "attestation",
    nom: "copie-plusieurs-dates",
    data: attestation(3, { estCopie: true, formation: { ...base.formation, ...plusieursDates } }),
  },
  { piece: "partielle", nom: "partielle", data: partielle(9) },
  { piece: "partielle", nom: "aucune-heure", data: partielle(0) },
  { piece: "partielle", nom: "tout-long", data: partielle(9, longue) },
  { piece: "certificat", nom: "courant", data: certificat() },
  { piece: "certificat", nom: "tout-long", data: certificatLong },
  {
    piece: "certificat",
    nom: "sans-nda-sans-signataire",
    data: certificat({ identite: { ...sansSignataire, nda: "" } }),
  },
  {
    piece: "certificat",
    nom: "specimen-tout-long",
    data: { ...certificatLong, estSpecimen: true },
  },
  { piece: "certificat", nom: "copie", data: certificat({ estCopie: true }) },
  // REFONTE-501 — bandeau ESSAI sur les trois pièces, et certificat courant d'un organisme certifié.
  {
    piece: "attestation",
    nom: "essai",
    data: attestation(3, { numero: "AXI-ATT-ESSAI-2026-3F9A0C" }),
  },
  {
    piece: "partielle",
    nom: "essai",
    data: { ...partielle(9), numero: "AXI-ATT-ESSAI-2026-4B1D2E" },
  },
  {
    piece: "certificat",
    nom: "essai",
    data: certificat({ numero: "AXI-CERT-ESSAI-2026-5C2E3F" }),
  },
  {
    piece: "certificat",
    nom: "essai-tout-long",
    data: { ...certificatLong, numero: "AXI-CERT-ESSAI-2026-6D3F4A" },
  },
  {
    piece: "certificat",
    nom: "courant-qualiopi",
    data: certificat({ identite: { ...IDENTITE, qualiopi: "QUA-2026-000123" } }),
  },
  // REFONTE-495 — champs facultatifs absents, sans évaluation, compétences en phrase.
  {
    piece: "attestation",
    nom: "sans-facultatifs",
    data: sansJeton(
      attestation(3, {
        beneficiaire: { nom: "Fontaine", prenom: "Claire" },
      }),
    ),
  },
  {
    piece: "attestation",
    nom: "sans-evaluation",
    data: attestation(3, {
      resultats: {
        heuresSuivies: 14,
        heuresTotales: 14,
        competencesAcquises: "Évaluation des acquis non réalisée",
      },
    }),
  },
  {
    piece: "attestation",
    nom: "competences-en-phrase",
    data: attestation(3, {
      resultats: {
        heuresSuivies: 13.5,
        heuresTotales: 14,
        evaluationObtenue: "Réussite — score 88 %",
        competencesAcquises: COMPETENCES.slice(0, 3).join(", "),
      },
    }),
  },
  {
    piece: "partielle",
    nom: "sans-facultatifs",
    data: sansJeton({
      ...partielle(9),
      beneficiaire: { nom: "Fontaine", prenom: "Claire" },
    }),
  },
  {
    piece: "certificat",
    nom: "sans-facultatifs",
    data: sansJeton(
      certificat({
        entreprise: { raisonSociale: "Atelier Fictif" },
        stagiaire: { nom: "Fontaine", prenom: "Claire" },
      }),
    ),
  },
];
