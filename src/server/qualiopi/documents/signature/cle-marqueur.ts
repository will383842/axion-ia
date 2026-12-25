/**
 * Clé du marqueur « lien de signature à l'envoi » dans le contenu d'un e-mail en attente.
 * Module pur, sans import : les règles de lecture le lisent sans charger l'envoi ni la session.
 */
export const CLE_MARQUEUR = "lienSignatureALEnvoi" as const;
