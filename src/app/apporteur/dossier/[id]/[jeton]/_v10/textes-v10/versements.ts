/** Versements et factures (lot ESPACE COUV 1). Aucun taux ni montant écrit ici. */
import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { PIECES_VIGILANCE } from "@/features/apporteurs-reseau/regles-dossier";

import { ADRESSE_CONTACT } from "../../textes";

/** Un libellé simple par motif de refus de la console, jamais le texte libre de l'équipe. */
const MOTIFS_REFUS: Readonly<Record<string, string>> = {
  montant: "le montant n'est pas le bon",
  tva: "la TVA n'est pas la bonne",
  mentions: "il manque des mentions",
  numero: "le numéro ne convient pas",
  illisible: "le fichier est illisible",
  mauvaise_personne: "elle n'est pas au bon nom",
};

export type PieceDeVersement = (typeof PIECES_VIGILANCE)[number];

const PIECES: Readonly<Record<PieceDeVersement, string>> = {
  vigilance: "votre attestation de vigilance",
  immatriculation: "votre justificatif d'immatriculation",
};

export const TEXTES_VERSEMENTS_V10 = {
  /** À la personne de confirmer (24 heures), ou à nous de répondre : jamais l'un pour l'autre. */
  gel: {
    a_confirmer:
      "Confirmez votre nouveau compte bancaire : cliquez sur le bouton de l'e-mail dans les 24 heures. Vos versements attendent. Vos commissions restent enregistrées.",
    confirmee:
      "Vous changez de compte bancaire : vos versements sont en attente de notre réponse. Vos commissions restent enregistrées.",
  } satisfies Record<NonNullable<EspaceCommissionsVue["virementsGeles"]>, string>,
  versementIndisponible: "Prochain versement : information indisponible pour le moment.",
  contenu: "Ce que contient ce versement",
  suivants: "Les versements d'après",
  factureRefusee: (motif: string) =>
    `Votre facture est à refaire : ${MOTIFS_REFUS[motif] ?? "écrivez-nous pour en connaître la raison"}. Renvoyez-la à ${ADRESSE_CONTACT}.`,
  aRefaire: "Facture à refaire",
  contenuFactureTitre: "Ce que votre facture doit contenir",
  contenuFacture: [
    "Votre nom, votre adresse et votre numéro SIREN.",
    "Le nom, l'adresse et le numéro SIREN d'Axion-IA.com.",
    "Un numéro de facture et une date.",
    "Le nom du challenge et de la prime.",
    "Le montant hors taxes, puis la TVA, ou la mention de franchise de TVA.",
    "L'échéance et les pénalités de retard.",
  ],
  payeeLe: (le: string) => `Payée par le client le ${le}.`,
  deposerPieces: "Déposer mes pièces",
  /** Les deux pièces de `PIECES_VIGILANCE` bloquent le versement : seules celles qui manquent sont dites. */
  piecesAttendues: (manquantes: readonly PieceDeVersement[]) =>
    `${manquantes.length > 1 ? "Des pièces manquent" : "Une pièce manque"} pour vous verser : ${manquantes.map((p) => PIECES[p]).join(" et ")}.`,
  /** La phrase d'une prime, une fois les pièces déposées. */
  piecesEnVerification: (phrase: string) =>
    phrase.replace("quand nous aurons aussi vos pièces", "quand nous aurons vérifié vos pièces"),
  piecesRecues: "Nous avons reçu vos pièces. Nous les vérifions avant de vous verser.",
  aFaireReglement: "Un règlement de challenge attend votre accord",
  aFaireFacture: "Envoyez votre facture pour votre prime",
  aFaireRefaire: "Refaites votre facture pour votre prime",
  versementsTitre: "Mes versements",
  versementDe: (mois: string) => `Versement de ${mois}`,
  /** « Versé le A », « Versé le A et le B », « Versé le A, le B et le C ». */
  versesLe: (dates: readonly string[]) =>
    `Versé le ${dates.length > 1 ? `${dates.slice(0, -1).join(", le ")} et le ${dates.at(-1)}` : dates.join("")}`,
  totalVire: (montant: string) => `Total viré : ${montant}`,
  totalSurLeReleve: "Le total figurera sur le relevé du mois.",
  facturesDedans: "Factures de ce versement",
  parrainContact: `Écrivez-nous son nom et son adresse e-mail à ${ADRESSE_CONTACT}, avant sa signature.`,
} as const;
