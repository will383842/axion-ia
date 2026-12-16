// Lot L4e (échanges console) : l'adresse de la sonde de livraison et l'interrupteur.
//
// Module SANS import : le client Zoho (lecture des relevés) s'en sert pour écarter la sonde de
// TOUS les relevés, sans tirer l'envoi d'e-mails ni la base.

/** Boîte qui reçoit la sonde (alias Zoho du domaine d'envoi : à vérifier/créer côté Zoho). */
export const ADRESSE_SONDE = "sonde-livraison@axion-ia.com";

/**
 * Vrai si l'un des champs d'adresse (expéditeur, destinataires, copie : « Nom <a@b> » accepté)
 * désigne la boîte de la sonde. Comparaison en minuscules, sur l'adresse entière.
 */
export function mentionneLaSonde(...champs: ReadonlyArray<string | undefined | null>): boolean {
  return champs.some((c) => (c ?? "").toLowerCase().includes(ADRESSE_SONDE));
}

/** Interrupteur `SONDE_LIVRAISON_ENABLED` (WORKER seulement) : exactement « true » ; éteint par défaut. */
export function sondeLivraisonAllumee(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SONDE_LIVRAISON_ENABLED"]?.trim() === "true";
}
