/**
 * Événements ENTRANTS du CRM (lot L5) — consentements CRM → site.
 *
 * Le flux principal du chantier est site → CRM. Les consentements font
 * exception : ils doivent converger dans les DEUX sens, faute de quoi les deux
 * systèmes finissent par écrire des états opposés et se réécrire mutuellement
 * (plan §« Synchro BIDIRECTIONNELLE des consentements »).
 *
 * ── 🔴 ANTI-BOUCLE, la règle qui prime sur tout le reste ────────────────────
 * Un événement d'origine `crm` appliqué localement ne repart JAMAIS vers le
 * CRM. Concrètement : ce module n'importe AUCUNE fonction `sync*ToCrm`, et un
 * test l'espionne pour que cela reste vrai. La tentation existera le jour où
 * quelqu'un voudra « propager » l'effet local — c'est précisément la boucle
 * infinie que l'`origin` sert à couper.
 *
 * ── L'asymétrie assumée : l'opposition gagne toujours ───────────────────────
 * `consent_optout` et `erasure` produisent un effet local. `consent_optin`
 * n'en produit AUCUN : un opt-in venu du CRM ne doit pas pouvoir ressusciter
 * une désinscription faite sur le site, où le consentement a été recueilli et
 * où vit le registre de preuve. L'événement est consigné (`ignored`), donc
 * inspectable, mais il ne réécrit rien.
 *
 * ── La correspondance d'adresse, et pourquoi elle est ce qu'elle est ────────
 * Le CRM envoie `email_hash = sha256(email en minuscules)`, NON salé. Le site,
 * lui, indexe ses adresses avec `hashEmailForLookup` — un HMAC CLÉ
 * (`email-hash.ts`), délibérément non reversible sans le secret. Les deux
 * empreintes ne se comparent donc pas, et aucune colonne du site ne porte le
 * sha256 nu.
 *
 * Décision (documentée, pas subie) : `newsletter_subscribers.email` est stocké
 * EN CLAIR (colonne `citext`, jamais chiffrée — contrairement aux
 * submissions). Le sha256 de chaque abonné est donc calculable à la volée. On
 * balaie les abonnés NON DÉSABONNÉS (`pending` et `confirmed`, quelques
 * milliers au plus, quatre colonnes lues) plutôt que d'ajouter une colonne d'index qu'il faudrait
 * remplir, maintenir et migrer pour un flux dont le volume attendu est de
 * quelques événements par jour. Si la liste franchissait
 * `MAX_SCAN_SUBSCRIBERS`, le balayage s'arrête et l'événement est consigné
 * `no_match` — jamais un faux négatif silencieux : c'est le moment d'ajouter
 * la colonne, et le compteur le dira.
 *
 * ── Les contacts transmis par un apporteur (lot 10-E1) ──────────────────────
 * Contrat : `reseau-transmissions-sortant-v1.md` (dépôt du CRM). Un `consent_optout` ou un `erasure`
 * porte alors `subject_ref: site:transmission:<id>` et peut n'avoir AUCUNE empreinte d'adresse
 * (personne connue par son seul numéro). `reseau_enrichissement_pris_en_compte` est l'accusé neutre.
 * Effets sur le carnet : `features/apporteurs-reseau/carnet/retours-crm`.
 */

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { CONSENT_FORM_REFS, recordConsentEvent } from "@/lib/consents";
import {
  bloquerPersonneTransmise,
  effacerPersonneTransmise,
  lireSujetTransmission,
  marquerPriseEnCompte,
  PREFIXE_SUJET,
  trouverPersonneTransmise,
} from "@/features/apporteurs-reseau/carnet/retours-crm";
// Module PUR — surtout pas `desabonner.ts`, qui émet vers le CRM (anti-boucle).
import { VERSION_LETTRE_HISTORIQUE } from "@/server/newsletter/versions";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { mettreContactsAEcart } from "@/server/guides-reseau/mise-a-l-ecart";
import { alertCrmSync } from "./alerts";

import { crmSyncSecret } from "./config";

/** Fenêtre anti-rejeu. Au-delà, une requête interceptée est refusée. */
export const INBOUND_REPLAY_WINDOW_SEC = 300;

/**
 * Plafond du balayage d'abonnés. Volontairement large : à ce jour la liste est
 * de l'ordre du millier. C'est une borne de sécurité, pas un réglage.
 */
export const MAX_SCAN_SUBSCRIBERS = 20_000;

export type CrmInboundEventType =
  "consent_optout" | "consent_optin" | "erasure" | "reseau_enrichissement_pris_en_compte";
/**
 * `lettre` : l'univers de la LETTRE seule (lot L4-C du CRM, qui y fera passer
 * son désabonnement) ; traité comme `business` pour l'abonné du site.
 */
export type CrmInboundScope = "business" | "vivier" | "lettre";

export interface CrmInboundPayload {
  event_id: string;
  event_type: CrmInboundEventType;
  person_key?: string;
  /** `null` : personne transmise sans adresse, ou accusé neutre. Jamais `null` sans `subject_ref`. */
  email_hash: string | null;
  /** Seulement pour un contact transmis : `site:transmission:<id>`. */
  subject_ref?: string;
  scope: CrmInboundScope;
  origin: "crm";
  occurred_at: string;
}

export type CrmInboundOutcome = "applied" | "no_match" | "ignored" | "duplicate";

export interface CrmInboundResult {
  ok: true;
  outcome: CrmInboundOutcome;
}

// ── Signature ───────────────────────────────────────────────────────────────

/**
 * HMAC-SHA256 de `<horodatage>.<corps brut>`, en hexadécimal.
 *
 * L'horodatage est DANS la signature, pas seulement à côté : sans lui, une
 * requête légitime interceptée resterait rejouable pour l'éternité. C'est
 * exactement le contrat que le site applique déjà dans l'autre sens
 * (`crm-sync/emit.ts`), en miroir — un seul schéma à comprendre pour les deux
 * directions.
 */
export function signInboundBody(secret: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export type InboundAuthFailure = "missing_secret" | "missing_headers" | "stale" | "bad_signature";

/**
 * Vérifie en-têtes + fenêtre + signature. Retourne `null` si tout est bon.
 *
 * Comparaison à temps constant : une comparaison de chaînes ordinaire fuit,
 * caractère par caractère, la longueur du préfixe correct — de quoi
 * reconstruire une signature valide en quelques milliers de requêtes.
 */
export function verifyInboundRequest(input: {
  rawBody: string;
  timestamp: string | null;
  signature: string | null;
  now?: Date;
}): InboundAuthFailure | null {
  const secret = crmSyncSecret();
  if (!secret) return "missing_secret";

  const { timestamp, signature } = input;
  if (!timestamp || !signature) return "missing_headers";

  const sent = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(sent)) return "missing_headers";

  const nowSec = Math.floor((input.now?.getTime() ?? Date.now()) / 1000);
  if (Math.abs(nowSec - sent) > INBOUND_REPLAY_WINDOW_SEC) return "stale";

  const expected = signInboundBody(secret, timestamp, input.rawBody);
  if (expected.length !== signature.length) return "bad_signature";

  try {
    const ok = timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex"));
    return ok ? null : "bad_signature";
  } catch {
    return "bad_signature";
  }
}

// ── Contrat du corps ────────────────────────────────────────────────────────

const EVENT_TYPES: ReadonlySet<string> = new Set(["consent_optout", "consent_optin", "erasure"]);
const SCOPES: ReadonlySet<string> = new Set(["business", "vivier", "lettre"]);
const SHA256_HEX = /^[0-9a-f]{64}$/i;
const PRISE_EN_COMPTE = "reseau_enrichissement_pris_en_compte";
/** Ces six champs et rien d'autre : un champ de plus pourrait dire la décision du CRM. */
const CLES_PRISE_EN_COMPTE: ReadonlySet<string> = new Set([
  "schema_version",
  "event_id",
  "event_type",
  "subject_ref",
  "origin",
  "occurred_at",
]);

function lirePriseEnCompte(raw: Record<string, unknown>): CrmInboundPayload | null {
  if (Object.keys(raw).some((k) => !CLES_PRISE_EN_COMPTE.has(k))) return null;
  const { schema_version, event_id, subject_ref, origin, occurred_at } = raw;
  if (schema_version !== 1 || origin !== "crm") return null;
  if (typeof event_id !== "string" || event_id.length === 0 || event_id.length > 80) return null;
  if (typeof subject_ref !== "string" || !lireSujetTransmission(subject_ref)) return null;
  if (typeof occurred_at !== "string" || Number.isNaN(Date.parse(occurred_at))) return null;
  return {
    event_id,
    event_type: PRISE_EN_COMPTE,
    email_hash: null,
    subject_ref,
    scope: "business",
    origin: "crm",
    occurred_at,
  };
}

/**
 * Valide le corps à la main plutôt qu'avec Zod, pour une raison de fond : le
 * contrat est un MIROIR de l'émetteur CRM, et chaque règle ci-dessous a un
 * pendant exact de l'autre côté. Les écrire explicitement rend la comparaison
 * ligne à ligne possible entre deux dépôts qu'aucun compilateur ne relie.
 */
export function parseInboundPayload(input: unknown): CrmInboundPayload | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;

  if (raw.event_type === PRISE_EN_COMPTE) return lirePriseEnCompte(raw);

  const eventId = raw.event_id;
  if (typeof eventId !== "string" || eventId.length === 0 || eventId.length > 80) return null;

  const eventType = raw.event_type;
  if (typeof eventType !== "string" || !EVENT_TYPES.has(eventType)) return null;

  // Contact transmis : `subject_ref` suffit à le retrouver, l'empreinte peut manquer.
  const sujet = raw.subject_ref;
  const transmis = typeof sujet === "string" && sujet.startsWith(PREFIXE_SUJET);
  if (transmis) {
    if (!lireSujetTransmission(sujet) || eventType === "consent_optin") return null;
    if (raw.scope !== "business") return null;
  }

  const emailHash = raw.email_hash;
  if (emailHash === null) {
    if (!transmis) return null;
  } else if (typeof emailHash !== "string" || !SHA256_HEX.test(emailHash)) {
    return null;
  }

  const scope = raw.scope;
  if (typeof scope !== "string" || !SCOPES.has(scope)) return null;

  // `origin` est refusé s'il ne vaut pas `crm` : un événement dont on ne peut
  // pas affirmer la provenance ne peut pas être protégé contre la boucle.
  if (raw.origin !== "crm") return null;

  const occurredAt = raw.occurred_at;
  if (typeof occurredAt !== "string" || Number.isNaN(Date.parse(occurredAt))) return null;

  // Le CRM envoie `person_key: null` pour un contact transmis.
  const personKey = raw.person_key;
  if (personKey !== undefined && personKey !== null && typeof personKey !== "string") return null;

  return {
    event_id: eventId,
    event_type: eventType as CrmInboundEventType,
    email_hash: typeof emailHash === "string" ? emailHash.toLowerCase() : null,
    ...(transmis ? { subject_ref: sujet } : {}),
    scope: scope as CrmInboundScope,
    origin: "crm",
    occurred_at: occurredAt,
    ...(typeof personKey === "string" ? { person_key: personKey } : {}),
  };
}

// ── Traitement ──────────────────────────────────────────────────────────────

/** sha256(adresse en minuscules) — le hachage NON salé que produit le CRM. */
export function sha256Email(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

/**
 * Applique un événement entrant. Idempotent par `event_id`.
 *
 * Ne lève jamais pour un doublon : un émetteur qui retente après un timeout a
 * raison de retenter, et doit obtenir un succès. C'est la définition même de
 * l'idempotence — pas une tolérance, un contrat.
 */
export async function processInboundEvent(payload: CrmInboundPayload): Promise<CrmInboundResult> {
  // Idempotence : la contrainte UNIQUE sur `event_id` porte la garantie, ce
  // pré-contrôle n'est qu'un raccourci. Deux livraisons simultanées passeront
  // toutes les deux ici, et c'est la base qui tranchera (cf. le catch plus bas).
  const existing = await prisma.crmInboundEvent.findUnique({
    where: { eventId: payload.event_id },
    select: { id: true },
  });
  if (existing) return { ok: true, outcome: "duplicate" };

  const outcome = await applyEffect(payload);

  try {
    await prisma.crmInboundEvent.create({
      data: {
        eventId: payload.event_id,
        eventType: payload.event_type,
        // Colonne obligatoire : vide quand le CRM n'a aucune adresse.
        emailHash: payload.email_hash ?? "",
        scope: payload.scope,
        // `Prisma.InputJsonValue` n'accepte pas un `Record<string, unknown>`
        // (une valeur `unknown` pourrait être une fonction). Le corps est
        // pourtant du JSON par construction — il vient d'un `JSON.parse` — d'où
        // ce passage par `object`, qui dit exactement cela au compilateur.
        payload: payload as unknown as object,
        processedAt: new Date(),
        outcome,
      },
    });
  } catch (error) {
    // Course entre deux livraisons du même événement : la seconde viole
    // l'unicité (P2002). L'effet local étant idempotent, la bonne réponse est
    // un succès. MAIS seulement pour P2002 : une panne DB transitoire déguisée
    // en « doublon » renverrait 200 à l'émetteur — l'événement ne serait
    // JAMAIS consigné et jamais retenté (défaut relevé en revue adversariale).
    const isUniqueViolation =
      typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
    if (isUniqueViolation) {
      return { ok: true, outcome: "duplicate" };
    }
    console.error(
      "[crm-sync][entrant] écriture du journal en échec (l'émetteur retentera):",
      error,
    );
    throw error;
  }

  return { ok: true, outcome };
}

async function applyEffect(payload: CrmInboundPayload): Promise<CrmInboundOutcome> {
  // 🔴 L'opposition gagne toujours : seules les oppositions agissent. Un
  // opt-in venu du CRM ne ressuscite jamais une désinscription faite ici.
  if (payload.event_type === "consent_optin") return "ignored";

  const transmissionId = payload.subject_ref ? lireSujetTransmission(payload.subject_ref) : null;

  if (payload.event_type === PRISE_EN_COMPTE) {
    if (!transmissionId) return "ignored";
    const connue = await marquerPriseEnCompte(transmissionId, new Date(payload.occurred_at));
    return connue ? "applied" : "no_match";
  }

  if (!transmissionId) return appliquerParAdresse(payload);

  // Contact transmis : l'opposition vaut des deux côtés, l'adresse (lettre, guide) ET le carnet.
  const personne = await trouverPersonneTransmise(transmissionId, payload.email_hash);
  if (personne.plafonne) {
    await alertCrmSync({
      kind: "scan_capped",
      detail: "Balayage des carnets plafonné : une opposition du CRM peut être ratée.",
    });
  }
  // L'opposition d'adresse D'ABORD : une fois la fiche vidée, l'adresse ne se retrouve plus.
  if (personne.adresse) await poserOppositionCrm(personne.adresse);
  const parAdresse = payload.email_hash ? await appliquerParAdresse(payload) : "no_match";
  const carnet =
    payload.event_type === "erasure"
      ? await effacerPersonneTransmise(personne)
      : await bloquerPersonneTransmise(personne);
  return carnet || parAdresse === "applied" ? "applied" : "no_match";
}

async function appliquerParAdresse(payload: CrmInboundPayload): Promise<CrmInboundOutcome> {
  const empreinte = payload.email_hash;
  if (!empreinte) return "no_match";

  // 🔴 D-STOP-2 : l'arrêt GLOBAL (opposition d'adresse + mise à l'écart du contact du guide réseau)
  // ne vaut que pour les portées `business` et `vivier`. Un simple désabonnement de la LETTRE
  // (portée `lettre`) n'est PAS un « stop » : il garde son seul effet, sur la lettre.
  //  - lettre   : lettre seulement ;
  //  - business : guide réseau d'abord, puis lettre (+ opposition d'adresse si l'abonné est connu) ;
  //  - vivier   : guide réseau seulement, la lettre n'est jamais touchée.
  // Ordre « guide puis lettre » voulu : si le guide lève, la lettre n'est pas encore touchée et le
  // rejeu retrouve tout (journal exact, pas de `no_match` à tort). Chaque étape est rejouable.
  const scope = payload.scope;
  if (scope === "lettre") {
    return (await desabonnerLettre(empreinte, false)) ? "applied" : "no_match";
  }
  const guide = await arreterGuideReseau(empreinte);
  const lettre = scope === "business" ? await desabonnerLettre(empreinte, true) : false;
  return lettre || guide ? "applied" : "no_match";
}

/**
 * Opposition d'adresse venue du CRM : écrite DIRECTEMENT, `crmEnAttenteDepuis = null` (le CRM en est
 * la source, il ne doit jamais la recevoir en retour). Aucun `sync*ToCrm`. Faux si la clé est vide.
 */
async function poserOppositionCrm(adresse: string): Promise<boolean> {
  const cle = hashEmailForLookup(adresse);
  if (!cle) return false;
  await prisma.emailOpposition.upsert({
    where: { emailHash: cle },
    create: { emailHash: cle, source: "crm-optout", crmEnAttenteDepuis: null },
    update: {},
  });
  return true;
}

/**
 * Arrête le guide réseau pour l'adresse dont on reçoit le hash : balayage borné des demandes de
 * guide (les plus récentes d'abord), puis, pour chaque adresse trouvée, une opposition locale et la
 * mise à l'écart des contacts (jamais de suppression). Aucune adresse dans les journaux.
 */
async function arreterGuideReseau(emailHash: string): Promise<boolean> {
  const demandes = await prisma.guideRequest.findMany({
    select: { email: true },
    // Les demandes les plus récentes d'abord ; `id` départage (ordre total, déterministe).
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: MAX_SCAN_SUBSCRIBERS,
  });
  const cible = emailHash.toLowerCase();
  const adresses = new Set<string>();
  for (const d of demandes) {
    if (sha256Email(d.email) === cible) adresses.add(d.email);
  }
  let trouve = false;
  for (const adresse of adresses) {
    // L'opposition D'ABORD, l'écart ENSUITE : si l'écart échoue, le rejeu repasse ici.
    if (!(await poserOppositionCrm(adresse))) continue;
    trouve = true;
    await mettreContactsAEcart(adresse);
  }

  if (!trouve && demandes.length >= MAX_SCAN_SUBSCRIBERS) {
    console.warn(
      `[crm-sync][entrant] balayage des demandes de guide plafonné à ${MAX_SCAN_SUBSCRIBERS} — ` +
        "la correspondance par empreinte n'est plus exhaustive.",
    );
    await alertCrmSync({
      kind: "scan_capped",
      detail: "Balayage des demandes de guide plafonné : un optout CRM peut être raté.",
    });
  }
  return trouve;
}

/** Effet historique sur la lettre : vrai si un abonné a été désabonné. */
async function desabonnerLettre(emailHash: string, avecOpposition: boolean): Promise<boolean> {
  const abonne = await findSubscriberByHash(emailHash);
  if (!abonne) return false;

  // Portée `business` seulement : un stop vaut partout, l'adresse (connue en clair ici) est opposée.
  // Jamais pour la portée `lettre`. D'abord l'opposition : si la suite lève, l'abonné est encore là.
  if (avecOpposition) await poserOppositionCrm(abonne.email);

  const maintenant = new Date();

  // 🔴 Lot L3 (2026-09-24) — le RETRAIT s'écrit au registre de preuve, comme
  // sur les deux autres chemins (lien public, console). Sans cette ligne, le
  // registre gardait l'accord et jamais son retrait : il racontait une
  // personne toujours consentante. Même référence que l'accord retiré.
  // ⚠️ Registre LOCAL seulement : `recordConsentEvent` n'émet rien vers le
  // CRM — l'anti-boucle ci-dessus reste entière (aucun `sync*ToCrm` ici).
  //
  // La preuve D'ABORD, le statut ENSUITE : si l'écriture du statut échoue,
  // l'erreur remonte, le CRM retente, l'abonné est encore trouvé (il n'est pas
  // désabonné) et la transition se rejoue. Dans l'ordre inverse, la nouvelle
  // tentative ne le trouvait plus : `no_match`, et l'`optout` jamais écrit.
  // Le prix : une seconde ligne `optout` si l'on rejoue — le registre est
  // append-only, un retrait répété ne ment pas.
  const preuve = await recordConsentEvent({
    email: abonne.email,
    formRef: abonne.consentFormRef ?? CONSENT_FORM_REFS.newsletter,
    consentVersion: abonne.consentVersion ?? VERSION_LETTRE_HISTORIQUE,
    action: "optout",
    occurredAt: maintenant,
  });
  if (!preuve) {
    // L'opposition gagne quand même : la désinscription est appliquée, c'est
    // sa preuve qui manque — dit, jamais tu.
    console.error(
      `[crm-sync][entrant] opposition appliquée SANS preuve « optout » au registre (abonné ${abonne.id}).`,
    );
  }

  await prisma.newsletterSubscriber.update({
    where: { id: abonne.id },
    data: { status: "unsubscribed", unsubscribedAt: maintenant },
  });

  return true;
}

/**
 * Retrouve un abonné par sha256 non salé de son adresse.
 *
 * Un balayage, assumé : cf. l'en-tête du module. On regarde les abonnés
 * `pending` ET `confirmed` — désinscrire un abonné déjà `unsubscribed` ne
 * changerait rien ; un `pending` (ancien double opt-in) n'est abonné à rien,
 * mais sa ligne peut encore être confirmée ou exportée demain : une opposition
 * venue du CRM doit la fermer aussi, et en laisser la preuve.
 */
export async function findSubscriberIdByHash(emailHash: string): Promise<string | null> {
  return (await findSubscriberByHash(emailHash))?.id ?? null;
}

interface AbonneTrouve {
  readonly id: string;
  readonly email: string;
  readonly consentFormRef: string | null;
  readonly consentVersion: string | null;
}

/** Comme `findSubscriberIdByHash`, avec ce qu'il faut pour écrire la preuve du retrait. */
async function findSubscriberByHash(emailHash: string): Promise<AbonneTrouve | null> {
  const subscribers = await prisma.newsletterSubscriber.findMany({
    where: { status: { in: ["pending", "confirmed"] } },
    select: { id: true, email: true, consentFormRef: true, consentVersion: true },
    // Ordre STABLE : sans lui, le sous-ensemble tronqué au plafond serait
    // non déterministe — le même optout pourrait alterner match/no_match.
    orderBy: { id: "asc" },
    take: MAX_SCAN_SUBSCRIBERS,
  });

  const target = emailHash.toLowerCase();
  for (const sub of subscribers) {
    if (sha256Email(sub.email) === target) {
      return {
        id: sub.id,
        email: sub.email,
        consentFormRef: sub.consentFormRef ?? null,
        consentVersion: sub.consentVersion ?? null,
      };
    }
  }

  if (subscribers.length >= MAX_SCAN_SUBSCRIBERS) {
    // Ne PAS taire : au-delà du plafond, un `no_match` cesse d'être une
    // information fiable — un optout raté en silence est exactement le genre
    // d'échec que ce lot existe pour rendre VISIBLE. Alerte Telegram (kind
    // dédié, anti-bruit horaire) en plus du log : un warn que personne ne
    // lit n'est pas un signal (leçon fondatrice).
    console.warn(
      `[crm-sync][entrant] balayage plafonné à ${MAX_SCAN_SUBSCRIBERS} abonnés — ` +
        "la correspondance par empreinte n'est plus exhaustive.",
    );
    await alertCrmSync({
      kind: "scan_capped",
      detail: `Balayage plafonné à ${MAX_SCAN_SUBSCRIBERS} abonnés non désabonnés : un optout CRM peut être raté. Poser une colonne d'empreinte indexée.`,
    });
  }

  return null;
}
