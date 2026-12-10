/**
 * Réseau d'apporteurs — alerte Telegram IMMÉDIATE quand un rendez-vous annulé n'est pas qualifié (D11a).
 *
 * Même canal que les autres alertes du réseau : le salon « Apporteurs » (`resolveTelegramTarget`),
 * même déduplication (`isDuplicate`). Fichier SÉPARÉ de `alerte-telegram.ts` parce que celui-ci tire
 * `server-only` et Sentry-Next, inutilisables dans le WORKER où tourne le passage quotidien ; ici
 * aucun import de ce genre. FAIL-SOFT : ne lève jamais, une constatation déjà écrite ne se défait pas.
 * Aucun nom de personne ne part : la dénomination de l'entreprise seulement.
 */

import { sendTelegramRaw } from "@/server/notifications/channels/telegram";
import { isDuplicate, libererDedup } from "@/server/notifications/dedup";
import { resolveTelegramTarget } from "@/server/notifications/routing";

import { signalerErreurReseau } from "./signaler";

const CATEGORIE_DEDUP = "apporteurs-telegram";
const TTL_DEDUP_SEC = 7 * 86400;

export async function alerterAnnulationAQualifier(e: {
  presentationId: string;
  rendezVousCle: string;
  denomination: string;
}): Promise<"envoye" | "deja_envoye" | "non_configure" | "echec"> {
  const cle = `annulation-a-qualifier-${e.presentationId}-${e.rendezVousCle}`;
  let dedupPose = false;
  try {
    const cible = resolveTelegramTarget("apporteurs");
    if (!cible) return "non_configure";
    if (await isDuplicate(CATEGORIE_DEDUP, cle, TTL_DEDUP_SEC)) return "deja_envoye";
    dedupPose = true;
    const ok = await sendTelegramRaw({
      text: `⏳ Rendez-vous annulé à qualifier : ${e.denomination}. Dites dans la console qui l'a annulé ; tant que ce n'est pas fait, la réservation reste retenue (Apporteurs › Entreprises › Rendez-vous annulés).`,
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
  } catch (err) {
    if (dedupPose) {
      try {
        await libererDedup(CATEGORIE_DEDUP, cle);
      } catch {
        // La clé expirera d'elle-même.
      }
    }
    signalerErreurReseau("alerte Telegram annulation à qualifier", err);
    return "echec";
  }
}
