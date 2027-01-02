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
  LIBELLE_VERSEMENT_AU_DIX,
  PART_PARRAINAGE_AFFICHEE,
  PIECES_DEMANDEES_LIBELLE,
  VERSEMENT_BLOQUE_LIBELLE,
  dateLimiteVersement,
} from "@/features/apporteurs-reseau/design-v10/regles-affichees";

import {
  texteEtat as texteEtatAncien,
  TEXTES_COMMISSIONS as TEXTES_ANCIENS_BRUTS,
  type DonneesEtat,
} from "../../mes-commissions/textes";
import { dateEspace } from "./challenge";

type EtatCommission = Parameters<typeof texteEtatAncien>[0];

/**
 * Les phrases d'état de l'ancienne page, mot pour mot, sauf celles qui disaient « reprise » : le nouveau
 * design n'emploie ni ce mot ni « prorata » (décision du fondateur). Aucun montant ne change.
 */
export function texteEtat(etat: EtatCommission, d: DonneesEtat): string | null {
  // « Journée » est réservé aux Journées IA, et la ligne à déduire ne dit pas sa prestation.
  switch (etat) {
    // La suspension peut être automatique : aucune contestation du client n'est affirmée.
    case "suspendue":
      return "Cette commission est suspendue : rien n'est versé pour le moment.";
    case "en_attente_fiche_solde_negatif":
      return "Un montant qui ne compte plus reste à déduire avant le prochain versement.";
    case "reprise_a_deduire":
      return `Montant qui ne compte plus : ${d.montant ?? "—"} hors taxes, à déduire de vos prochaines commissions.`;
    case "reprise_deduite":
      return `Montant qui ne compte plus : ${d.montant ?? "—"} hors taxes, ${d.verseeLe ? "déduit" : "déduit de votre prochain versement"}${d.avoir ? ` · avoir n° ${d.avoir}` : ""}`;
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
    // La règle des commissions (art. 4.5), distincte de celle des primes qui suit.
    "Pour vos commissions : si le client est remboursé en totalité, la commission est annulée si elle n'a pas encore été versée ; sinon, elle est déduite de vos commissions suivantes. Si le remboursement est partiel, la commission est réduite dans la même proportion.",
    // Phrase EXACTE du fondateur (verrouillée par `aucun-mot-interdit-argent-v10.spec.tsx`) : non modifiée ici.
    "Pour vos primes :",
    "Dans presque tous les cas, rien ne change : votre prime est versée à la date écrite. Seule exception, rare : le client demande à être remboursé dans les 30 jours qui suivent la remise de son rapport, et Axion-IA.com accepte. Cette Journée ne compte alors plus.",
    "La facture en PDF est la pièce qui fait foi.",
  ],
} as const;

/**
 * Contrat 2.13 SEULEMENT (art. 4.5) : la prime versée reste acquise (audit d'argent n° 11). Les autres
 * contrats gardent la phrase du fondateur ci-dessus.
 */
export const PRIMES_2_13 =
  "Une prime déjà versée vous reste acquise, sauf fraude ou erreur. Avant le versement, une Journée annulée, remboursée ou impayée ne compte plus.";

/** « Comment lire cette page » : la phrase des primes suit le contrat de la personne. */
export function commentSelonContrat(
  lignes: readonly string[],
  contrat2_13: boolean,
): readonly string[] {
  if (!contrat2_13) return lignes;
  const i = lignes.indexOf("Pour vos primes :");
  return lignes.map((l, n) => (n === i + 1 ? PRIMES_2_13 : l));
}

/** Versement mensuel, contrat 2.13 : les trois phrases qui disaient « 30 jours ». */
export const TEXTES_VERSEMENT_AU_DIX = {
  comment: TEXTES_ANCIENS.comment.map((l) =>
    l.replace(LIBELLE_VERSEMENT, LIBELLE_VERSEMENT_AU_DIX),
  ),
  versementAVenir: `À venir, ${LIBELLE_VERSEMENT_AU_DIX}.`,
  versementGrille: `Le versement se fait ${LIBELLE_VERSEMENT_AU_DIX}.`,
  virementGroupe: `Versement ${LIBELLE_VERSEMENT_AU_DIX}.`,
} as const;

export const TEXTES_COMMISSIONS_V10 = {
  protectionObtenue: (d: string) => `Protection obtenue le ${d}`,
  titre: "Mes commissions",
  sousTitre: "Ce que vous allez recevoir, et quand.",
  etiquetteOnglets: SOUS_ONGLETS.titre,
  onglets: {
    avenirEtVerse: "À venir et versé",
    activite: "Mon activité",
    challenge: "Challenge",
    factures: "Factures et relevés",
    grille: "Grille",
  },
  prochainVersement: "Prochain versement",
  autreVersement: "Versement à venir",
  detailVersement: "TVA et règle de versement",
  hors: "HT",
  avenirTitre: "À venir",
  verseTitre: "Versé",
  sansVersementTitre: "Sans versement",
  sansCommissionTitre: "Entreprises sans commission pour l'instant",
  autresEntreprisesTitre: "Autres entreprises présentées",
  listeCoupee:
    "Votre liste est longue : vos commissions les plus anciennes et vos prochains versements ne sont pas affichés ici. Écrivez-nous pour les obtenir.",
  /** Une prime n'a pas d'encaissement client : sa date vient du règlement. */
  virementPrime:
    "Ce versement contient une prime : sa date est fixée par le règlement du challenge.",
  pourquoi: "Pourquoi ce montant ?",
  pastille: {
    versee: "Versée",
    facturee: "Facture émise",
    due: "Commission due",
    primeDue: "Prime due",
    primeValidee: "Prime validée",
    autre: "En cours",
    deduite: "Déjà déduite",
    aDeduire: "À déduire",
    suspendue: "Suspendue",
    annulee: "Annulée",
    retenue: "Retenue",
    sansCommission: "Sans commission",
  },
  tiroir: {
    prestation: "Prestation",
    commission: "Commission",
    paiement: "Paiement",
    origine: "Origine",
    versement: "Versement",
    detail: "Détail",
    aSavoir: "À savoir",
    montant: "Montant",
  },
  prestationDe: (nature: string | null, entreprise: string) =>
    nature ? `${nature} pour ${entreprise}` : `Prestation apportée pour ${entreprise}`,
  prestationParrainage: "Parrainage",
  commissionContrat: (montant: string) => `${montant} hors taxes, comme le prévoit votre contrat.`,
  paiementOui: "L'entreprise a réglé sa facture en entier.",
  paiementOuiLe: (le: string) => `L'entreprise a réglé sa facture en entier le ${le}.`,
  sansDateDeVersement: "Aucune date de versement pour le moment.",
  montantHorsTaxes: (montant: string) => `${montant} hors taxes.`,
  originePrime: "Prime d'un challenge.",
  primeAVenir: (facture: string | null) =>
    facture ? `À venir, facture n° ${facture}.` : "À venir.",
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
  venteAxion: "Cette vente-ci a été trouvée par Axion-IA.com.",
  /** « Pourquoi ce montant ? » d'une prime de challenge (lot 5-E8). */
  prime: {
    challenge: "Challenge",
    niveau: "Niveau atteint",
    niveauDe: (n: number, montant: string) =>
      `À partir de ${n} ${n > 1 ? "Journées IA comptées" : "Journée IA comptée"} : ${montant} hors taxes en tout.`,
    total: "Prime en tout",
    comprise: (mois: string) => {
      const nom = mois.split(" ")[0] ?? mois;
      return `Prime ${/^[ao]/.test(nom) ? "d'" : "de "}${nom} comprise`;
    },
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
    regle: "Règle",
    presentation:
      "Prime pour une personne que vous avez présentée, aux conditions du règlement du challenge.",
    motifs: {
      hors_periode: "hors de la période du challenge",
      pendant_premiers_pas: "facturée pendant vos premiers jours : elle compte pour Premiers pas",
      auto_achat: "commandée par vous ou votre propre entreprise",
      trouvee_par_axion: "trouvée par Axion-IA.com",
      prix_sous_minimum: "prix sous le minimum du règlement",
      prix_illisible: "à vérifier par Axion-IA.com",
      remboursee: "annulée ou remboursée",
      remboursee_en_partie: "remboursée en partie",
      commission_annulee: "vente annulée ou remboursée",
      pas_payee: "pas encore payée en entier",
      payee_trop_tard: "payée après la date limite",
      apres_suspension: "facturée ou payée après la suspension du challenge",
      case_non_cochee: "à vérifier par Axion-IA.com",
      sans_devis: "à vérifier par Axion-IA.com",
      ecartee_a_la_main: "écartée par décision manuelle d'Axion-IA.com",
      hors_contrat: "commandée alors que votre contrat n'était pas en cours",
    } satisfies Record<MotifEcart, string>,
  },
  videTitre: "Aucune commission pour le moment",
  videPhrase:
    "Vos commissions apparaîtront ici dès qu'une entreprise que vous avez présentée aura réglé sa facture.",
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

/** Une échéance déjà passée (jour de Paris) n'est plus « au plus tard » : aucune date n'est promise. */
export const echeancePassee = (le: Date, maintenant: Date = new Date()): boolean => {
  const jour = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
  return jour(le) < jour(maintenant);
};

/** Mise en forme seulement (aucun calcul) : les mêmes que l'ancienne page. */
export const dateLongue = (d: Date): string => dateEspace(d);

export const euros = (cents: number): string =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/**
 * La part de parrainage (art. 4.6), dite en clair (lot 5-F5). Le taux et la durée viennent des règles.
 * Aucun nom : la ligne peut réunir plusieurs personnes. Montrée seulement challenges à paliers allumés.
 */
export const TEXTES_PART_PARRAINAGE_V10 = {
  nature: "Part de parrainage",
  explication: `« Part de parrainage » : ${PART_PARRAINAGE_AFFICHEE.taux} des commissions des personnes devenues apporteurs grâce à vous, sur les commandes signées dans les ${PART_PARRAINAGE_AFFICHEE.duree} qui suivent la date où Axion-IA.com a signé leur contrat. Axion-IA.com vous la verse en plus : rien n'est pris sur leurs commissions. Ce n'est pas une prime de challenge.`,
} as const;

/** « Factures et relevés » (E-05b). Les phrases de l'ancienne page sont reprises mot pour mot (`TEXTES_ANCIENS`). */
export const TEXTES_FACTURES_V10 = {
  verseLe: "versé le",
  titre: "Factures et relevés",
  intro:
    "Vos factures sont établies par nous, à votre nom, quand le client a tout réglé et que votre dossier est complet. Vous les recevez aussi par e-mail.",
  facturesTitre: "Mes factures",
  relevesTitre: "Mes relevés mensuels",
  relevesPhrase: "Chaque mois, un relevé récapitulatif du mois précédent vous est envoyé.",
  facture: "Facture",
  avoir: "Avoir",
  payee: "Payée",
  aVenir: "À venir",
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

/** Aucune date de versement promise : ce qui manque, en mots simples. Jamais une date à côté. */
export const TEXTES_SANS_DATE = {
  client: "Pas encore de date de versement : le client n'a pas encore payé.",
  facture: "Pas encore de date de versement : votre facture est en préparation.",
  piece: "Pas encore de date de versement : une pièce manque.",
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
    // Le cumul de vigilance s'apprécie toutes taxes comprises (art. 6.2).
    `Au-delà de ${PIECES_DEMANDEES_LIBELLE} TTC cumulés, nous vous demandons votre attestation de vigilance ; le versement attend à partir de ${VERSEMENT_BLOQUE_LIBELLE} TTC tant qu'elle manque.`,
  ],
  sousContrat:
    "Pour un produit créé après la signature de votre contrat, la commission est celle que la grille publiée lui donne à la date de la vente (annexe 1 de votre contrat). Les produits de votre contrat gardent la commission qui y figure.",
  parPrestation: "Commission par prestation",
  sansCommission: "Sans commission",
  /** La carte « La Journée IA » : le montant vient du contrat en vigueur, jamais écrit ici. */
  journeeIa: {
    titre: "La Journée IA",
    parJournee: "Par Journée IA, au prix public.",
    remise: "En cas de remise, ce montant est réduit dans la même proportion.",
    avenant:
      "Pour les entreprises que vous déclarez et les commandes signées depuis la prise d'effet de votre avenant.",
    horsGrille: "Elle n'est pas dans la grille de votre contrat : voir votre contrat.",
    illisible: "Pour son montant, voir votre contrat.",
    ouvrir: "Voir mes documents",
  },
  /** Le mot que la grille publiée écrit à la place d'un montant : sert à relire ses lignes. */
  aucune: "Aucune",
  /** La règle commune cite « contrat 2.8 » seul, même à qui a signé une version plus récente. */
  regles: {
    "A1.1":
      "Forfait par journée de formation, au prix public. En cas de remise, il est réduit dans la même proportion. Prix par groupe de 2 à 15 participants.",
    "A1.2":
      "Aucune commission sur l'accompagnement individuel (coaching), à la séance ou à la journée, à partir du contrat 2.8.",
    "A1.4 bis": "Aucune commission sur les conférences à partir du contrat 2.8.",
  } as Readonly<Partial<Record<string, string>>>,
  hors: "Montants hors taxes. Une commission est due dans les conditions de votre contrat.",
  publiee: (le: string) =>
    `Grille publiée le ${le} ; chaque ligne indique depuis quand son montant s'applique.`,
  depuisLe: "Depuis le",
  telechargerFiche: "Télécharger la fiche des commissions",
  retourEspace: "Retour à mon espace",
} as const;
