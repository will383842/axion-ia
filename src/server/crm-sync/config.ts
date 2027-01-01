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

import { envoiCompleterActif } from "@/features/apporteurs-reseau/interrupteur-completer";
import { transmissionPossible } from "@/features/apporteurs-reseau/interrupteur-carnet";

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
 * L'ÉTAPE des contrats (ADR 0051 § m). FERMÉ par défaut. Les empreintes d'adresse COMMANDENT :
 * le CRM suspend toute prospection pour un apporteur sans empreinte, donc sans elles ni étape, ni
 * nom, ni contrat non contresigné ne partent. Soumis au drapeau MAÎTRE et à celui du réseau.
 */
export function isCrmSyncReseauEtapesEnabled(): boolean {
  return (
    isCrmSyncReseauEnabled() &&
    process.env.CRM_SYNC_RESEAU_ETAPES_ENABLED === "true" &&
    process.env.CRM_SYNC_RESEAU_EMPREINTES_ENABLED === "true"
  );
}

/**
 * Ce que la mention publiée (politique de confidentialité, « Réseau d'apporteurs d'affaires »)
 * couvre. Tant qu'elle ne le cite pas, le réglage correspondant ne fait rien partir (ADR 0051 § m).
 * À passer à `true` dans le même lot que la mention complétée (`mention-publiee.spec.ts`). Objet,
 * pour que les essais du canal puissent se placer après cette mise à jour.
 */
export const MENTION_PUBLIEE: { noms: boolean; candidats: boolean } = {
  noms: false,
  candidats: false,
};

/** Prospects et rendez-vous (avant tout contrat). Exige les étapes (donc les empreintes). */
export function isCrmSyncReseauCandidatsEnabled(): boolean {
  return (
    MENTION_PUBLIEE.candidats &&
    isCrmSyncReseauEtapesEnabled() &&
    process.env.CRM_SYNC_RESEAU_CANDIDATS_ENABLED === "true"
  );
}

/** Prénom et nom. Exige les étapes (donc les empreintes). */
export function isCrmSyncReseauNomsEnabled(): boolean {
  return (
    MENTION_PUBLIEE.noms &&
    isCrmSyncReseauEtapesEnabled() &&
    process.env.CRM_SYNC_RESEAU_NOMS_ENABLED === "true"
  );
}

/** Retour arrière des noms : envoie `null` à la place. L'emporte sur les noms. */
export function isCrmSyncReseauNomsRetraitEnabled(): boolean {
  return (
    isCrmSyncReseauEtapesEnabled() && process.env.CRM_SYNC_RESEAU_NOMS_RETIRER_ENABLED === "true"
  );
}

/**
 * Plancher de « informé » : aucune date réglée avant lui n'est retenue. Il doit être POSTÉRIEUR à la
 * mise en ligne de l'information (mention publiée et ligne dans l'espace) : une visite plus ancienne
 * ne l'a pas montrée. Si cette mise en ligne est retardée, RECULER ce plancher avant de fusionner.
 */
export const PLANCHER_INFORMES = new Date("2027-01-03T00:00:00+01:00");

/**
 * `CRM_RESEAU_INFORMES_DEPUIS` : date de publication de la mention. `null` si elle est absente,
 * illisible, sans fuseau ou antérieure au plancher : alors personne n'est « informé ».
 */
export function dateInformesDepuis(): Date | null {
  const date = lireDateAvecFuseau(process.env.CRM_RESEAU_INFORMES_DEPUIS);
  return date && date >= PLANCHER_INFORMES ? date : null;
}

/**
 * Le tableau « Apporteurs au CRM » de la console (lecture seule, site seul). FERMÉ par défaut ;
 * indépendant des réglages d'envoi : il sert aussi de comptage avant l'allumage.
 */
export function isCrmReseauEtapesConsoleEnabled(): boolean {
  return process.env.CRM_RESEAU_ETAPES_CONSOLE_ENABLED === "true";
}

/** Ce que dit l'écran d'état des étapes ; `null` si le canal réseau est éteint. */
export function etatEtapesReseau(): string | null {
  if (!isCrmSyncReseauEnabled()) return null;
  if (process.env.CRM_SYNC_RESEAU_EMPREINTES_ENABLED !== "true")
    return "éteintes : sans les empreintes d'adresse, ni étape, ni nom, ni contrat non contresigné ne partent";
  if (!isCrmSyncReseauEtapesEnabled()) return "éteintes";
  return dateInformesDepuis()
    ? "allumées"
    : "allumées, mais sans date de publication de la mention : personne n'est informé";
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

/**
 * Septième verrou : l'envoi des DÉCLARATIONS d'entreprise (`reseau-declaration.ts`). FERMÉ par
 * défaut. Soumis au drapeau MAÎTRE et à celui du réseau apporteurs.
 */
export function isCrmSyncReseauDeclarationsEnabled(): boolean {
  return isCrmSyncReseauEnabled() && process.env.CRM_SYNC_RESEAU_DECLARATIONS_ENABLED === "true";
}

/** Dernier segment du chemin des déclarations. */
const SEGMENT_DECLARATION = "reseau-apporteur-declaration";

/** Même canal que la photo (identifiant et secret), dernier segment de l'URL remplacé. */
export function configReseauDeclaration(): ConfigReseau | null {
  const config = configReseau();
  return config && { ...config, url: config.url.replace(/[^/]+$/, SEGMENT_DECLARATION) };
}

/**
 * Huitième verrou : l'envoi des INDICATEURS des apporteurs (`reseau-indicateurs.ts`). FERMÉ par
 * défaut. Soumis au drapeau MAÎTRE et à celui du réseau apporteurs.
 */
export function isCrmSyncReseauIndicateursEnabled(): boolean {
  return isCrmSyncReseauEnabled() && process.env.CRM_SYNC_RESEAU_INDICATEURS_ENABLED === "true";
}

/** Dernier segment du chemin des indicateurs. */
const SEGMENT_INDICATEURS = "reseau-apporteur-indicateurs";

/** Même canal que la photo, dernier segment de l'URL remplacé. */
export function configReseauIndicateurs(): ConfigReseau | null {
  const config = configReseau();
  return config && { ...config, url: config.url.replace(/[^/]+$/, SEGMENT_INDICATEURS) };
}

/**
 * Neuvième verrou : l'envoi des DÉMENTIS de présentation (`reseau-dementi.ts`). FERMÉ par défaut.
 * Soumis au drapeau MAÎTRE, à celui du réseau apporteurs et à celui des déclarations.
 */
export function isCrmSyncReseauDementisEnabled(): boolean {
  return (
    isCrmSyncReseauDeclarationsEnabled() && process.env.CRM_SYNC_RESEAU_DEMENTIS_ENABLED === "true"
  );
}

/** Dernier segment du chemin des démentis. */
const SEGMENT_DEMENTI = "reseau-apporteur-dementi";

/** Même canal que la photo, dernier segment de l'URL remplacé. */
export function configReseauDementi(): ConfigReseau | null {
  const config = configReseau();
  return config && { ...config, url: config.url.replace(/[^/]+$/, SEGMENT_DEMENTI) };
}

/**
 * Dixième verrou : la liste « ne pas démarcher » (`reseau-abstention.ts`). FERMÉ par défaut.
 * Soumis au drapeau MAÎTRE et à celui du réseau apporteurs.
 */
export function isCrmSyncReseauAbstentionEnabled(): boolean {
  return isCrmSyncReseauEnabled() && process.env.CRM_SYNC_RESEAU_ABSTENTION_ENABLED === "true";
}

/**
 * Les apporteurs à ne pas démarcher (`reseau-abstention.ts`) : le SIREN de tous, sans fin. FERMÉ par
 * défaut. Soumis au drapeau MAÎTRE seulement : indépendant de `CRM_SYNC_RESEAU_ENABLED` et de
 * `CRM_SYNC_RESEAU_ABSTENTION_ENABLED`.
 */
export function isCrmSyncReseauApporteursExclusEnabled(): boolean {
  return isCrmSyncEnabled() && process.env.CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED === "true";
}

/**
 * L'envoi des COMPLÉMENTS validés (`reseau-complement.ts`). FERMÉ par défaut. Soumis au drapeau
 * MAÎTRE, à celui du réseau apporteurs et à `APPORTEUR_COMPLETER_ENVOI_ENABLED`.
 */
export function isCrmSyncReseauComplementsEnabled(): boolean {
  return isCrmSyncReseauEnabled() && envoiCompleterActif();
}

/** Même canal que la photo, dernier segment de l'URL remplacé. */
export function configReseauComplement(): ConfigReseau | null {
  const config = configReseau();
  return config && { ...config, url: config.url.replace(/[^/]+$/, "reseau-complement-entreprise") };
}

/**
 * L'envoi des CONTACTS TRANSMIS par les apporteurs (`reseau-transmission.ts`). FERMÉ par défaut.
 * Soumis au drapeau MAÎTRE, à celui du réseau apporteurs et à `transmissionPossible` (réglage du
 * carnet, réglage de transmission, réception des retours).
 */
export function isCrmSyncReseauTransmissionsEnabled(): boolean {
  return isCrmSyncReseauEnabled() && transmissionPossible();
}

/** Même canal que la photo, dernier segment de l'URL remplacé. */
export function configReseauTransmission(): ConfigReseau | null {
  const config = configReseau();
  return (
    config && { ...config, url: config.url.replace(/[^/]+$/, "reseau-enrichissement-contact") }
  );
}

/** Type d'événement de l'historique d'attribution (file d'envoi `site-sync`). */
export const EVENEMENT_HISTORIQUE = "reseau_attribution_historique";

/** `lastError` d'une ligne d'historique retenue pour dossier illisible : hors de l'attente. */
export const MOTIF_HISTORIQUE_DOSSIER_ILLISIBLE = "dossier illisible";

/**
 * Onzième verrou : l'HISTORIQUE d'attribution (`reseau-historique.ts`). FERMÉ par défaut. Soumis à
 * la même chaîne de drapeaux que les déclarations.
 */
export function isCrmSyncReseauHistoriqueEnabled(): boolean {
  return (
    isCrmSyncReseauDeclarationsEnabled() &&
    process.env.CRM_SYNC_RESEAU_HISTORIQUE_ENABLED === "true"
  );
}

/** Aucun contact antérieur ne part, quelle que soit la date réglée. */
export const PLANCHER_DECLARATIONS = new Date("2026-12-23T00:00:00+01:00");

const DATE_AVEC_FUSEAU =
  /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * `CRM_RESEAU_DECLARATIONS_DEPUIS` : seuls les contacts envoyés à partir de cette date partent.
 * `null` si elle est absente, illisible, sans fuseau ou antérieure au plancher.
 */
export function dateDeclarationsDepuis(): Date | null {
  const date = lireDateAvecFuseau(process.env.CRM_RESEAU_DECLARATIONS_DEPUIS);
  return date && date >= PLANCHER_DECLARATIONS ? date : null;
}

/**
 * `CRM_RESEAU_HISTORIQUE_DEPUIS` : seules les déclarations reçues à partir de cette date entrent
 * dans l'historique. `null` si elle est absente, illisible ou sans fuseau.
 */
export function dateHistoriqueDepuis(): Date | null {
  return lireDateAvecFuseau(process.env.CRM_RESEAU_HISTORIQUE_DEPUIS);
}

function lireDateAvecFuseau(valeur: string | undefined): Date | null {
  const brut = valeur?.trim() ?? "";
  const m = DATE_AVEC_FUSEAU.exec(brut);
  if (!m) return null;
  // `Date` reporte le 30 février sur mars : le jour du calendrier est vérifié à part.
  const jour = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (jour.toISOString().slice(0, 10) !== brut.slice(0, 10)) return null;
  const date = new Date(brut);
  return Number.isNaN(date.getTime()) ? null : date;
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
