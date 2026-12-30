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

/** Réponse brute d'un fournisseur d'IA : surcharge, quota de débit, erreur serveur ou réseau. */
const PANNE_FOURNISSEUR =
  /overloaded_error|rate_limit_error|"type"\s*:\s*"error"|^\s*(?:429|5\d\d)\b|fetch failed|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i;

export function estReportAffiche(message: string | null | undefined): boolean {
  return message?.startsWith(PREFIXE_REPORT_BUDGET) === true;
}

export function motifAffichable(message: string | null | undefined, statut: string): string | null {
  if (!message) return null;
  if (statut === "failed" && PANNE_FOURNISSEUR.test(message)) {
    return `Le fournisseur d'IA n'a pas répondu (panne ou surcharge). L'article n'est pas écrit ; « Rejouer » le relance. Détail technique : ${message.slice(0, 200)}`;
  }
  if (!estReportAffiche(message)) return message;
  if (statut !== "queued") return null;
  const reste = message.slice(PREFIXE_REPORT_BUDGET.length);
  const phrase = PHRASES.find(([motif]) => reste.startsWith(motif))?.[1];
  if (!phrase) return message;
  return porteMotifArret(message) ? `${phrase} (campagne en pause)` : phrase;
}
