/**
 * Canal Telegram À BOUTONS — bot DÉDIÉ aux paiements apporteurs.
 *
 * Plan : _TIRELIRE-COMMISSIONS-2026-12-10/PLAN-PAIEMENTS-TELEGRAM.md (F2).
 *
 * Pourquoi un fichier à part, et pas le groupe « paiements-apporteurs » de `routing.ts` :
 * `resolveTelegramTarget` retombe sur le bot historique et sur des salons de repli, et ne
 * connaît un bot dédié que pour `calendly` (test codé en dur). Ici, AUCUN repli n'est permis :
 * un bot à webhook ne doit jamais être le bot principal (poser un webhook casserait son
 * `getUpdates`). La résolution (jeton, salon) vit donc ici, lue à chaque appel.
 *
 * Contrat : ne lève jamais ; délai de 3 s par appel ; variables absentes = rien d'envoyé
 * (`non_configure`) ; erreurs signalées à Sentry SANS texte de message, sans donnée de
 * personne et sans jeton.
 */

import { signalerTexteChiffre } from "@/lib/signaler-texte-chiffre";
import { masquerTexteChiffre } from "@/lib/texte-chiffre";

const API = "https://api.telegram.org";
const DELAI_MS = 3000;
const CALLBACK_DATA_MAX_OCTETS = 64;
const TEXTE_MAX = 4096;

export type BoutonTelegram = {
  texte: string;
  /** Renvoyé au webhook au clic (64 octets au plus). Exclusif avec `url`. */
  callbackData?: string;
  /** Ouvre un lien. Exclusif avec `callbackData`. */
  url?: string;
};

export type ResultatTelegram = {
  ok: boolean;
  messageId?: number;
  raison?: string;
  /** Secondes à attendre avant de réessayer (raison `limite_debit`, HTTP 429). */
  retryAfter?: number;
};

/** Coupe à `TEXTE_MAX` caractères COMPLETS (jamais au milieu d'une paire de substitution). */
function couper(texte: string, max: number): string {
  const c = Array.from(texte);
  return c.length <= max ? texte : c.slice(0, max).join("");
}

type Config = { jeton: string; salon?: string };

function lire(nom: string): string | undefined {
  const v = process.env[nom]?.trim();
  return v ? v : undefined;
}

/** Jeton du bot dédié ; salon seulement si demandé. Jamais de repli. */
function config(avecSalon: boolean): Config | undefined {
  const jeton = lire("TELEGRAM_PAIEMENTS_BOT_TOKEN");
  if (!jeton) return undefined;
  // Un bot à webhook ne doit jamais être le bot principal : jeton identique = rien d'envoyé.
  if (jeton === lire("TELEGRAM_BOT_TOKEN")) return undefined;
  if (!avecSalon) return { jeton };
  const salon = lire("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS");
  if (!salon) return undefined;
  return { jeton, salon };
}

/** Message Sentry : méthode et code seulement — ni texte, ni jeton, ni nom. */
async function signaler(methode: string, detail: string): Promise<void> {
  try {
    const sentry = (await import("@sentry/nextjs")) as unknown as {
      captureMessage: (m: string, o: { level: "warning" }) => void;
    };
    sentry.captureMessage(`[notif:telegram-interactif] ${methode} : ${detail}`, {
      level: "warning",
    });
  } catch {
    // Sentry absent : rien d'autre à faire
  }
}

/** Clavier Telegram, ou une raison de refus. `undefined` en entrée = pas de clavier. */
function clavier(
  boutons: BoutonTelegram[][] | undefined,
): { inline_keyboard: unknown[][] } | { raison: string } | undefined {
  if (!boutons) return undefined;
  const lignes: unknown[][] = [];
  for (const ligne of boutons) {
    const sortie: unknown[] = [];
    for (const b of ligne) {
      const a = b.callbackData !== undefined;
      const u = b.url !== undefined;
      if (a === u) return { raison: "bouton_invalide" };
      if (a) {
        if (Buffer.byteLength(b.callbackData!, "utf8") > CALLBACK_DATA_MAX_OCTETS) {
          return { raison: "callback_data_trop_long" };
        }
        sortie.push({ text: b.texte, callback_data: b.callbackData });
      } else {
        sortie.push({ text: b.texte, url: b.url });
      }
    }
    lignes.push(sortie);
  }
  return { inline_keyboard: lignes };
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
): Promise<ResultatTelegram> {
  try {
    const res = await fetch(`${API}/bot${jeton}/${methode}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (!res.ok) {
      // Cas bénins lus dans le corps (sans jamais le copier dans Sentry).
      const json = (await res.json().catch(() => undefined)) as
        { description?: unknown; parameters?: { retry_after?: unknown } } | undefined;
      if (
        res.status === 400 &&
        methode === "editMessageText" &&
        typeof json?.description === "string" &&
        json.description.includes("message is not modified")
      ) {
        return { ok: true };
      }
      // Clic périmé (Telegram n'accepte la réponse que ~15 min) : sans effet, bénin, hors Sentry.
      if (
        res.status === 400 &&
        methode === "answerCallbackQuery" &&
        typeof json?.description === "string" &&
        json.description.includes("query is too old")
      ) {
        return { ok: false, raison: "clic_trop_ancien" };
      }
      if (res.status === 429) {
        const ra = json?.parameters?.retry_after;
        await signaler(methode, "HTTP 429");
        return typeof ra === "number"
          ? { ok: false, raison: "limite_debit", retryAfter: ra }
          : { ok: false, raison: "limite_debit" };
      }
      await signaler(methode, `HTTP ${res.status}`);
      return { ok: false, raison: `http_${res.status}` };
    }
    const json = (await res.json()) as { ok?: boolean; result?: unknown };
    if (!json.ok) {
      await signaler(methode, "réponse ok=false");
      return { ok: false, raison: "refuse" };
    }
    const r = json.result as { message_id?: unknown } | boolean | undefined;
    const messageId =
      r && typeof r === "object" && typeof r.message_id === "number" ? r.message_id : undefined;
    return messageId === undefined ? { ok: true } : { ok: true, messageId };
  } catch (e) {
    const nom = e instanceof Error ? e.name : "inconnue";
    await signaler(methode, `erreur ${nom}`);
    return { ok: false, raison: "erreur_reseau" };
  }
}

/** Envoie un message (texte brut, sans mise en forme) avec des boutons optionnels. */
export async function envoyerAvecBoutons(opts: {
  texte: string;
  boutons?: BoutonTelegram[][];
  repondreA?: number;
}): Promise<ResultatTelegram> {
  const cfg = config(true);
  if (!cfg) return { ok: false, raison: "non_configure" };
  const kb = clavier(opts.boutons);
  if (kb && "raison" in kb) return { ok: false, raison: kb.raison };
  const corps: Record<string, unknown> = {
    chat_id: cfg.salon,
    text: couper(await lisible(opts.texte), TEXTE_MAX),
    link_preview_options: { is_disabled: true },
  };
  if (kb) corps.reply_markup = kb;
  if (opts.repondreA !== undefined) {
    corps.reply_parameters = { message_id: opts.repondreA, allow_sending_without_reply: true };
  }
  return appeler("sendMessage", cfg.jeton, corps);
}

/**
 * Modifie un message déjà envoyé.
 *
 * ⚠️ Sans `boutons` (ou avec `boutons: []`), le clavier existant est RETIRÉ : Telegram
 * remplace tout le message. Pour garder les boutons, les renvoyer à chaque édition.
 * « message is not modified » (HTTP 400) est traité comme un succès.
 */
export async function editerMessage(opts: {
  messageId: number;
  texte: string;
  boutons?: BoutonTelegram[][];
}): Promise<ResultatTelegram> {
  const cfg = config(true);
  if (!cfg) return { ok: false, raison: "non_configure" };
  const kb = clavier(opts.boutons);
  if (kb && "raison" in kb) return { ok: false, raison: kb.raison };
  const corps: Record<string, unknown> = {
    chat_id: cfg.salon,
    message_id: opts.messageId,
    text: couper(await lisible(opts.texte), TEXTE_MAX),
    link_preview_options: { is_disabled: true },
  };
  if (kb) corps.reply_markup = kb;
  return appeler("editMessageText", cfg.jeton, corps);
}

/** Répond au clic (answerCallbackQuery) : arrête le sablier, affiche un court texte. */
export async function repondreAuClic(opts: {
  callbackQueryId: string;
  texte?: string;
}): Promise<ResultatTelegram> {
  const cfg = config(false);
  if (!cfg) return { ok: false, raison: "non_configure" };
  const corps: Record<string, unknown> = { callback_query_id: opts.callbackQueryId };
  if (opts.texte) corps.text = couper(await lisible(opts.texte), 200);
  return appeler("answerCallbackQuery", cfg.jeton, corps);
}
