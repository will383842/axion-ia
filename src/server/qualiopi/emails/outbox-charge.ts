// I2-3 — ce que l'approbation d'un e-mail de la file « à valider » envoie au worker.
//
// Deux fonctions PURES, appelées à l'identique par `approuverEmailAction` (l'envoi) et par
// `apercuEmailEnAttenteAction` (l'aperçu) : une seule définition de la charge et de l'objet, donc un
// aperçu exact par construction.

import { CLE_SUJET_CHOISI } from "@/server/qualiopi/devis/contenu-email-devis";

/**
 * La charge mise en file : celle de la ligne, plus le message personnalisé saisi.
 * C'est le gabarit qui décide où l'insérer (et s'il le lit).
 */
export function chargeApprouvee(
  payload: unknown,
  message: string | undefined,
): Record<string, unknown> {
  const base =
    payload !== null && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  return { ...base, ...(message ? { messagePersonnalise: message } : {}) };
}

/**
 * L'objet que le worker doit imposer (`sujetForce`), ou `undefined` (le gabarit décide).
 *
 * Règle d'origine : seul un objet retouché à l'approbation s'impose. Exception unique : un devis
 * (`devis-envoi`) dont l'objet a été choisi à l'envoi — la ligne porte alors le marqueur
 * `sujetChoisi` égal à son objet. Sans marqueur, l'objet de la ligne n'est qu'une étiquette de
 * corbeille (« Devis N — Axion-IA », « Convention à signer — … ») : jamais envoyée au client.
 */
export function objetApprouve(
  saisi: string | undefined,
  objetDeLaFile: string,
  devis?: { template: string; payload: Record<string, unknown> },
): string | undefined {
  if (saisi !== undefined) {
    return saisi !== objetDeLaFile ? saisi : undefined;
  }
  if (
    devis?.template === "devis-envoi" &&
    objetDeLaFile.trim() !== "" &&
    devis.payload[CLE_SUJET_CHOISI] === objetDeLaFile
  ) {
    return objetDeLaFile;
  }
  return undefined;
}
