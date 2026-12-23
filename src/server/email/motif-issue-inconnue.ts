/**
 * W1-S6 — reconnaître, d'après le motif écrit au journal des envois, un envoi d'issue INCONNUE :
 * le relais a pu prendre le message. Module pur (lu par `client.ts`, la sonde et le balayage).
 */

/** Message de l'erreur levée par `client.ts` à la durée maximale d'un envoi. */
export const MOTIF_ENVOI_TROP_LONG = "Envoi trop long : durée maximale dépassée";

/**
 * Messages de nodemailer qui peuvent survenir APRÈS la transmission (cf. `classerEchecEnvoi`, dont
 * le journal ne garde que le message). `Connection timeout` et `Greeting never received` n'y sont
 * pas : la connexion n'a jamais été établie.
 */
const MESSAGES_DOUTEUX = [
  MOTIF_ENVOI_TROP_LONG,
  "Timeout",
  "Connection closed unexpectedly",
  "Unexpected socket close",
  "Reached maximum number of retries after connection was closed",
];

export function estMotifIssueDouteuse(motif: string | null): boolean {
  return motif !== null && MESSAGES_DOUTEUX.includes(motif);
}
