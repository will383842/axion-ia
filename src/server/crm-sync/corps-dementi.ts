/**
 * Corps d'un DÉMENTI de présentation destiné au CRM (envoi : `reseau-dementi.ts`).
 *
 * Module PUR : ni base, ni environnement, ni réseau, ni journal. Quatre clés FERMÉES, dans un
 * ordre stable : la clé d'idempotence porte sur la chaîne exacte à signer et à envoyer.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect.
 */

import { createHash } from "node:crypto";

export type AuteurDementi = "entreprise" | "personne";

export interface EntreeDementi {
  apporteurId: string;
  presentationId: string;
  dementiPar: AuteurDementi;
  emisLe: Date;
}

export interface CorpsDementi {
  apporteur_ref: string;
  declaration_ref: string;
  dementi_par: AuteurDementi;
  emis_le: string;
}

export type RaisonRefusDementi =
  "apporteur_invalide" | "presentation_invalide" | "auteur_invalide" | "date_invalide";

export type ResultatCorpsDementi =
  | { ok: true; corps: CorpsDementi; texte: string; cle: string }
  | { ok: false; raison: RaisonRefusDementi };

export type ClasseReponseDementi =
  "acquitte" | "inattendu" | "fige" | "attendre_24h" | "arret_du_passage";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DELAI_DEMENTI_MS = 14 * 24 * 60 * 60 * 1000;

const estUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** ISO 8601 en UTC, à la seconde ; `null` si la date est invalide ou hors des années à 4 chiffres. */
function aLaSeconde(date: Date): string | null {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const iso = date.toISOString();
  return iso.length === 24 ? `${iso.slice(0, 19)}Z` : null;
}

export function construireCorpsDementi(entree: EntreeDementi): ResultatCorpsDementi {
  const refus = (raison: RaisonRefusDementi) => ({ ok: false as const, raison });

  if (!estUuid(entree.apporteurId)) return refus("apporteur_invalide");
  if (!estUuid(entree.presentationId)) return refus("presentation_invalide");
  if (entree.dementiPar !== "entreprise" && entree.dementiPar !== "personne")
    return refus("auteur_invalide");
  const emisLe = aLaSeconde(entree.emisLe);
  if (emisLe === null) return refus("date_invalide");

  const presentationId = entree.presentationId.toLowerCase();
  // L'ordre d'écriture des clés EST l'ordre du corps envoyé.
  const corps: CorpsDementi = {
    apporteur_ref: `site:apporteur:${entree.apporteurId.toLowerCase()}`,
    declaration_ref: `site:presentation:${presentationId}`,
    dementi_par: entree.dementiPar,
    emis_le: emisLe,
  };
  const texte = JSON.stringify(corps);
  const empreinte = createHash("sha256").update(texte, "utf8").digest("hex").slice(0, 32);
  return { ok: true, corps, texte, cle: `site-rdm:${presentationId}:${empreinte}` };
}

/** Le JSON objet de la réponse, ou un objet vide : rien d'autre n'en sort que des comparaisons. */
function lireObjet(corps: string | null | undefined): { resultat?: unknown; erreur?: unknown } {
  try {
    const lu: unknown = JSON.parse(corps ?? "");
    return typeof lu === "object" && lu !== null ? lu : {};
  } catch {
    return {};
  }
}

/**
 * Refus 422 après lesquels le CRM n'a rien écrit et la MÊME clé peut repasser. Liste fermée.
 */
export const MOTIFS_ATTENTE_DEMENTI = [
  "declaration_inconnue",
  "apporteur_inconnu",
  "apporteur_inactif",
] as const;

export type MotifAttenteDementi = (typeof MOTIFS_ATTENTE_DEMENTI)[number];

/** Le motif d'attente porté par le corps d'un 422, ou `null`. */
export function motifAttente(corps: string | null | undefined): MotifAttenteDementi | null {
  const { erreur } = lireObjet(corps);
  return MOTIFS_ATTENTE_DEMENTI.find((m) => m === erreur) ?? null;
}

/**
 * Classe la réponse du CRM. Ne rend QUE des codes fermés : le texte de la réponse ne sort pas.
 * ⚠️ Ce canal nomme son code d'erreur `erreur`, et non `error` comme l'ingestion (`CrmIngestResponse`).
 */
export function lireReponseDementi(
  statut: number,
  corps: string | null | undefined,
): ClasseReponseDementi {
  if (statut === 200) {
    const { resultat } = lireObjet(corps);
    return resultat === "presentation_dementie" || resultat === "deja_dementie"
      ? "acquitte"
      : "inattendu";
  }
  if (statut === 409) return "fige";
  if (statut === 422) return motifAttente(corps) ? "attendre_24h" : "fige";
  return "arret_du_passage";
}

/** Vrai STRICTEMENT après 14 jours. */
export function delaiDementiDepasse(emisLe: Date, maintenant: Date): boolean {
  return maintenant.getTime() - emisLe.getTime() > DELAI_DEMENTI_MS;
}
