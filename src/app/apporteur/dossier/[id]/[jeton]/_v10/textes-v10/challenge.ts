/** Textes de « Vos challenges » sur l'Accueil V10 (lots 5-E5 et 5-E6). Aucun montant ni date écrits ici. */
import type { LigneDeNiveau } from "@/features/apporteurs-reseau/challenge-lignes";
import {
  jourEnLettres,
  jourParisDe,
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  montantEnLettres,
  type ProduitChallenge,
} from "@/features/apporteurs-reseau/challenge-regles";

/** L'espace apporteur écrit « 1ᵉʳ », jamais « 1er » (garde des mots interdits). */
export const premierDuMois = (t: string) => t.replace(/\b1er\b/g, "1ᵉʳ");

/** Une date de l'espace, au jour de Paris : la fonction de date existante, « 1ᵉʳ » au premier du mois. */
export const dateEspace = (d: Date): string => premierDuMois(jourEnLettres(jourParisDe(d), true));

/** Le montant ne se coupe pas de son « € » sur un petit écran. */
const montantSolide = (cents: number) => montantEnLettres(cents).replace(/ /g, "\u00a0");

const unite = (produit: ProduitChallenge, n: number) =>
  (n === 1 ? LIBELLE_PRODUIT : LIBELLE_PRODUIT_PLURIEL)[produit];

/** « 8e Journée IA : + X » : ce que cette vente ajoute. */
export const ligneVente = (produit: ProduitChallenge, l: LigneDeNiveau): string =>
  `${l.seuil === 1 ? "1re" : `${l.seuil}e`} ${unite(produit, 1)}\u00a0: +\u00a0${montantSolide(l.ajoutHtCents)}`;

/** « 12 Journées IA : X de primes en tout » : le dernier niveau. */
export const ligneTotal = (produit: ProduitChallenge, l: LigneDeNiveau): string =>
  `${l.seuil} ${unite(produit, l.seuil)}\u00a0: ${montantSolide(l.totalHtCents)} de primes en tout`;

/** « du 12 mars au 20 juin 2031 » ; l'année du début n'est dite que si elle diffère. */
export function duAu(debutLe: string, finLe: string): string {
  const debut = jourEnLettres(debutLe, debutLe.slice(0, 4) !== finLe.slice(0, 4));
  return premierDuMois(`du ${debut} au ${jourEnLettres(finLe, true)}`);
}

/** Les deux dates de la personne. Durée inconnue : « Votre période », aucun nombre inventé. */
export const periodeDeLaPersonne = (
  jours: number | undefined,
  debutLe: string,
  finLe: string,
): string =>
  `${jours ? `Vos ${jours} premiers jours` : "Votre période"}\u00a0: ${duAu(debutLe, finLe)}`;

/** Les conditions courtes de « Premiers pas ». */
export function conditionsPremiersPas(
  prixMinimumCents: number | null | undefined,
  jours: number | undefined,
): string[] {
  return [
    "La date qui compte est celle de la facture du client.",
    "Le client paie en entier, dans le délai du règlement.",
    ...(prixMinimumCents
      ? [`Le prix de la Journée est d'au moins ${montantSolide(prixMinimumCents)} HT.`]
      : []),
    ...(jours ? [`Après vos ${jours} jours, vous gardez les primes déjà gagnées.`] : []),
  ];
}

export const TEXTES_CHALLENGE_V10 = {
  primesEnPlus: "Des primes en plus de vos commissions. Montants hors taxes.",
  faitFoi: "Le règlement fait foi.",
  titre: "Vos challenges",
  /** Titre de la page quand aucun challenge n'est publié. */
  titreSeul: "Challenge",
  libre: "La participation reste libre.",
  aucun: "Aucun challenge n'est publié en ce moment.",
  enCours: "En cours",
  aVenir: "À venir",
  suspendu: "Challenge suspendu",
  fini: (le: string) => premierDuMois(`Période terminée le ${le}`),
  arrete: (le: string) => premierDuMois(`Challenge arrêté le ${le}`),
  periode: (periode: string) => premierDuMois(`Journées IA facturées ${periode}`),
  votrePeriode: (periode: string) =>
    premierDuMois(`Votre période : Journées IA facturées ${periode}`),
  contratSigne: "Contrat signé",
  palier: (n: number, montant: string) =>
    `À partir de ${n} ${n > 1 ? "Journées IA comptées" : "Journée IA comptée"}\u00a0: ${montant} HT en tout`,
  /** `totaux` faux : les lignes disent des ajouts, la phrase des totaux serait fausse. */
  conditions: (paiementJusquAu: string | null, totaux = true) =>
    premierDuMois(
      `Seules comptent les Journées payées en entier par le client${paiementJusquAu ? `, au plus tard le ${paiementJusquAu}` : ""}.${totaux ? " Chaque montant est un total : les niveaux ne s'additionnent pas." : ""} La prime est vérifiée avant d'être versée, si toutes les conditions du règlement sont remplies. Lisez-le : lui seul fait foi.`,
    ),
  limiteAuReglement: "La date limite de paiement par le client est écrite au règlement.",
  nonCumul: "Cette prime ne se cumule pas avec une autre prime de challenge sur la même période.",
  cumul:
    "Les primes de challenges différents se cumulent ; dans un même challenge, seul le niveau le plus haut est payé.",
  primeEnregistree: "Prime enregistrée",
  niveauAtteint: "Niveau atteint",
  aVerser: (le: string) => premierDuMois(`À verser au plus tard le ${le}`),
  versee: (le: string) => premierDuMois(`Versée le ${le}`),
  recompense: (libelle: string) => `Récompense enregistrée : ${libelle}, remise par Axion-IA.com`,
  recompenseRegle:
    "Cette récompense règle votre prime hors taxes : ce montant n'est pas versé en plus.",
  remise: (le: string) => premierDuMois(`Remise le ${le}`),
  total: (montant: string) => `Prime en tout : ${montant} HT`,
  refusee: "Prime non retenue. Une question ? Écrivez-nous.",
  enVerification: "Prime en cours de vérification",
  montantPeutChanger: "Le montant peut changer si un client est remboursé.",
  indisponible: "Mise à jour en cours. Revenez un peu plus tard.",
  releveTitre: (genre: "journees" | "formations" | "ventes", periode: string, n: number) =>
    premierDuMois(
      `${genre === "journees" ? "Vos Journées IA comptées" : genre === "formations" ? "Vos formations comptées" : "Vos ventes comptées"} ${periode} : ${n}`,
    ),
  client: "Client",
  journeesDeLaLigne: (n: number) => `${n} Journées IA`,
  formation: (n: number) => (n > 1 ? `${n} formations` : "Formation"),
  toutesLesLignes: "Afficher tout le relevé",
  termines: "Challenges terminés",
  lireReglement: "Lire le règlement",
  accepter: "Accepter le règlement",
  rassuranceAccord:
    "Participer reste libre : ne pas obtenir la prime ne change rien à votre contrat ni à vos commissions.",
  accordDemande: "Votre accord est demandé avant tout versement.",
  avenant: (le: string) =>
    premierDuMois(
      `Ce challenge s'ouvre si vous acceptez l'avenant, au plus tard le ${le}. Demandez-le-nous.`,
    ),
  avenantPasse: (le: string) =>
    premierDuMois(
      `Ce challenge ne vous est pas ouvert : aucun accord sur l'avenant au ${le}. Une question ? Écrivez-nous.`,
    ),
  corrigee: "Montant corrigé par Axion-IA.com. Une question ? Écrivez-nous.",
  suspendue: "Versement suspendu pour le moment. Le détail est dans « Mes commissions ».",
  surSaFacture:
    "Pour le versement, voyez « Mes commissions » : nous y disons si nous attendons une facture de vous.",
  suspenduLe: (le: string) => premierDuMois(`Challenge suspendu le ${le}`),
  prixMinimum: "Une Journée facturée sous le prix minimum du règlement ne compte pas.",
  communTitre: "Pour tous ces challenges",
  communConditions:
    "Seules comptent les Journées payées en entier par le client. Chaque montant est un total : les niveaux ne s'additionnent pas. La prime est vérifiée avant d'être versée, si toutes les conditions du règlement sont remplies. Lisez-le : lui seul fait foi.",
  limitePaiement: (le: string) => premierDuMois(`Paiement du client au plus tard le ${le}.`),
  accepte: (le: string) => premierDuMois(`Vous avez accepté ce règlement le ${le}.`),
} as const;
