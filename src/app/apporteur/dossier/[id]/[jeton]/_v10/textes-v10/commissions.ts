/**
 * Textes visibles de « Mes commissions » (E-05) du nouveau design de l'espace, et « Pourquoi ce montant ? ».
 * Les phrases d'état et de virement viennent du fichier de l'ancienne page (`mes-commissions/textes.ts`) :
 * mêmes mots, relus par la direction. Aucun taux, aucun identifiant, aucun montant écrit ici.
 */
import { SOUS_ONGLETS } from "../../textes-espace";

export { texteEtat, TEXTES_COMMISSIONS as TEXTES_ANCIENS } from "../../mes-commissions/textes";

export const TEXTES_COMMISSIONS_V10 = {
  titre: "Mes commissions",
  sousTitre: "Ce que vous allez recevoir, et quand.",
  etiquetteOnglets: SOUS_ONGLETS.titre,
  onglets: {
    avenirEtVerse: "À venir et versé",
    activite: "Mon activité",
    factures: "Factures et relevés",
    grille: "Grille",
  },
  prochainVersement: "Prochain versement",
  autreVersement: "Virement à venir",
  hors: "hors taxes",
  avenirTitre: "À venir",
  verseTitre: "Versé",
  sansCommissionTitre: "Entreprises sans commission pour l'instant",
  pourquoi: "Pourquoi ce montant ?",
  pastille: {
    versee: "Versée",
    facturee: "Facture émise",
    due: "Commission due",
    autre: "En cours",
  },
  tiroir: {
    prestation: "Prestation",
    commission: "Commission",
    paiement: "Paiement",
    origine: "Origine",
    versement: "Versement",
  },
  prestationDe: (nature: string | null, entreprise: string) =>
    nature ? `${nature} pour ${entreprise}` : `Prestation vendue à ${entreprise}`,
  prestationParrainage: "Parrainage",
  commissionContrat: (montant: string) => `${montant} hors taxes, comme le prévoit votre contrat.`,
  paiementOui: "L'entreprise a réglé sa facture en entier.",
  origineVous: (le: string) => `Vous avez présenté cette entreprise le ${le}.`,
  origineParrainage: "Commission de parrainage.",
  versementAVenir: "À venir.",
  videTitre: "Vos commissions apparaîtront ici",
  videPhrase: "Dès qu'une entreprise que vous avez présentée aura réglé sa facture.",
  commentTitre: "Comment lire cette page",
} as const;

/** Mise en forme seulement (aucun calcul) : les mêmes que l'ancienne page. */
export const dateLongue = (d: Date): string =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

export const euros = (cents: number): string =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
