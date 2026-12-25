/**
 * Phrases montrées à l'administrateur après un lancement manuel de génération.
 * Fichier sans accès serveur : l'écran « génération à la demande » (composant client) les importe aussi.
 */
export const MESSAGE_FILE_INJOIGNABLE =
  "La file de génération est injoignable. Rien n'a été lancé.";
export const MESSAGE_COUPE_CIRCUIT_ACTIF =
  "Le coupe-circuit est actif : aucune génération ne peut partir. Rien n'a été lancé.";
export const MESSAGE_ENVOI_ECHOUE =
  "La génération n'a pas pu être envoyée. Réessayez dans une minute.";
export const MESSAGE_DEJA_LANCEE = "Cette génération est déjà lancée.";
export const MESSAGE_LANCEMENT_REUSSI =
  "Génération mise en file. Si le plafond de dépense du jour est atteint, elle partira plus tard.";
/** Motif écrit sur le job annulé quand la file n'a pas répondu (sert aussi à le reconnaître). */
export const MOTIF_FILE_INJOIGNABLE = "File injoignable au lancement";

/** Page de suivi d'un job lancé à la main ; `?deja=1` quand le clic a retrouvé un job déjà lancé. */
export function cheminSuiviJob(adminPrefix: string, jobId: string, dejaLance: boolean): string {
  return `/fr/${adminPrefix}/content-gen/jobs/${jobId}${dejaLance ? "?deja=1" : ""}`;
}

export type ResultatLancement =
  | { readonly ok: true; readonly jobId: string; readonly dejaLance: boolean }
  | { readonly ok: false; readonly message: string };
