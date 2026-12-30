/**
 * Corps ÉLARGI du réseau apporteurs (ADR 0051 § m) : la fiche de suivi, avec l'étape.
 * Module PUR : il reçoit des valeurs déjà prêtes, ne lit rien, n'écrit rien.
 *
 * Clés fermées, construites une à une. Clé absente = inchangé au CRM ; `null` = vider.
 */

import { createHmac } from "node:crypto";

import type { EtapeCrm } from "@/lib/commercial-application/etapes-crm";

export interface FicheEtape {
  reference_externe: string;
  type: "particulier" | "societe" | "inconnu";
  statut: "en_attente" | "actif" | "suspendu" | "termine";
  contrat_signe_le: string | null;
  contrat_fin_le: string | null;
  etape: EtapeCrm;
  etape_le: string | null;
  /** Toujours ensemble avec `nom` ; absents : le CRM garde ce qu'il a. */
  prenom?: string | null;
  nom?: string | null;
  /** Empreintes de l'adresse (5 au plus, l'actuelle en tête) ; absent sur une clôture. */
  empreintes?: readonly string[];
}

function cles(f: FicheEtape): Record<string, unknown> {
  return {
    reference_externe: f.reference_externe,
    type: f.type,
    statut: f.statut,
    contrat_signe_le: f.contrat_signe_le,
    contrat_fin_le: f.contrat_fin_le,
    etape: f.etape,
    etape_le: f.etape_le,
    ...(f.prenom !== undefined ? { prenom: f.prenom } : {}),
    ...(f.nom !== undefined ? { nom: f.nom } : {}),
    ...(f.empreintes !== undefined ? { empreintes: f.empreintes } : {}),
  };
}

/** La chaîne EXACTE à signer puis à envoyer. */
export function corpsEtape(f: FicheEtape, emisLe: Date): string {
  return JSON.stringify({ ...cles(f), emis_le: emisLe.toISOString() });
}

/**
 * Empreinte de SUIVI : un HMAC (un sha256 nu d'un nom se devinerait), sans `emis_le`.
 */
export function empreinteSuiviEtape(f: FicheEtape, secret: string): string {
  return createHmac("sha256", secret)
    .update(`etape-corps-v1:${JSON.stringify(cles(f))}`, "utf8")
    .digest("hex");
}

/**
 * Marque d'un suivi dont le CRM tient une empreinte d'adresse (accusée) : le premier caractère
 * devient « E », qu'aucun condensat hexadécimal minuscule ne produit. Aucune colonne ajoutée.
 */
export const MARQUE_EMPREINTE = "E";

export const porteUneEmpreinte = (suivi: string | null | undefined): boolean =>
  !!suivi?.startsWith(MARQUE_EMPREINTE);

export const marquer = (condensat: string): string => MARQUE_EMPREINTE + condensat.slice(1);
