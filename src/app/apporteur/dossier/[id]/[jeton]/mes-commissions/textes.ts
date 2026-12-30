// Les TEXTES de la page « Mes commissions » (lecture seule). Vouvoiement. Un seul fichier, mot
// pour mot celui du plan « espace-commissions » §10 (à faire relire par la direction).
// Aucune promesse de gain, aucun objectif, compteur, classement ni compte à rebours.

import type { EtatAffiche } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { ADRESSE_CONTACT } from "../textes";

export const TEXTES_COMMISSIONS = {
  titre: "Mes commissions",
  sousTitre: "L'état de vos présentations et de vos commissions.",
  retour: "← Retour à mon espace",
  virementTitre: "Virement à venir",
  entreprisesTitre: "Mes entreprises",
  horsEntrepriseTitre: "Hors entreprise",
  piecesTitre: "Mes factures et mes avoirs",
  aucuneEntreprise: "Aucune entreprise présentée.",
  aucuneFacture: "Aucune facture pour l'instant.",
  borne: "Les plus anciennes ne sont pas affichées. Écrivez-nous pour les obtenir.",
  commentTitre: "Comment lire cette page",
  comment: [
    "Votre commission est due quand le client a payé toute sa commande.",
    "Nous établissons alors la facture à votre nom et nous faisons le virement au plus tard 30 jours après ce paiement.",
    "Si le client est remboursé, la commission est ajustée au prorata du remboursement ; si elle vous a déjà été versée, elle est reprise.",
    "La facture en PDF est la pièce qui fait foi.",
  ],
  grille: "Grille des commissions",
  // Relevé mensuel (lot 6) : récapitulatif d'information, JAMAIS une facture.
  relevesTitre: "Mes relevés mensuels",
  relevesPhrase:
    "Au début de chaque mois, vous recevez aussi un relevé récapitulatif du mois précédent.",
  relevePasUneFacture:
    "Un relevé est un récapitulatif, qui n'est pas une facture : vos factures restent les pièces qui font foi.",
  releveDu: (mois: string) => `Relevé de ${mois}`,
  releveRectificatif: (mois: string, k: number) => `Relevé rectificatif n° ${k} de ${mois}`,
  telechargerReleve: (n: string) => `Télécharger le relevé ${n}`,
  presentee: (d: string) => `Présentée le ${d}`,
  validee: (d: string) => `Validée le ${d}`,
  commission: (m: string) => `Commission : ${m} hors taxes`,
  prime: (m: string) => `Prime : ${m} hors taxes`,
  piecesAussi:
    "Nous attendons aussi votre attestation de vigilance et votre justificatif d'immatriculation. Vous pouvez les déposer depuis votre espace.",
  factureDu: (n: string, d: string) => `Facture n° ${n} du ${d}`,
  avoirDu: (n: string) => `Avoir n° ${n}`,
  echeance: (d: string) => `Échéance indiquée sur la facture : ${d}`,
  netApresAvoirs: "Montant net, après déduction des avoirs éventuels.",
  assujetti: (ht: string, tva: string, ttc: string) =>
    `${ht} hors taxes · TVA 20 % : ${tva} · ${ttc} toutes taxes comprises`,
  franchise: (ht: string) =>
    `${ht} hors taxes · TVA non applicable, article 293 B du code général des impôts`,
  montantEnVerification: "Montant en vérification",
  telechargerFacture: (n: string) => `Télécharger la facture ${n}`,
  telechargerAvoir: (n: string) => `Télécharger l'avoir ${n}`,
  parrainage: (n: string, m: string | null, etat: string) =>
    `Parrainage · facture n° ${n}${m ? ` · ${m} hors taxes` : ""} · ${etat}`,
} as const;

/** Versement mensuel, contrat 2.13 : « Comment lire cette page » dit la date du contrat. */
export const COMMENT_AU_DIX: readonly string[] = TEXTES_COMMISSIONS.comment.map((l) =>
  l.replace(
    "nous faisons le virement au plus tard 30 jours après ce paiement.",
    "nous faisons un seul virement par mois, au plus tard le 10 du mois qui suit ce paiement.",
  ),
);

export interface DonneesEtat {
  facture: string | null;
  factureLe: string | null;
  echeanceLe: string | null;
  verseeLe: string | null;
  avoir: string | null;
  montant: string | null;
  motifManquant?: string | null;
  /** La prime attend aussi des pièces : aucun délai n'est promis. */
  piecesAttendues?: true | undefined;
  /** Aucune date de versement ne se promet (virements gelés, examen) : la phrase s'arrête avant. */
  sansDate?: boolean | undefined;
  /** Versement mensuel allumé et contrat 2.13 : le délai d'une prime facturée par la personne. */
  auDix?: boolean | undefined;
  /** La carte « votre accord » est proposée plus haut sur la page : la ligne ne demande pas que la facture. */
  accordPossible?: true | undefined;
}

const delaiFactureRecue = (auDix: boolean | undefined): string =>
  auDix
    ? "au plus tard le 10 du mois qui suit sa réception"
    : "au plus tard 30 jours après sa réception";

/**
 * Facture DÉJÀ reçue : envoyée avant l'avenant, elle garde ses 30 jours (avenant, 6.4), et le 10 du mois
 * suivant peut tomber plus tard. Le jour de réception n'est pas lu ici : aucune date n'est promise.
 */
const delaiFactureDejaRecue = (auDix: boolean | undefined): string =>
  auDix ? "dans le délai prévu par votre contrat" : delaiFactureRecue(false);

export function texteEtat(etat: EtatAffiche, d: DonneesEtat): string | null {
  switch (etat) {
    case "suspendue":
      return "Suspendue : le client conteste la prestation. Nous vous avons écrit à ce sujet.";
    case "suspendue_paiement":
      return "Suspendue : le paiement du client n'a pas abouti. Elle reprendra une fois le paiement reçu.";
    case "suspendue_recompte":
      return "Suspendue : nous vérifions le nombre de Journées IA comptées.";
    case "facturee":
      return `Commission due · facture n° ${d.facture ?? ""}${d.factureLe ? ` du ${d.factureLe}` : ""}${d.echeanceLe ? ` · échéance indiquée sur la facture : ${d.echeanceLe}` : ""}`;
    case "a_preciser":
      return "Payée par le client. Montant en cours de calcul.";
    case "en_attente_pieces":
      return "Nous attendons votre attestation de vigilance et votre justificatif d'immatriculation. Vous pouvez les déposer depuis votre espace.";
    case "en_attente_fiche":
      return "Il nous manque une information pour établir votre facture. Écrivez-nous.";
    case "en_attente_fiche_solde_negatif":
      return "Une reprise reste à déduire avant le prochain versement.";
    case "due":
      return "Commission due. Facture en préparation.";
    case "versee":
      return d.verseeLe ? `Réglée le ${d.verseeLe}` : "Réglée";
    case "sans_commission":
      return "Cette prestation ne donne pas de commission.";
    case "reprise_a_deduire":
      return `Reprise de ${d.montant ?? "—"} hors taxes : elle sera déduite de vos prochaines commissions.`;
    case "reprise_deduite":
      return `Reprise de ${d.montant ?? "—"} hors taxes, déduite${d.avoir ? ` · avoir n° ${d.avoir}` : ""}`;
    case "annulee":
      return "Annulée";
    case "retenue":
      return `Retenue.${d.avoir ? ` Un avoir n° ${d.avoir} l'annule.` : ""} Nous vous avons écrit à ce sujet.`;
    case "facture_a_envoyer":
      if (d.accordPossible)
        return `Prime validée. Donnez votre accord plus haut sur cette page, ou envoyez-nous votre facture à ${ADRESSE_CONTACT}.`;
      if (d.sansDate) return `Prime validée. Envoyez-nous votre facture à ${ADRESSE_CONTACT}.`;
      return d.piecesAttendues
        ? `Prime validée. Envoyez-nous votre facture à ${ADRESSE_CONTACT}. Nous ferons le virement quand nous aurons aussi vos pièces.`
        : `Prime validée. Envoyez-nous votre facture à ${ADRESSE_CONTACT} : nous la payons ${delaiFactureRecue(d.auDix)}, ou plus tôt si le règlement du challenge le prévoit.`;
    case "facture_a_controler":
      if (d.sansDate) return "Prime validée. Nous avons reçu votre facture.";
      return d.piecesAttendues
        ? "Prime validée. Nous avons reçu votre facture. Nous ferons le virement quand nous aurons aussi vos pièces."
        : `Prime validée. Nous avons reçu votre facture et nous la vérifions. Nous la payons ${delaiFactureDejaRecue(d.auDix)}, ou plus tôt si le règlement du challenge le prévoit.`;
    case "masquee":
      return null;
  }
}
