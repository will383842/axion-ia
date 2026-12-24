/**
 * Trace d'un motif d'échec avant qu'un renvoi ne l'efface de la ligne. Si le conteneur s'arrête
 * entre la réservation et `job.retry()`, c'est tout ce qui reste du diagnostic.
 *
 * ⛔ Sans donnée personnelle : le texte libre d'un relais peut porter une adresse ou un nom. Seuls
 * des codes à vocabulaire fermé en sortent (code SMTP, code réseau, issue inconnue).
 */

import { estMotifIssueDouteuse } from "@/server/email/motif-issue-inconnue";

const CODE_SMTP = /(?:^|: )([245]\d\d(?:[ -][245]\.\d{1,3}\.\d{1,3})?)(?=\s|$)/;
const CODE_RESEAU =
  /\b(ECONNRESET|ECONNREFUSED|ECONNECTION|ETIMEDOUT|ENOTFOUND|EHOSTUNREACH|EPIPE|ESOCKET|EAUTH|EENVELOPE|EMESSAGE|EAI_AGAIN)\b/;

export function codeDuMotif(motif: string): string {
  const codes = [
    estMotifIssueDouteuse(motif) ? "issue inconnue" : undefined,
    CODE_SMTP.exec(motif)?.[1],
    CODE_RESEAU.exec(motif)?.[1],
  ].filter(Boolean);
  return codes.join(" · ") || "autre (texte non conservé)";
}
