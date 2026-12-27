/**
 * Règles de pied de page du châssis 2027 (lot E0) : qui reçoit quoi sous le message.
 *
 * Décisions reprises du plan (§ 4.5, § 4.6, § 5.1) :
 *   - LinkedIn de la société SEUL (plus de Facebook ni de X) ;
 *   - AUCUN réseau en facturation et en alertes ; AUCUN lien « Ne plus recevoir » sur les alertes internes
 *     et la sécurité (liens d'accès, export RGPD, code de signature) ;
 *   - AUCUN lien d'opposition en FACTURATION (§ 4.6, § 5.1 ; décidé, lot E4), y compris sur les envois de
 *     famille B de l'ancien référentiel (envoi de devis, confirmation de commande, relance de devis, suivi OPCO) :
 *     ce sont des messages d'exécution d'un contrat ou d'un devis demandé. Signalé « À VALIDER Williams » dans la PR E4 ;
 *   - ailleurs la règle actuelle tient (défaut du § 5.2, point 2) : lien d'opposition présent dès que le
 *     rendu connaît le destinataire, jamais en famille A de l'ancien référentiel ;
 *   - le lien d'opposition de la famille informative (08) est visible : c'est la seule où il est obligatoire.
 *
 * Module PUR.
 */
import type { FamilleEmail2027 } from "./interrupteur";

/** Messages dont la sobriété est une fonction de sécurité : un lien, pas de réseau, pas d'opposition. */
const MESSAGE_DE_SECURITE =
  /(?:^|-)magic-link$|^gdpr-export-link$|^devis-code-signature$|^apporteur-lien-espace$|^qualiopi-portail-acces$|^qualiopi-emargement-lien$|^apporteur-dossier-lien$|^espace-client-(?:invitation|lien)$/;

/**
 * Messages dont le pied neutre (`piedNeutre`) est repris en 2027. Liste positive : les autres gabarits
 * gardent leur rendu 2027, y compris `qualiopi-portail-acces`, qui le demande aussi quand l'organisme
 * ouvre l'accès (à ajouter ici sur décision, avant d'allumer la famille « formation »).
 */
const PIED_NEUTRE = /^espace-client-invitation$/;

export function piedNeutreRepris(nom: string, piedNeutre: boolean | undefined): boolean {
  return piedNeutre === true && PIED_NEUTRE.test(nom);
}

export function estMessageDeSecurite(nom: string): boolean {
  return MESSAGE_DE_SECURITE.test(nom);
}

/** Familles 2027 où le pied ne porte aucun réseau. */
const FAMILLES_SANS_RESEAU: ReadonlySet<FamilleEmail2027> = new Set(["facturation", "alertes"]);

/** Familles 2027 où le pied ne porte jamais de lien d'opposition. */
const FAMILLES_SANS_OPPOSITION: ReadonlySet<FamilleEmail2027> = new Set(["alertes", "facturation"]);

export interface EntreePied {
  readonly nom: string;
  readonly famille2027: FamilleEmail2027;
  /** Famille de l'ancien référentiel (A à D), posée par le gabarit. */
  readonly familleAncienne: "A" | "B" | "C" | "D";
  /** Le régime de l'ancien référentiel autorise-t-il la rangée de réseaux ? */
  readonly reseauxAutorises: boolean;
  readonly sansReseauxSociaux: boolean;
  readonly unsubscribeHref: string | undefined;
  readonly oppositionHref: string | null;
}

export interface DecisionPied {
  /** Le LinkedIn de la société apparaît-il ? */
  readonly reseau: boolean;
  /** Lien de fin de pied : désabonnement de liste, opposition à la prospection, ou rien. */
  readonly lien: { readonly type: "desabonnement" | "opposition"; readonly href: string } | null;
}

export function decisionPied(e: EntreePied): DecisionPied {
  const securite = estMessageDeSecurite(e.nom);
  const reseau =
    !securite &&
    !FAMILLES_SANS_RESEAU.has(e.famille2027) &&
    !NOMS_SANS_RESEAU.has(e.nom) &&
    e.reseauxAutorises &&
    !e.sansReseauxSociaux;
  let lien: DecisionPied["lien"] = null;
  if (!securite && !FAMILLES_SANS_OPPOSITION.has(e.famille2027) && e.familleAncienne !== "A") {
    if (e.unsubscribeHref) lien = { type: "desabonnement", href: e.unsubscribeHref };
    else if (e.oppositionHref) lien = { type: "opposition", href: e.oppositionHref };
  }
  return { reseau, lien };
}

/**
 * Messages sobres : jamais de réseau sous le message, quel que soit le régime de l'ancien référentiel
 * (lot E6, famille équipe). L'accusé de candidature est de famille B (rangée de réseaux autorisée) : on ne
 * propose pas de suivre l'entreprise à quelqu'un qui vient de postuler.
 */
const NOMS_SANS_RESEAU: ReadonlySet<string> = new Set(["candidature-recue"]);

/**
 * Le corps RENDU porte-t-il un lien d'opposition ou de désabonnement ? Seule décision de l'en-tête
 * `List-Unsubscribe` posé par le worker, quel que soit le châssis :
 *   - un lien vers la page d'opposition ou de désabonnement, dans le pied ou dans le corps ;
 *   - ou la marque `data-desabonnement="oui"` : pied du châssis 2027, et lien d'arrêt à libellé
 *     propre de l'ancien châssis (rappels du questionnaire).
 */
export function corpsPorteLienDeDesabonnement(html: string): boolean {
  return (
    html.includes('data-desabonnement="oui"') ||
    /href="[^"]*\/(?:api\/unsubscribe|desabonnement)\?token=/.test(html)
  );
}
