// Textes de « Factures et relevés » (V10, lot IMP-14). Aucun chiffre ni règle écrite en dur : le
// régime de TVA, le préfixe d'autofacture, la date d'encaissement et le délai de versement viennent
// de `design-v10/regles-affichees.ts` (IMP-02), qui les compare à leur source.
import {
  DEBUT_NUMERO_AUTOFACTURE,
  LIBELLE_COMMISSION_DUE,
  LIBELLE_DATE_AUTOFACTURE,
  LIBELLE_VERSEMENT,
  libelleRegimeTva,
  type RegimeTvaAffiche,
} from "@/features/apporteurs-reseau/design-v10/regles-affichees";

/**
 * Phrase sur la TVA, selon le régime de la fiche. Franchise : « art. 293 B du CGI », jamais « non
 * assujetti ». Régime inconnu : on ne dit RIEN de la TVA des pièces (aucune règle inventée).
 */
export function phraseTva(regime: RegimeTvaAffiche | null | undefined): string {
  if (regime === "franchise_293b")
    return `Votre régime : ${libelleRegimeTva(regime)}. Vos autofactures ne portent pas de TVA.`;
  if (regime === "assujetti")
    return `Votre régime : ${libelleRegimeTva(regime)}. Vos autofactures portent la TVA.`;
  return `Votre régime : ${libelleRegimeTva(regime)}.`;
}

export const TEXTES_FACTURES_V10 = {
  titre: "Factures et relevés",
  intro:
    "Axion-IA.com établit l'autofacture à votre place : c'est la facture que nous rédigeons pour vous, en votre nom.",
  numeroSerie: `Chaque autofacture porte un numéro de la série ${DEBUT_NUMERO_AUTOFACTURE}AAAA-NNNN.`,
  dateEncaissement: `Elle est établie une fois la facture de l'entreprise payée à 100 %, à sa ${LIBELLE_DATE_AUTOFACTURE}.`,
  commissionDue: LIBELLE_COMMISSION_DUE,
  versement: `Le versement se fait ${LIBELLE_VERSEMENT}.`,
  regimeFige: "Chaque pièce garde le régime de TVA qu'elle portait à son émission.",
  piecesTitre: "Mes factures et mes avoirs",
  aucunePiece: "Aucune facture pour l'instant.",
  borne: "Les plus anciennes ne sont pas affichées. Écrivez-nous pour les obtenir.",
  facture: "Facture",
  avoir: "Avoir",
  telechargerPdf: "Télécharger le PDF",
  factureNumero: (numero: string) => `Facture n° ${numero}`,
  avoirNumero: (numero: string) => `Avoir n° ${numero}`,
  emiseLe: (date: string) => `Émise le ${date}`,
} as const;

/** Cartes « Factures et relevés » (lot 3-A). Les montants arrivent déjà formatés. */
export const TEXTES_MONTANTS_PIECES = {
  avoirsDeduits: (montant: string) => `Avoirs déduits : ${montant} hors taxes`,
  netApresAvoirs: (montant: string) => `Net après avoirs : ${montant} hors taxes`,
} as const;
