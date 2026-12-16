/**
 * Jetons des boutons Telegram (fiche F4) : génération, lecture et lecture du suivi.
 *
 * Le jeton (16 octets, base64url) n'est JAMAIS gardé : seule son empreinte sha256 l'est (`suivi.ts`).
 * Les lectures tolèrent la table absente (P2021) : résultat neuf, jamais une exception.
 * La consommation (`consommerJeton`, atomique en base) reste dans `suivi.ts`.
 */

import { randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";

import { creerJeton, empreinteDuJeton } from "./suivi";

const absente = (err: unknown) => (err as { code?: unknown })?.code === "P2021";

export type ActionJeton = "payer" | "confirmer" | "fin4";

export interface JetonLu {
  readonly action: string;
  readonly numero: string;
  readonly telegramUserId: string | null;
  readonly montantCents: number;
  readonly expireAt: Date;
  readonly consommeAt: Date | null;
}

/** Jeton aléatoire de 16 octets, en base64url (22 caractères). */
export function genererJeton(): string {
  return randomBytes(16).toString("base64url");
}

/** « p:<jeton> », « o:<jeton> » ou « n:<jeton> » : rien d'autre n'est accepté. */
export function lireCallback(data: unknown): { prefixe: "p" | "o" | "n"; jeton: string } | null {
  if (typeof data !== "string") return null;
  const m = /^([pon]):([A-Za-z0-9_-]{22})$/.exec(data);
  return m ? { prefixe: m[1] as "p" | "o" | "n", jeton: m[2]! } : null;
}

/** « Jeton » d'attente de la saisie : lié au message du bot qui la demande. */
export function jetonDeSaisie(chatId: string, messageId: number): string {
  return `fin4:${chatId}:${messageId}`;
}

export async function lireJeton(jeton: string): Promise<JetonLu | null> {
  try {
    const l = await prisma.apporteurPaiementTelegramJeton.findUnique({
      where: { empreinte: empreinteDuJeton(jeton) },
      select: {
        action: true,
        autofactureNumero: true,
        telegramUserId: true,
        montantCents: true,
        expireAt: true,
        consommeAt: true,
      },
    });
    if (!l) return null;
    return {
      action: l.action,
      numero: l.autofactureNumero,
      telegramUserId: l.telegramUserId,
      montantCents: l.montantCents,
      expireAt: l.expireAt,
      consommeAt: l.consommeAt,
    };
  } catch (err) {
    if (absente(err)) return null;
    throw err;
  }
}

/** Un jeton est utilisable : trouvé, de la bonne action, ni consommé ni expiré. */
export function jetonUtilisable(j: JetonLu | null, action: ActionJeton, now: Date): j is JetonLu {
  return !!j && j.action === action && j.consommeAt === null && j.expireAt > now;
}

/** Crée un jeton d'action (aléatoire) et rend sa valeur ; `null` si la table est absente. */
export async function creerJetonAction(e: {
  action: ActionJeton;
  numero: string;
  telegramUserId: string;
  montantCents: number;
  dureeMs: number;
  now: Date;
}): Promise<string | null> {
  const jeton = genererJeton();
  const r = await creerJeton({
    empreinte: empreinteDuJeton(jeton),
    action: e.action,
    numero: e.numero,
    telegramUserId: e.telegramUserId,
    montantCents: e.montantCents,
    expireAt: new Date(e.now.getTime() + e.dureeMs),
  });
  return r === "cree" ? jeton : null;
}

/** Crée le jeton d'attente de la saisie, lié au message du bot (empreinte déterministe). */
export async function creerJetonDeSaisie(e: {
  chatId: string;
  messageId: number;
  numero: string;
  telegramUserId: string;
  montantCents: number;
  dureeMs: number;
  now: Date;
}): Promise<boolean> {
  const r = await creerJeton({
    empreinte: empreinteDuJeton(jetonDeSaisie(e.chatId, e.messageId)),
    action: "fin4",
    numero: e.numero,
    telegramUserId: e.telegramUserId,
    montantCents: e.montantCents,
    expireAt: new Date(e.now.getTime() + e.dureeMs),
  });
  return r === "cree";
}

export async function lireSuivi(
  numero: string,
): Promise<{ messageId: number | null; payeAt: Date | null } | null> {
  try {
    return await prisma.apporteurPaiementTelegram.findUnique({
      where: { autofactureNumero: numero },
      select: { messageId: true, payeAt: true },
    });
  } catch (err) {
    if (absente(err)) return null;
    throw err;
  }
}

/**
 * Une saisie des 4 caractères est-elle EN ATTENTE de cette personne (jeton « fin4 » ni consommé ni expiré) ?
 * Sert à supprimer tout autre message qu'elle poste pendant ce temps (il pourrait porter les caractères).
 * Table absente (P2021) → `false`.
 */
export async function saisieEnAttentePour(telegramUserId: string, now: Date): Promise<boolean> {
  try {
    const l = await prisma.apporteurPaiementTelegramJeton.findFirst({
      where: { action: "fin4", telegramUserId, consommeAt: null, expireAt: { gt: now } },
      select: { empreinte: true },
    });
    return l !== null;
  } catch (err) {
    if (absente(err)) return false;
    throw err;
  }
}
