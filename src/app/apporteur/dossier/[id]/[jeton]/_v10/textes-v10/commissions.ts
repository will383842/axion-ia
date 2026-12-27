/**
 * Textes visibles de « Mes commissions » (E-05) du nouveau design de l'espace, et « Pourquoi ce montant ? ».
 * Les phrases d'état et de virement viennent du fichier de l'ancienne page (`mes-commissions/textes.ts`) :
 * mêmes mots, relus par la direction. Aucun taux, aucun identifiant, aucun montant écrit ici.
 */
import { SOUS_ONGLETS } from "../../textes-espace";

import type { MotifEcart } from "@/features/apporteurs-reseau/challenge-pourquoi";

import {
  LIBELLE_COMMISSION_DUE,
  LIBELLE_VERSEMENT,
  PIECES_DEMANDEES_LIBELLE,
  VERSEMENT_BLOQUE_LIBELLE,
  dateLimiteVersement,
} from "@/features/apporteurs-reseau/design-v10/regles-affichees";

import {
  texteEtat as texteEtatAncien,
  TEXTES_COMMISSIONS as TEXTES_ANCIENS_BRUTS,
  type DonneesEtat,
} from "../../mes-commissions/textes";

type EtatCommission = Parameters<typeof texteEtatAncien>[0];

/**
 * Les phrases d'état de l'ancienne page, mot pour mot, sauf celles qui disaient « reprise » : le nouveau
 * design n'emploie ni ce mot ni « prorata » (décision du fondateur). Aucun montant ne change.
 */
export function texteEtat(etat: EtatCommission, d: DonneesEtat): string | null {
  switch (etat) {
    case "en_attente_fiche_solde_negatif":
      return "Une Journée ne compte plus : son montant reste à déduire avant le prochain versement.";
    case "reprise_a_deduire":
      return `Journée qui ne compte plus : ${d.montant ?? "—"} hors taxes, à déduire de vos prochaines commissions.`;
    case "reprise_deduite":
      return `Journée qui ne compte plus : ${d.montant ?? "—"} hors taxes, déduit${d.avoir ? ` · avoir n° ${d.avoir}` : ""}`;
    default:
      return texteEtatAncien(etat, d);
  }
}

/** Les textes de l'ancienne page, sauf « Comment lire cette page » : « reprise » et « prorata » en sont absents. */
export const TEXTES_ANCIENS = {
  ...TEXTES_ANCIENS_BRUTS,
  comment: [
    LIBELLE_COMMISSION_DUE,
    `Nous établissons alors la facture à votre nom et nous versons la commission ${LIBELLE_VERSEMENT}.`,
    // Phrase EXACTE du fondateur (verrouillée par `aucun-mot-interdit-argent-v10.spec.tsx`) : non modifiée ici.
    "Dans presque tous les cas, rien ne change : votre prime est versée à la date écrite. Seule exception, rare : le client demande à être remboursé dans les 30 jours qui suivent la remise de son rapport, et Axion-IA.com accepte. Cette Journée ne compte alors plus.",
    "La facture en PDF est la pièce qui fait foi.",
  ],
} as const;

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
    deduite: "Déjà déduite",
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
  versementAVenir: `À venir, ${LIBELLE_VERSEMENT}.`,
  /** Ligne « Versement » du chiffre clé : le libellé neutre, jamais un jour du mois. */
  virementGroupe: `Versement ${LIBELLE_VERSEMENT}.`,
  /** Une date n'est montrée que si elle ne dépasse pas l'encaissement + 30 jours (voir `dateAffichable`). */
  auPlusTardLe: (le: string) => `Au plus tard le ${le}.`,
  /** Étiquette d'origine d'une Journée IA (lot 5-E8, challenges 2027). Aucun pourcentage, aucune promesse. */
  etiquetteOrigine: {
    trouvee_par_apporteur:
      "Apportée par vous : elle compte pour les challenges 2027 si les conditions du règlement sont réunies.",
    trouvee_par_axion:
      "Trouvée par Axion-IA.com : payée selon votre contrat, elle ne compte pas pour les challenges 2027.",
    a_verifier: "Origine de cette vente : à vérifier.",
  },
  sansDateDeVersement: "Aucune date de versement pour le moment.",
  venteAxion: "Cette vente-ci a été trouvée par Axion-IA.com.",
  /** « Pourquoi ce montant ? » d'une prime de challenge (lot 5-E8). */
  prime: {
    challenge: "Challenge",
    niveau: "Niveau atteint",
    niveauDe: (n: number, montant: string) =>
      `À partir de ${n} ${n > 1 ? "Journées IA comptées" : "Journée IA comptée"} : ${montant} hors taxes en tout.`,
    total: "Prime en tout",
    montant: (montant: string) => `${montant} hors taxes.`,
    comptees: (n: number) => `Journées IA comptées : ${n}`,
    facture: (le: string, n: number) =>
      `Facture du ${le} : ${n} ${n > 1 ? "Journées IA" : "Journée IA"}`,
    cetteLigne: "Cette ligne",
    part: (montant: string) => `${montant} hors taxes, une partie de cette prime.`,
    retirees: "Comptées alors, plus maintenant",
    ajoutees: "Comptées depuis",
    ecartees: "Non comptées",
    ecartee: (le: string, motif: string) => `Facture du ${le} : ${motif}`,
    sansTitre: "Prime de challenge",
    motifs: {
      hors_periode: "hors de la période du challenge",
      auto_achat: "commandée par vous ou votre propre entreprise",
      trouvee_par_axion: "trouvée par Axion-IA.com",
      prix_sous_minimum: "prix sous le minimum du règlement",
      prix_illisible: "à vérifier par Axion-IA.com",
      remboursee: "annulée ou remboursée",
      remboursee_en_partie: "remboursée en partie",
      commission_annulee: "vente annulée ou remboursée",
      pas_payee: "pas encore payée en entier",
      payee_trop_tard: "payée après la date limite",
      case_non_cochee: "à vérifier par Axion-IA.com",
      sans_devis: "à vérifier par Axion-IA.com",
    } satisfies Record<MotifEcart, string>,
  },
  videTitre: "Vos commissions apparaîtront ici",
  videPhrase: "Dès qu'une entreprise que vous avez présentée aura réglé sa facture.",
  commentTitre: "Comment lire cette page",
} as const;

/**
 * Une date de versement n'est montrée que si elle ne dépasse pas le jour de départ + 30 jours
 * (IMP-02 `dateLimiteVersement`) ; au-delà ou si elle est illisible : `null`, le libellé neutre reste seul.
 * Le départ est la date de la facture, jamais postérieure à l'encaissement retenu par le serveur.
 */
export function dateAffichable(echeance: Date | null, depart: Date | null): Date | null {
  if (!echeance || !depart || Number.isNaN(echeance.getTime())) return null;
  const limite = dateLimiteVersement(depart);
  if (Number.isNaN(limite.getTime()) || echeance.getTime() > limite.getTime()) return null;
  return echeance;
}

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

/** « Factures et relevés » (E-05b). Les phrases de l'ancienne page sont reprises mot pour mot (`TEXTES_ANCIENS`). */
export const TEXTES_FACTURES_V10 = {
  titre: "Factures et relevés",
  intro:
    "Vos autofactures sont émises automatiquement dès que le client a réglé la prestation en totalité. Vous les recevez aussi par e-mail.",
  facturesTitre: "Mes factures",
  relevesTitre: "Mes relevés mensuels",
  relevesPhrase: "Chaque mois, un relevé récapitulatif du mois précédent vous est envoyé.",
  facture: "Facture",
  avoir: "Avoir",
  telecharger: "Télécharger",
  videPhrase: "Aucune pièce pour l'instant",
  videAide: "Vos factures et vos relevés apparaîtront ici.",
  numero: "Numéro",
  montantHt: (m: string) => `${m} hors taxes`,
  libelleFacture: (n: string) => `Facture ${n}`,
  libelleAvoir: (n: string) => `Avoir ${n}`,
  telechargerPieceAria: (genre: "facture" | "avoir", n: string) =>
    `Télécharger ${genre === "facture" ? "la facture" : "l'avoir"} ${n}`,
  telechargerReleveAria: (n: string) => `Télécharger le relevé ${n}`,
} as const;

/** « La grille » (E-05c). Aucun chiffre ici : tout vient de `grilleDeReference()`. */
export const TEXTES_GRILLE_V10 = {
  titre: "La grille",
  intro: "Ce que prévoit votre contrat pour chaque type de prestation.",
  /** Règles de versement lues dans IMP-02 : aucun chiffre ni jour du mois écrit ici. */
  versementTitre: "Quand et comment vous êtes payé",
  versementLignes: [
    LIBELLE_COMMISSION_DUE,
    `Le versement se fait ${LIBELLE_VERSEMENT}.`,
    `Au-delà de ${PIECES_DEMANDEES_LIBELLE} cumulés, nous vous demandons votre attestation de vigilance ; le versement attend à partir de ${VERSEMENT_BLOQUE_LIBELLE} tant qu'elle manque.`,
  ],
  sousContrat:
    "Produits créés après la signature de votre contrat : annexe 1, A1.7. Les produits de votre contrat gardent la commission qui y figure.",
  parPrestation: "Commission par prestation",
  hors: "Montants hors taxes. Une commission est due dans les conditions de votre contrat.",
  publiee: (le: string) =>
    `Grille publiée le ${le} ; chaque ligne indique depuis quand son montant s'applique.`,
  depuisLe: "Depuis le",
  telechargerFiche: "Télécharger la fiche des commissions",
  retourEspace: "Retour à mon espace",
} as const;
