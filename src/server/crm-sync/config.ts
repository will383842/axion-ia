/**
 * Synchro site → Axion CRM Pro (lot L2) — configuration et DRAPEAUX.
 *
 * ⚠️ INERTIE, règle n°1 du lot : tant que `CRM_SYNC_ENABLED` n'est pas
 * exactement `"true"`, RIEN ne se passe — aucune ligne d'outbox écrite, aucun
 * appel réseau, aucun job de queue. Le comportement observable du site est
 * strictement identique à celui d'avant ce lot, et le rollback consiste à
 * remettre la variable à `false` (pas de revert, pas de restauration).
 *
 * Les drapeaux sont lus à CHAQUE appel (pas au chargement du module) : une
 * bascule Coolify redémarre le conteneur, mais les tests ont besoin de pouvoir
 * changer d'avis entre deux cas.
 */

/** Le drapeau MAÎTRE. Tout passe par lui. */
export function isCrmSyncEnabled(): boolean {
  return process.env.CRM_SYNC_ENABLED === "true";
}

/**
 * Second verrou, propre aux flux CANDIDATS. Il ne passe à `true` qu'APRÈS que
 * les textes de consentement v2 sont servis en production (séquencement croisé
 * imposé : le CRM REJETTE de toute façon une fiche candidat sans consentement
 * v2, cette garde évite simplement d'envoyer des messages voués au refus).
 */
export function isCrmSyncCandidatesEnabled(): boolean {
  return isCrmSyncEnabled() && process.env.CRM_SYNC_CANDIDATES_ENABLED === "true";
}

/**
 * Troisième verrou (lot L4-S, 2026-09-25) : le flux LETTRE ET GUIDE vers les
 * « personnes » du CRM — `lead_magnet_requested` au clic sur le lien du guide,
 * l'inscription à la lettre transmise à ce même clic, `email_hard_bounced`.
 *
 * FERMÉ par défaut. Il ne s'ouvre qu'une fois le CRM prêt à les recevoir
 * (drapeau `crm.ingest.personnes_enabled` ouvert et contrôlé) : sinon le CRM
 * répond 503 et les lignes s'accumulent, ou pire, une inscription tombe dans
 * sa file d'arbitrage avec l'adresse en clair. Ordre de bascule : voir la PR
 * L4-S et `docs/` du plan.
 *
 * Soumis au drapeau MAÎTRE : `CRM_SYNC_ENABLED` fermé ⇒ fermé.
 */
export function isCrmSyncGuideEnabled(): boolean {
  return isCrmSyncEnabled() && process.env.CRM_SYNC_GUIDE_ENABLED === "true";
}

/**
 * Quatrième verrou (25/10/2026) : la synchro AUTOMATIQUE du dossier client de
 * la console vers le CRM (`dossier_client_synchro`). FERMÉ par défaut. À ouvrir
 * seulement APRÈS `migrate` côté CRM ET ouverture de `CRM_INGEST_DOSSIER_ENABLED`
 * (sinon le CRM répond 503 et les lignes s'accumulent).
 *
 * Soumis au drapeau MAÎTRE : `CRM_SYNC_ENABLED` fermé ⇒ fermé.
 */
export function isCrmSyncDossierEnabled(): boolean {
  return isCrmSyncEnabled() && process.env.CRM_SYNC_DOSSIER_ENABLED === "true";
}

/**
 * Cinquième verrou (25/10/2026) : le RETOUR automatique du CRM vers le dossier
 * client de la console (`POST /api/internal/crm-dossier-webhook`). FERMÉ par
 * défaut : fermé, la route répond 503 (le CRM réessaie sans consommer d'essai)
 * et rien n'est écrit. Indépendant de `CRM_SYNC_DOSSIER_ENABLED` (sens inverse).
 */
export function isCrmInboundDossierEnabled(): boolean {
  return process.env.CRM_INBOUND_DOSSIER_ENABLED === "true";
}

/**
 * Retour du CRM pour le réseau d'apporteurs (CRM12) : l'opposition « réseau ». FERMÉ par défaut :
 * fermé, les routes répondent 503 et rien n'est écrit. La LECTURE des oppositions déjà posées n'en
 * dépend pas.
 */
export function isCrmInboundReseauEnabled(): boolean {
  return process.env.CRM_INBOUND_RESEAU_ENABLED === "true";
}

/**
 * Sixième verrou (lot V2-24) : la photo des apporteurs contresignés (`reseau-apporteur.ts`).
 * FERMÉ par défaut. Soumis au drapeau MAÎTRE.
 */
export function isCrmSyncReseauEnabled(): boolean {
  return isCrmSyncEnabled() && process.env.CRM_SYNC_RESEAU_ENABLED === "true";
}

/**
 * Le seul chemin accepté pour `CRM_RESEAU_URL`. Recopié de `reseau-signature.ts` (chemin signé) :
 * ce module n'importe pas la signature ; un test vérifie l'égalité.
 */
export const CHEMIN_URL_RESEAU = "/api/internal/partners/v1/reseau-apporteur-synchro";

export interface ConfigReseau {
  url: string;
  kid: string;
  secret: string;
}

/** La configuration du canal réseau, ou `null` si une seule valeur manque ou n'est pas sûre. */
export function configReseau(): ConfigReseau | null {
  const url = process.env.CRM_RESEAU_URL?.trim();
  const kid = process.env.CRM_RESEAU_KID?.trim();
  const secret = process.env.CRM_RESEAU_SECRET?.trim();
  if (!url || !kid || !secret) return null;
  if (!/^[a-z0-9-]{1,32}$/.test(kid)) return null;
  if (Buffer.byteLength(secret, "utf8") < 32) return null;
  // Chaque canal a son secret : celui de l'autre n'est pas accepté.
  if (secret === crmSyncSecret()) return null;
  // `?` et `#` même vides : `URL` les efface de `search` et `hash`.
  if (url.includes("?") || url.includes("#")) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  // Chemin BRUT : `URL` normalise « /a/.. » ou « \ », qui passeraient sur `pathname`.
  if (url.replace(/^https:\/\/[^/\\]+/i, "") !== CHEMIN_URL_RESEAU) return null;
  return { url: u.href, kid, secret };
}

/** URL de l'endpoint d'ingestion du CRM (`…/api/internal/site-sync`). */
export function crmSyncUrl(): string | null {
  const url = process.env.CRM_SYNC_URL?.trim();
  return url && url.length > 0 ? url : null;
}

/** Secret partagé du canal (64 hex). Absent ⇒ aucune émission possible. */
export function crmSyncSecret(): string | null {
  const secret = process.env.SITE_SYNC_HMAC_SECRET?.trim();
  return secret && secret.length > 0 ? secret : null;
}

/**
 * Nombre de tentatives avant abandon (`gave_up`). Un refus DÉFINITIF du CRM
 * (422) abandonne immédiatement, sans consommer les tentatives : rejouer un
 * message que le contrat refuse ne le rendra jamais valide.
 */
export const CRM_SYNC_MAX_ATTEMPTS = 8;

/** Délai d'attente d'une émission. Le CRM tourne sur un CPX22 : on est patient, pas infini. */
export const CRM_SYNC_TIMEOUT_MS = 10_000;

/**
 * Backoff exponentiel plafonné à 6 h : 1 min, 2, 4, 8, 16, 32, 64 min, puis 6 h.
 * Un CRM indisponible une nuit entière ne fait donc perdre aucun événement — il
 * fait juste grossir la file, ce que l'observabilité rendra visible.
 */
export function nextAttemptDelayMs(attempts: number): number {
  const base = 60_000 * 2 ** Math.max(0, attempts - 1);
  return Math.min(base, 6 * 60 * 60 * 1000);
}
