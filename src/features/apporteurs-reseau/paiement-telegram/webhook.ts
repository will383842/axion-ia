/**
 * Contrôles du webhook Telegram des paiements (fiche F4) : fonctions pures, testées à part.
 * La route (`src/app/api/telegram/paiements/route.ts`) les enchaîne dans l'ordre du plan.
 */

import { createHash, timingSafeEqual } from "node:crypto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Comparaison en temps constant (sha256 des deux, puis timingSafeEqual). */
export function secretValide(recu: string | null, attendu: string | undefined): boolean {
  if (!recu || !attendu) return false;
  const a = createHash("sha256").update(recu, "utf8").digest();
  const b = createHash("sha256").update(attendu, "utf8").digest();
  return timingSafeEqual(a, b);
}

/** « idTelegram:uuidAdmin,idTelegram:uuidAdmin » → Map. Toute entrée mal formée est ignorée. */
export function lireAdmins(brut: string | undefined): Map<string, string> {
  const m = new Map<string, string>();
  for (const part of (brut ?? "").split(",")) {
    const [id, uuid, ...reste] = part.trim().split(":");
    if (reste.length > 0 || !id || !uuid) continue;
    if (!/^\d{1,20}$/.test(id) || !UUID.test(uuid)) continue;
    m.set(id, uuid.toLowerCase());
  }
  return m;
}

export type EvenementPaiement =
  | {
      type: "clic";
      updateId: number;
      chatId: string;
      fromId: string;
      clicId: string;
      data: string;
      messageId: number | null;
    }
  | {
      type: "reponse";
      updateId: number;
      chatId: string;
      fromId: string;
      messageId: number;
      repondAMessageId: number;
      texte: string;
    }
  | {
      /** Message simple (ni clic ni réponse à un bot), ou message MODIFIÉ : le texte n'est jamais lu. */
      type: "message";
      updateId: number;
      chatId: string;
      fromId: string;
      messageId: number;
      modifie: boolean;
    };

const entier = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Clics de bouton, réponses à un message du bot et — pour pouvoir effacer une saisie égarée — messages
 * simples ou modifiés d'une personne (type « message », sans texte) ; tout le reste → null.
 * Le texte d'une réponse n'est jamais journalisé par l'appelant.
 */
export function extraireEvenement(update: unknown): EvenementPaiement | null {
  if (!objet(update) || !entier(update.update_id)) return null;
  const updateId = update.update_id;
  const cb = update.callback_query;
  if (objet(cb)) {
    const from = cb.from;
    const msg = cb.message;
    if (!objet(from) || !entier(from.id) || typeof cb.id !== "string") return null;
    if (!objet(msg) || !objet(msg.chat) || !entier(msg.chat.id)) return null;
    if (typeof cb.data !== "string") return null;
    return {
      type: "clic",
      updateId,
      chatId: String(msg.chat.id),
      fromId: String(from.id),
      clicId: cb.id,
      data: cb.data,
      messageId: entier(msg.message_id) ? msg.message_id : null,
    };
  }
  // Message MODIFIÉ : jamais traité comme une réponse (il pourrait porter les 4 caractères) ; seulement
  // signalé pour être supprimé si une saisie est en attente de cette personne.
  const mod = update.edited_message;
  if (objet(mod)) {
    const from = mod.from;
    if (!objet(from) || !entier(from.id) || from.is_bot === true) return null;
    if (!objet(mod.chat) || !entier(mod.chat.id) || !entier(mod.message_id)) return null;
    return {
      type: "message",
      updateId,
      chatId: String(mod.chat.id),
      fromId: String(from.id),
      messageId: mod.message_id,
      modifie: true,
    };
  }
  const m = update.message;
  if (objet(m) && !objet(m.reply_to_message)) {
    const from = m.from;
    if (!objet(from) || !entier(from.id) || from.is_bot === true) return null;
    if (!objet(m.chat) || !entier(m.chat.id) || !entier(m.message_id)) return null;
    return {
      type: "message",
      updateId,
      chatId: String(m.chat.id),
      fromId: String(from.id),
      messageId: m.message_id,
      modifie: false,
    };
  }
  if (objet(m) && objet(m.reply_to_message)) {
    const from = m.from;
    if (!objet(from) || !entier(from.id) || from.is_bot === true) return null;
    if (!objet(m.chat) || !entier(m.chat.id) || !entier(m.message_id)) return null;
    // Seulement une réponse à un message d'un BOT (le nôtre : le jeton de saisie le confirme ensuite) ;
    // toute autre réponse est un message simple.
    const cible = m.reply_to_message.from;
    if (!entier(m.reply_to_message.message_id)) return null;
    // Sans `text` (photo avec légende…) : message simple, pour passer par le contrôle de saisie en attente.
    if (!objet(cible) || cible.is_bot !== true || typeof m.text !== "string") {
      return {
        type: "message",
        updateId,
        chatId: String(m.chat.id),
        fromId: String(from.id),
        messageId: m.message_id,
        modifie: false,
      };
    }
    return {
      type: "reponse",
      updateId,
      chatId: String(m.chat.id),
      fromId: String(from.id),
      messageId: m.message_id,
      repondAMessageId: m.reply_to_message.message_id,
      texte: m.text,
    };
  }
  return null;
}
