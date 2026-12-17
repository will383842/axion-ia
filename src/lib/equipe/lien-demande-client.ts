/**
 * Liens signés de la page « demande » du CLIENT (régime garde, lot L5, plan § 8).
 *
 * Module PUR (`node:crypto` seulement) : importable par le worker, la route et la page.
 *
 * - Domaine `demande-client` v1 ; charge `<demandeId>:<action>` avec `action` ∈ `creneau` | `rien_recu`.
 *   Un jeton ne vaut donc que pour UNE action sur UNE demande : le jeton du témoin ne choisit pas un créneau.
 * - Échéance signée : réception + 30 jours (`creneau` et `rien_recu` expirent ensemble).
 * - L'adresse ne porte qu'un identifiant opaque et le jeton : aucun nom, aucune adresse e-mail, aucun
 *   téléphone, aucun nom de collaborateur.
 * - Rien ici n'écrit : vérifier un jeton ne change aucun état.
 */
import { fabriqueLienSigne } from "@/lib/security/lien-signe";

export const ACTIONS_LIEN_CLIENT = ["creneau", "rien_recu"] as const;
export type ActionLienClient = (typeof ACTIONS_LIEN_CLIENT)[number];

export const DUREE_LIEN_CLIENT_JOURS = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const lien = fabriqueLienSigne({
  domaine: "demande-client",
  version: 1,
  cle: "axion-demande-client",
});

export function estIdentifiantDemande(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

export function estActionLienClient(v: unknown): v is ActionLienClient {
  return typeof v === "string" && (ACTIONS_LIEN_CLIENT as readonly string[]).includes(v);
}

/** Le jeton de `action` pour la demande reçue à `recueAt`, ou `null` (identifiant faux, pas de secret en production). */
export function signerLienClient(
  demandeId: string,
  action: ActionLienClient,
  recueAt: Date,
): string | null {
  if (!estIdentifiantDemande(demandeId) || Number.isNaN(recueAt.getTime())) return null;
  const expireA = Math.floor(recueAt.getTime() / 1000) + DUREE_LIEN_CLIENT_JOURS * 86_400;
  return lien.signer(`${demandeId}:${action}`, { expireA });
}

export type LectureLienClient =
  { ok: true; action: ActionLienClient } | { ok: false; motif: "invalide" | "expire" };

/**
 * Lit un jeton : l'action qu'il autorise, ou le motif du refus. « expire » n'est rendu que pour un jeton
 * dont la signature est bonne mais l'échéance passée ; un jeton falsifié reste « invalide ».
 */
export function lireLienClient(
  demandeId: string,
  jeton: string,
  maintenant: number = Math.floor(Date.now() / 1000),
): LectureLienClient {
  if (!estIdentifiantDemande(demandeId) || typeof jeton !== "string" || jeton.length > 200) {
    return { ok: false, motif: "invalide" };
  }
  for (const action of ACTIONS_LIEN_CLIENT) {
    if (lien.verifier(`${demandeId}:${action}`, jeton, { maintenant })) return { ok: true, action };
  }
  // Signature bonne mais échue ? On revérifie à l'instant 0 pour distinguer l'expiré du falsifié.
  for (const action of ACTIONS_LIEN_CLIENT) {
    if (lien.verifier(`${demandeId}:${action}`, jeton, { maintenant: 0 })) {
      return { ok: false, motif: "expire" };
    }
  }
  return { ok: false, motif: "invalide" };
}

/** Adresse de la page client (sans coordonnée, sans nom). */
export function adresseLienClient(base: string, demandeId: string, jeton: string): string {
  return `${base.replace(/\/+$/, "")}/fr/demande/${demandeId}/${jeton}`;
}
