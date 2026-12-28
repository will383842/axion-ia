/** Versements et factures (lot ESPACE COUV 1). Aucun taux ni montant écrit ici. */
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

export const TEXTES_VERSEMENTS_V10 = {
  gel: "Vous changez de compte bancaire : vos virements sont en attente de notre réponse. Vos commissions restent enregistrées.",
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
  deposerAttestation: "Déposer mon attestation",
  attestationAttendue: "Une pièce manque pour vous verser : votre attestation de vigilance.",
  aFaireReglement: "Un règlement de challenge attend votre accord",
  aFaireFacture: "Envoyez votre facture pour votre prime",
  aFaireRefaire: "Refaites votre facture pour votre prime",
  versementsTitre: "Mes versements",
  versementDe: (mois: string) => `Versement de ${mois}`,
  versesLe: (dates: string) => `Versé le ${dates}`,
  totalVire: (montant: string) => `Total viré : ${montant}`,
  totalSurLeReleve: "Le total figurera sur le relevé du mois.",
  facturesDedans: "Factures de ce versement",
  parrainContact: `Écrivez-nous son nom et son adresse e-mail à ${ADRESSE_CONTACT}, avant sa signature.`,
} as const;
