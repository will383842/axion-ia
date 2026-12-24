/**
 * Retours du CRM pour le réseau d'apporteurs (CRM12) : l'opposition « réseau ».
 *
 * Elle coupe l'ANIMATION du réseau (annonces de challenge), rien d'autre : ni relevé, ni avenant,
 * ni contrat, et aucune opposition d'adresse n'est posée.
 *
 * Deux messages, même effet :
 *  · `consent_optout` de portée `reseau` (route `crm-webhook`) ;
 *  · `reseau_apporteur_changed` avec `newsletter_reseau: false` (route `crm-reseau-webhook`).
 * `consent_optin` et `true` sont consignés `ignored` : ils ne lèvent jamais une opposition.
 *
 * Effet d'abord (idempotent, la première date reste), journal ensuite : une panne entre les deux est
 * réparée par le rejeu. La personne n'est cherchée que par son identifiant ; aucune adresse n'est
 * écrite ; le journal ne garde que des champs contrôlés, jamais le corps brut.
 *
 * 🔴 ANTI-BOUCLE : aucune fonction `sync*ToCrm` n'est appelée ici.
 */

import { prisma } from "@/lib/prisma";

import { alertCrmSync } from "./alerts";

export type EvenementReseau = "consent_optout" | "consent_optin" | "reseau_apporteur_changed";

export interface MessageReseau {
  readonly eventId: string;
  readonly eventType: EvenementReseau;
  readonly apporteurId: string;
  /** Vide pour `reseau_apporteur_changed`, qui n'en porte pas. */
  readonly emailHash: string;
  readonly occurredAt: string;
  /** `null` : message sans effet (opt-in, `newsletter_reseau: true`). */
  readonly source: "crm_optout" | "crm_newsletter" | null;
  /** Ce qui est gardé au journal : champs contrôlés seulement. */
  readonly journal: Record<string, string | number | boolean>;
}

export type IssueReseau = "applied" | "no_match" | "ignored" | "duplicate";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const EST_UUID = new RegExp(`^${UUID}$`, "i");
const SUJET = new RegExp(`^site:apporteur:(${UUID})$`, "i");
const ID_EVENEMENT = /^[A-Za-z0-9:_-]{1,80}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/i;
const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

const objet = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null;

const apporteurDe = (x: unknown): string | null =>
  typeof x === "string" ? (SUJET.exec(x)?.[1]?.toLowerCase() ?? null) : null;

const dateValide = (x: unknown): x is string =>
  typeof x === "string" && ISO_8601.test(x) && !Number.isNaN(Date.parse(x));

/** Le message est-il un consentement de portée `reseau` ? (aiguillage de `crm-webhook`) */
export function estConsentementReseau(input: unknown): boolean {
  const raw = objet(input);
  return (
    raw !== null &&
    raw.scope === "reseau" &&
    (raw.event_type === "consent_optout" || raw.event_type === "consent_optin")
  );
}

/** `consent_optout` / `consent_optin` de portée `reseau`. `person_key` est accepté et ignoré. */
export function lireConsentementReseau(input: unknown): MessageReseau | null {
  const raw = objet(input);
  if (!raw || !estConsentementReseau(raw)) return null;
  const { event_id, email_hash, subject_ref, person_key, origin, occurred_at } = raw;
  const eventType = raw.event_type as "consent_optout" | "consent_optin";
  const apporteurId = apporteurDe(subject_ref);
  if (typeof event_id !== "string" || !ID_EVENEMENT.test(event_id)) return null;
  if (typeof email_hash !== "string" || !SHA256_HEX.test(email_hash)) return null;
  if (person_key !== undefined && person_key !== null && typeof person_key !== "string")
    return null;
  if (apporteurId === null || origin !== "crm" || !dateValide(occurred_at)) return null;
  const emailHash = email_hash.toLowerCase();
  return {
    eventId: event_id,
    eventType,
    apporteurId,
    emailHash,
    occurredAt: occurred_at,
    source: eventType === "consent_optout" ? "crm_optout" : null,
    journal: {
      event_id,
      event_type: eventType,
      email_hash: emailHash,
      subject_ref: `site:apporteur:${apporteurId}`,
      scope: "reseau",
      origin: "crm",
      occurred_at,
    },
  };
}

const CLES_CHANGEMENT: ReadonlySet<string> = new Set([
  "schema_version",
  "event_id",
  "event_type",
  "subject_ref",
  "newsletter_reseau",
  "origin",
  "occurred_at",
]);

/** `reseau_apporteur_changed` : contrat fermé, une clé inconnue est refusée. */
export function lireChangementReseau(input: unknown): MessageReseau | null {
  const raw = objet(input);
  if (!raw || Object.keys(raw).some((k) => !CLES_CHANGEMENT.has(k))) return null;
  const { schema_version, event_id, event_type, subject_ref, origin, occurred_at } = raw;
  const abonne = raw.newsletter_reseau;
  const apporteurId = apporteurDe(subject_ref);
  if (schema_version !== 1 || event_type !== "reseau_apporteur_changed") return null;
  if (typeof event_id !== "string" || !EST_UUID.test(event_id)) return null;
  if (typeof abonne !== "boolean") return null;
  if (apporteurId === null || origin !== "crm" || !dateValide(occurred_at)) return null;
  return {
    eventId: event_id,
    eventType: event_type,
    apporteurId,
    emailHash: "",
    occurredAt: occurred_at,
    source: abonne ? null : "crm_newsletter",
    journal: {
      schema_version,
      event_id,
      event_type,
      subject_ref: `site:apporteur:${apporteurId}`,
      newsletter_reseau: abonne,
      origin: "crm",
      occurred_at,
    },
  };
}

const codePrisma = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;

async function appliquerOpposition(m: MessageReseau): Promise<IssueReseau> {
  if (m.source === null) return "ignored";
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: m.apporteurId },
    select: { id: true },
  });
  if (!apporteur) return "no_match";
  try {
    await prisma.apporteurReseauOpposition.upsert({
      where: { apporteurId: apporteur.id },
      create: {
        apporteurId: apporteur.id,
        opposeeLe: new Date(m.occurredAt),
        source: m.source,
        eventId: m.eventId,
      },
      update: {},
    });
  } catch (e) {
    // Deux livraisons simultanées : la ligne est posée par l'autre, l'effet est acquis.
    if (codePrisma(e) !== "P2002") throw e;
  }
  return "applied";
}

/** Applique un message. Idempotent par `event_id` ; lève si la base ne répond pas. */
export async function appliquerRetourReseau(m: MessageReseau): Promise<IssueReseau> {
  const vu = await prisma.crmInboundEvent.findUnique({
    where: { eventId: m.eventId },
    select: { id: true },
  });
  if (vu) return "duplicate";

  const issue = await appliquerOpposition(m);

  try {
    await prisma.crmInboundEvent.create({
      data: {
        eventId: m.eventId,
        eventType: m.eventType,
        emailHash: m.emailHash,
        scope: "reseau",
        payload: m.journal,
        processedAt: new Date(),
        outcome: issue,
      },
    });
  } catch (e) {
    if (codePrisma(e) === "P2002") return "duplicate";
    throw e;
  }

  if (issue === "no_match") {
    await alertCrmSync({
      kind: "reseau_refus",
      detail: "Opposition réseau reçue du CRM pour un apporteur introuvable : rien n'est posé.",
      nature: "opposition-sans-apporteur",
    });
  }
  return issue;
}
