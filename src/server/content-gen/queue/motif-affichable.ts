/**
 * Message d'un job tel que la console l'affiche. Les reports faute de place ou de budget
 * (`report_plafond_…`) sont dits en français tant que le job attend ; dès qu'il n'attend plus
 * (article écrit), ils ne sont plus montrés. La ligne en base n'est pas modifiée.
 */
import { PREFIXE_REPORT_BUDGET } from "./reports-et-reservation";
import { porteMotifArret } from "../campaigns/campagne-arretee";

const PHRASES: ReadonlyArray<readonly [string, string]> = [
  ["articles", "Reporté à demain : nombre d'articles du jour atteint"],
  ["jour", "Reporté à demain : budget du jour atteint"],
  ["mois", "Reporté : budget du mois atteint, nouvel essai demain"],
];

/** Surcharge, quota de débit (429) ou erreur serveur (5xx) d'un fournisseur d'IA : rejouer a un sens. */
const PANNE_FOURNISSEUR = /overloaded_error|rate_limit_error|"api_error"|^\s*(?:429|5\d\d)\b/i;
/** Autre réponse brute d'un fournisseur (crédit, clé, demande refusée) : rejouer seul ne suffit pas. */
const REFUS_FOURNISSEUR = /"type"\s*:\s*"error"/;
/** Coupure réseau : on ne sait pas quel service n'a pas répondu (fournisseur, base, publication). */
const COUPURE_RESEAU = /fetch failed|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i;

/** Phrase courte en français pour une liste ; `null` si le message se lit déjà tel quel. */
export function motifCourt(message: string | null | undefined, statut: string): string | null {
  if (!message || statut !== "failed") return null;
  if (PANNE_FOURNISSEUR.test(message)) return "Fournisseur d'IA : panne ou surcharge";
  if (REFUS_FOURNISSEUR.test(message)) return "Fournisseur d'IA : demande refusée";
  if (COUPURE_RESEAU.test(message)) return "Connexion impossible à un service";
  return null;
}

export function estReportAffiche(message: string | null | undefined): boolean {
  return message?.startsWith(PREFIXE_REPORT_BUDGET) === true;
}

export function motifAffichable(message: string | null | undefined, statut: string): string | null {
  if (!message) return null;
  if (statut === "failed" && PANNE_FOURNISSEUR.test(message)) {
    return `Le fournisseur d'IA n'a pas répondu (panne ou surcharge). « Rejouer » relance la génération. Détail technique : ${message.slice(0, 200)}`;
  }
  if (!estReportAffiche(message)) return message;
  if (statut !== "queued") return null;
  const reste = message.slice(PREFIXE_REPORT_BUDGET.length);
  const phrase = PHRASES.find(([motif]) => reste.startsWith(motif))?.[1];
  if (!phrase) return message;
  return porteMotifArret(message) ? `${phrase} (campagne en pause)` : phrase;
}
