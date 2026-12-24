/**
 * W1-S6 — reconnaître, d'après le motif écrit au journal des envois, un envoi d'issue INCONNUE :
 * le relais a pu prendre le message. Module pur (lu par `client.ts`, la sonde et le balayage).
 */

import { PREFIXE_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";

/** Message de l'erreur levée par `client.ts` à la durée maximale d'un envoi. */
export const MOTIF_ENVOI_TROP_LONG = "Envoi trop long : durée maximale dépassée";

/**
 * Marqueur STABLE, posé à l'écriture du journal quand `classerEchecEnvoi` rend « ambigu » après une
 * tentative de transmission. La reconnaissance ne dépend plus du texte de l'erreur (`read
 * ECONNRESET`…), ni de ce qu'un renvoi en lot ajoute derrière (« … | renvoi : … »).
 */
export function motifIssueDouteuse(message: string): string {
  return `${PREFIXE_ISSUE_INCONNUE}${message}`;
}

/**
 * Motifs écrits AVANT le marqueur, et qui restent en base. `Connection timeout` et `Greeting never
 * received` n'y sont pas : la connexion n'a jamais été établie. « Reached maximum number of retries
 * after connection was closed » non plus : avec `ECONNECTION`, `classerEchecEnvoi` le dit « rien
 * parti » ; sans ce code, le worker pose le marqueur.
 */
const ANCIENS_MOTIFS_DOUTEUX = [
  MOTIF_ENVOI_TROP_LONG,
  "Timeout",
  "Connection closed unexpectedly",
  "Unexpected socket close",
  "read ECONNRESET",
];

export function estMotifIssueDouteuse(motif: string | null): boolean {
  if (!motif) return false;
  if (motif.startsWith(PREFIXE_ISSUE_INCONNUE)) return true;
  return ANCIENS_MOTIFS_DOUTEUX.includes(motif.split(" | renvoi : ")[0] as string);
}

/** La même règle en conditions Prisma : une ligne est douteuse si UNE de ces clauses est vraie. */
export function clausesMotifDouteux() {
  return [
    { error: { startsWith: PREFIXE_ISSUE_INCONNUE } },
    ...ANCIENS_MOTIFS_DOUTEUX.map((m) => ({ error: m })),
    ...ANCIENS_MOTIFS_DOUTEUX.map((m) => ({ error: { startsWith: `${m} | renvoi : ` } })),
  ];
}

/** Filtre qui les écarte. `error: null` est dit à part : en SQL, `NOT` perdrait ces lignes. */
export function horsIssueDouteuse() {
  return { OR: [{ error: null }, { NOT: { OR: clausesMotifDouteux() } }] };
}
