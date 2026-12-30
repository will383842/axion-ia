/**
 * Factures REÇUES des apporteurs (lot 4-F1) : les règles, sans base ni réseau.
 * Module pur : atteint par la console, le worker et les tests.
 */
import {
  ajouterJours,
  ajouterJoursOuvres,
  dernierJourOuvreAuPlusTard,
  estJourOuvre,
} from "@/lib/jours-ouvres";

import { totalTtcPieceCents } from "./autofacture-donnees";
import type { RegleEcheance } from "./echeance-contrat-regles";
import { euros } from "./regles";
import { dateLimite } from "./versement-mensuel-regles";

/** Référence interne d'une facture reçue, portée par `autofactureNumero` : jamais celle d'une autofacture. */
export const PREFIXE_FACTURE_RECUE = "AXI-FRA-";

export const estFactureRecue = (numero: string | null | undefined): boolean =>
  !!numero && numero.startsWith(PREFIXE_FACTURE_RECUE);

export const MESSAGE_PRIME_PAYEE_SUR_FACTURE =
  "Cette prime a été payée sur la facture de la personne : à traiter avec la direction.";

/** Le numéro comparé : sans espaces, en majuscules. Tirets et barres gardés (« 1-11 » n'est pas « 11-1 »). */
export const normaliserNumero = (n: string): string => n.replace(/\s+/g, "").toUpperCase();

/** Liste fermée des motifs « à refaire ». */
export const MOTIFS_REFUS_FACTURE = {
  montant: "Montant",
  tva: "TVA",
  mentions: "Mentions manquantes",
  numero: "Numéro",
  illisible: "Fichier illisible",
  mauvaise_personne: "Mauvaise personne",
  autre: "Autre",
} as const;
export type MotifRefusFacture = keyof typeof MOTIFS_REFUS_FACTURE;

/** Les six contrôles à la main : aucun n'est coché d'avance, tous obligatoires. */
export const CASES_CONTROLE = {
  personne: "Nom, adresse et SIREN de la personne",
  societe: "Nom, adresse et SIREN d'Axion-IA.com",
  numero_date: "Numéro et date de la facture",
  objet: "La prime et le challenge sont nommés",
  montants: "Hors taxes, puis TVA et numéros de TVA, ou la mention de franchise",
  paiement: "Échéance, pénalités de retard, indemnité de 40 € et conditions d'escompte",
} as const;
export type CaseControle = keyof typeof CASES_CONTROLE;

const JOUR = /^\d{4}-\d{2}-\d{2}$/;

function jourValide(j: string): boolean {
  if (!JOUR.test(j)) return false;
  const t = Date.parse(`${j}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === j;
}

export interface SaisieFacture {
  numero: string;
  dateFacture: string;
  recueLe: string;
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
}

export interface AttenduFacture {
  duHtCents: number;
  regimeTva: "assujetti" | "franchise_293b" | null;
  /** Jour le plus tardif où une des primes a été gagnée. */
  atteintLe: string | null;
  aujourdhui: string;
}

/** Le premier refus, ou `null`. Aucune tolérance sur les montants. */
export function controlerSaisie(s: SaisieFacture, a: AttenduFacture): string | null {
  const numero = normaliserNumero(s.numero);
  if (!numero || numero.length > 60)
    return "Saisissez le numéro de la facture (60 caractères au plus).";
  if (!a.regimeTva) return "Demandez d'abord son régime de TVA à la personne.";
  if (s.totalHtCents !== a.duHtCents)
    return `La facture doit être de ${euros(a.duHtCents)} HT. Elle indique ${euros(s.totalHtCents)}.`;
  const ttc = totalTtcPieceCents(a.regimeTva, [a.duHtCents]);
  const tva = ttc - a.duHtCents;
  if (s.totalTvaCents !== tva) {
    return a.regimeTva === "franchise_293b"
      ? "Cette personne est en franchise de TVA : la facture ne doit pas porter de TVA."
      : `La TVA attendue est de ${euros(tva)}.`;
  }
  if (s.totalTtcCents !== ttc) return `Le total TTC attendu est de ${euros(ttc)}.`;
  if (
    !jourValide(s.dateFacture) ||
    s.dateFacture > a.aujourdhui ||
    (a.atteintLe !== null && s.dateFacture < a.atteintLe)
  )
    return "Vérifiez la date de la facture.";
  if (!jourValide(s.recueLe) || s.recueLe > a.aujourdhui || s.recueLe < s.dateFacture)
    return "Vérifiez la date de réception.";
  return null;
}

/**
 * Jour limite du virement : réception + 30 jours, ou le 10 du mois qui suit la réception quand le contrat le
 * promet (2.13, `regleEcheance` au jour de réception). Si la facture arrive au moins cinq jours ouvrés avant
 * la date promise, la plus proche des deux. Date promise illisible : la base seule.
 */
export function echeanceFactureRecue(
  recueLe: string,
  datePromise: string | null,
  regle: RegleEcheance = "trente_jours",
): string {
  const base =
    regle === "dix_du_mois_suivant"
      ? dateLimite(recueLe.slice(0, 7)).jour
      : ajouterJours(recueLe, 30);
  if (datePromise && ajouterJoursOuvres(recueLe, 5) <= datePromise && datePromise < base)
    return datePromise;
  return base;
}

/** « À virer au plus tard le » : le dernier jour ouvré à l'échéance. */
export const virerAuPlusTard = (echeance: string): string => dernierJourOuvreAuPlusTard(echeance);

/** Le n-ième jour ouvré AVANT ce jour (le détail part dix jours ouvrés avant la date promise). */
export function joursOuvresAvant(jour: string, n: number): string {
  let x = jour;
  let reste = n;
  while (reste > 0) {
    x = ajouterJours(x, -1);
    if (estJourOuvre(x)) reste -= 1;
  }
  return x;
}

export const PHRASE_ACCORD_POSSIBLE =
  "Vous préférez ne pas écrire de facture ? Donnez votre accord dans votre espace, page « Mes commissions » : nous l'établissons pour vous.";

/** Le délai que la personne écrit sur SA facture, selon son contrat. */
export const delaiEcritSurLaFacture = (regle: RegleEcheance | undefined): string =>
  regle === "dix_du_mois_suivant"
    ? "Paiement au plus tard le 10 du mois qui suit la réception de la facture"
    : "Paiement à 30 jours";

const jourLisible = (j: string): string => j.split("-").reverse().join("/");

/**
 * Le détail du calcul envoyé à la personne : un MODÈLE de ce qu'elle écrit sur sa facture, jamais une
 * facture toute faite (nous n'avons pas de mandat).
 */
export function texteDetail(e: {
  prenom: string;
  titre: string;
  /** Un niveau plus haut atteint après un premier versement : le montant est la différence. */
  complement?: boolean;
  montantHtCents: number;
  nbJournees: number;
  joursFacture: readonly string[];
  atteintLe: string | null;
  datePromise: string | null;
  regimeTva: "assujetti" | "franchise_293b" | null;
  /** La règle de SON contrat au jour de l'envoi ; absente : trente jours. */
  regle?: RegleEcheance | undefined;
  /** La personne peut aussi donner son accord dans son espace, sans écrire de facture. */
  accordPossible?: boolean | undefined;
  societe: {
    raisonSociale: string;
    adresse: string;
    siren: string;
    /** Adresse où recevoir la facture (module `organisme`, jamais écrite en dur). */
    email: string;
    tvaIntracom: string | null;
  };
}): string {
  const montant = euros(e.montantHtCents);
  const jours = [...e.joursFacture].sort();
  const periode = jours.length
    ? `, facturées du ${jourLisible(jours[0]!)} au ${jourLisible(jours.at(-1)!)} et payées en entier`
    : ", payées en entier";
  const auDix = e.regle === "dix_du_mois_suivant";
  const sansDatePromise = auDix
    ? "au plus tard le 10 du mois qui suit sa réception."
    : "dans les 30 jours qui suivent sa réception.";
  const delai = e.datePromise
    ? `Si nous la recevons au plus tard le ${jourLisible(joursOuvresAvant(e.datePromise, 5))}, nous la payons au plus tard le ${jourLisible(e.datePromise)}${auDix ? `, ou le 10 du mois qui suit sa réception si cette date est plus proche` : ""}. Sinon, nous la payons ${sansDatePromise}`
    : `Nous la payons ${sansDatePromise}`;
  const ttc = e.regimeTva ? totalTtcPieceCents(e.regimeTva, [e.montantHtCents]) : 0;
  const tva =
    e.regimeTva === "assujetti"
      ? `TVA 20 % : ${euros(ttc - e.montantHtCents)}, total TTC : ${euros(ttc)}, votre numéro de TVA et le nôtre${e.societe.tvaIntracom ? ` (${e.societe.tvaIntracom})` : ""}`
      : `« TVA non applicable, article 293 B du CGI », total ${montant}`;
  return [
    `Bonjour ${e.prenom},`,
    "",
    e.complement
      ? `Vous avez atteint un niveau plus élevé du challenge « ${e.titre} ». Complément de prime : ${montant} hors taxes, en plus de ce qui vous a déjà été accordé.`
      : `Vous avez obtenu la prime du challenge « ${e.titre} » : ${montant} hors taxes.`,
    "",
    `Le calcul : ${e.nbJournees} Journées IA apportées par vous comptent${periode}.`,
    "",
    // Contrat 2.13 : il prévoit la facture par nous ; ici, un autre motif l'empêche (entreprise fermée).
    `${auDix ? "Cette facture est à établir par vous." : "Votre contrat actuel ne nous permet pas de faire cette facture pour vous."} Merci de nous l'envoyer en PDF à ${e.societe.email}. ${delai}`,
    ...(e.accordPossible ? ["", PHRASE_ACCORD_POSSIBLE] : []),
    "",
    "À écrire sur votre facture :",
    "- vos nom, adresse et numéro SIREN ;",
    `- ${e.societe.raisonSociale}, ${e.societe.adresse}, SIREN ${e.societe.siren} ;`,
    "- un numéro qui suit vos autres factures, et la date ;",
    `- « ${e.complement ? "Complément de prime" : "Prime"} du challenge ${e.titre} », quantité 1, ${montant} HT ;`,
    ...(e.atteintLe ? [`- date de la prestation : ${jourLisible(e.atteintLe)} ;`] : []),
    `- ${tva} ;`,
    `- « ${delaiEcritSurLaFacture(e.regle)}. Pas d'escompte pour paiement anticipé. Pénalités de retard : taux de la Banque centrale européenne majoré de dix points. Indemnité forfaitaire pour frais de recouvrement : 40 €. »`,
    ...(auDix
      ? []
      : ["", "Cette prime reste due même si vous n'avez pas accepté l'avenant à votre contrat."]),
  ].join("\n");
}
