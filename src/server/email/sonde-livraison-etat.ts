// Sonde de livraison (lot L4e) : types, clés et LECTURE du dernier résultat.
//
// Module léger, sans envoi ni client Zoho : l'écran « E-mails envoyés » (site) le lit sans tirer le
// code du worker. Le passage lui-même est dans `sonde-livraison.ts`.

import { prisma } from "@/lib/prisma";

/** Clés de la table `settings`. */
export const CLE_ETAT = "sonde.livraison.etat";
export const CLE_DERNIER = "sonde.livraison.dernier";

export type ResultatAuth = "pass" | "fail" | "autre" | "absent";

export type VerdictSonde = {
  /**
   * Vrai seulement si SPF, DKIM et DMARC passent, le délai est correct, et l'un au moins de nos
   * deux identifiants (`Message-ID` ou `References`) arrive intact.
   */
  readonly ok: boolean;
  readonly spf: ResultatAuth;
  readonly dkim: ResultatAuth;
  readonly dmarc: ResultatAuth;
  /** `null` : non vérifiable (aucun `Message-ID` posé ou lu). */
  readonly messageIdIntact: boolean | null;
  /** Notre `References` est-il arrivé ? `null` : non vérifiable. Absent des verdicts anciens. */
  readonly referencesGardees?: boolean | null;
  /** Constats sans rien à corriger. Absent des verdicts anciens. */
  readonly informations?: readonly string[];
  /** Délai d'acheminement ; `null` si non mesurable. */
  readonly delaiMs: number | null;
  /** Phrases courtes, sans donnée personnelle, pour l'écran. */
  readonly problemes: readonly string[];
};

export interface DerniereSonde {
  readonly jour: string;
  readonly finLe: string;
  readonly etat: "recu" | "non-recu" | "envoi-echec";
  readonly verdict: VerdictSonde | null;
}

export async function lireValeur(cle: string): Promise<Record<string, unknown> | null> {
  const ligne = await prisma.setting.findUnique({ where: { key: cle }, select: { value: true } });
  const v = ligne?.value;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/** Dernier résultat, pour l'écran « E-mails envoyés ». Fail-soft : `null` si illisible ou jamais fait. */
export async function lireDerniereSonde(): Promise<DerniereSonde | null> {
  try {
    const v = await lireValeur(CLE_DERNIER);
    if (!v) return null;
    const etat = v["etat"];
    if (typeof v["jour"] !== "string" || typeof v["finLe"] !== "string") return null;
    if (etat !== "recu" && etat !== "non-recu" && etat !== "envoi-echec") return null;
    return {
      jour: v["jour"],
      finLe: v["finLe"],
      etat,
      verdict: (v["verdict"] as VerdictSonde | null | undefined) ?? null,
    };
  } catch {
    return null;
  }
}
