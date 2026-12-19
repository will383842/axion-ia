/**
 * Lot 6 · Interrupteur `CONTENU_PAGES_REELLES_V1` (même style que `CONTENU_GUIDE_CONVICTION_V1`).
 *
 * La valeur doit être exactement « true ». Inactif par défaut : comportement d'avant (hôtes d'origine, aucun
 * contrôle d'existence des pages). Actif : hôtes tirés de NEXT_PUBLIC_SITE_URL (défaut inchangé si absente)
 * et pages croisées avec les routes vivantes. Lu à chaque appel ; redémarrer le worker après tout changement.
 *
 * ⚠️ Un revert du lot 5 impose le correctif `sujetDepuisCharge` (execution-io.ts) : accepter
 * `motCle === sujet.question`, sinon les sujets prioritaires seraient rejetés à la reprise.
 */
import { HOTES_DEFAUT, hotesDepuisUrl } from "../roles/pages-reelles";

export type EnvPagesReelles = Readonly<Record<string, string | undefined>>;

export function pagesReellesActif(env: EnvPagesReelles = process.env): boolean {
  return env.CONTENU_PAGES_REELLES_V1 === "true";
}

/** Hôtes du site : éteint ou variable absente = liste d'origine. */
export function hotesSiteChaine(env: EnvPagesReelles = process.env): ReadonlyArray<string> {
  return pagesReellesActif(env) ? hotesDepuisUrl(env.NEXT_PUBLIC_SITE_URL) : HOTES_DEFAUT;
}
