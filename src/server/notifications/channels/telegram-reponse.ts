/**
 * Canal Telegram du bot DÉDIÉ aux paiements : réponse forcée (`force_reply`) et suppression d'un message.
 *
 * Plan : _TIRELIRE-COMMISSIONS-2026-12-10/PLAN-PAIEMENTS-TELEGRAM.md (F4, étape « 4 caractères »).
 * Fichier à part pour ne pas éditer `telegram-interactif.ts` : même contrat (ne lève jamais, délai de 3 s,
 * AUCUN repli sur le bot principal, variables absentes = rien d'envoyé).
 *
 * ⛔ Ces fonctions ne reçoivent ni ne renvoient jamais le texte saisi par l'administrateur. Les erreurs sont
 * signalées à Sentry sans texte de message : méthode et code seulement.
 */

import { signalerTexteChiffre } from "@/lib/signaler-texte-chiffre";
import { masquerTexteChiffre } from "@/lib/texte-chiffre";

const API = "https://api.telegram.org";
const DELAI_MS = 3000;
const TEXTE_MAX = 4096;

export type ResultatReponseForcee = { ok: boolean; messageId?: number; raison?: string };

function lire(nom: string): string | undefined {
  const v = process.env[nom]?.trim();
  return v ? v : undefined;
}

/** Garde : le jeton des paiements ne doit JAMAIS être celui du bot principal (aucun repli entre les deux). */
function jetonDuBotPrincipal(jeton: string): boolean {
  return jeton === lire("TELEGRAM_BOT_TOKEN");
}

async function signaler(methode: string, detail: string): Promise<void> {
  try {
    const sentry = (await import("@sentry/nextjs")) as unknown as {
      captureMessage: (m: string, o: { level: "warning" }) => void;
    };
    sentry.captureMessage(`[notif:telegram-reponse] ${methode} : ${detail}`, { level: "warning" });
  } catch {
    // Sentry absent : rien d'autre à faire
  }
}

/** Garde sur le texte des envois : appliquée avant toute coupe de longueur. */
async function lisible(texte: string): Promise<string> {
  const propre = masquerTexteChiffre(texte);
  if (propre !== texte) await signalerTexteChiffre({ canal: "telegram", champs: ["text"] });
  return propre;
}

async function appeler(
  methode: string,
  jeton: string,
  corps: Record<string, unknown>,
): Promise<ResultatReponseForcee> {
  try {
    const res = await fetch(`${API}/bot${jeton}/${methode}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (!res.ok) {
      await signaler(methode, `HTTP ${res.status}`);
      return { ok: false, raison: `http_${res.status}` };
    }
    const json = (await res.json()) as { ok?: boolean; result?: unknown };
    if (!json.ok) {
      await signaler(methode, "réponse ok=false");
      return { ok: false, raison: "refuse" };
    }
    const r = json.result as { message_id?: unknown } | boolean | undefined;
    return r && typeof r === "object" && typeof r.message_id === "number"
      ? { ok: true, messageId: r.message_id }
      : { ok: true };
  } catch (e) {
    await signaler(methode, `erreur ${e instanceof Error ? e.name : "inconnue"}`);
    return { ok: false, raison: "erreur_reseau" };
  }
}

/** Envoie un message qui demande une réponse (le champ de saisie s'ouvre sur « répondre à »). */
export async function envoyerMessageForceReply(opts: {
  texte: string;
  repondreA?: number;
  placeholder?: string;
}): Promise<ResultatReponseForcee> {
  const jeton = lire("TELEGRAM_PAIEMENTS_BOT_TOKEN");
  const salon = lire("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS");
  if (!jeton || !salon || jetonDuBotPrincipal(jeton)) return { ok: false, raison: "non_configure" };
  const corps: Record<string, unknown> = {
    chat_id: salon,
    text: (await lisible(opts.texte)).slice(0, TEXTE_MAX),
    reply_markup: {
      force_reply: true,
      selective: true,
      ...(opts.placeholder ? { input_field_placeholder: opts.placeholder.slice(0, 64) } : {}),
    },
  };
  if (opts.repondreA !== undefined) {
    corps.reply_parameters = { message_id: opts.repondreA, allow_sending_without_reply: true };
  }
  return appeler("sendMessage", jeton, corps);
}

/** Supprime un message du salon des paiements (deleteMessage). */
export async function supprimerMessage(messageId: number): Promise<ResultatReponseForcee> {
  const jeton = lire("TELEGRAM_PAIEMENTS_BOT_TOKEN");
  const salon = lire("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS");
  if (!jeton || !salon || jetonDuBotPrincipal(jeton)) return { ok: false, raison: "non_configure" };
  return appeler("deleteMessage", jeton, { chat_id: salon, message_id: messageId });
}
