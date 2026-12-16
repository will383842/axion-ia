/**
 * « Ma page web » (lot 5) : les deux alertes Telegram du chef. Module SANS `server-only` : il est atteint par le worker
 * (tsx hors de Next). Fail-soft : ne lève jamais. Aucun nom : l'identifiant technique et un code seulement.
 */
import { sendTelegramRaw } from "@/server/notifications/channels/telegram";
import { isDuplicate, libererDedup } from "@/server/notifications/dedup";
import { resolveTelegramTarget } from "@/server/notifications/routing";

const CATEGORIE_DEDUP = "page-web-chef-telegram";
const TTL_DEDUP_SEC = 7 * 86400;

async function alerter(cle: string, texte: string): Promise<"envoye" | "deja_envoye" | "echec"> {
  let dedupPose = false;
  try {
    const cible = resolveTelegramTarget("apporteurs");
    if (!cible) return "echec";
    if (await isDuplicate(CATEGORIE_DEDUP, cle, TTL_DEDUP_SEC)) return "deja_envoye";
    dedupPose = true;
    const ok = await sendTelegramRaw({
      text: texte,
      brut: true,
      silent: false,
      sansApercuLien: true,
      chatId: cible.chatId,
      botToken: cible.botToken,
    });
    if (!ok) {
      await libererDedup(CATEGORIE_DEDUP, cle);
      return "echec";
    }
    return "envoye";
  } catch {
    if (dedupPose) await libererDedup(CATEGORIE_DEDUP, cle).catch(() => undefined);
    return "echec";
  }
}

/** Une page préparée par l'équipe d'agents attend le clic « Valider et publier ». */
export function alerterPageWebPrete(memberId: string) {
  return alerter(
    `prete-${memberId}`,
    "🧑‍💼 Une page web est prête : à voir et à valider (console, Collaborateurs, À valider).",
  );
}

/** Une préparation n'a pas abouti : le code court du motif, jamais un nom ni un texte. */
export function alerterPageWebBloquee(memberId: string, motif: string) {
  const code = motif.replace(/[^a-z0-9_]/g, "").slice(0, 40);
  return alerter(
    `bloquee-${memberId}-${code}`,
    `⚠️ Une page web n'a pas pu être préparée (${code}). À voir dans la console, Collaborateurs.`,
  );
}
