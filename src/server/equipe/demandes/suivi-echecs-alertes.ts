// Suivi des échecs d'envoi des alertes Telegram d'une demande (salon Clients).
//
// Une alerte qui ne part pas est reprise au passage suivant (5 min) : un échec isolé n'est pas un incident.
// Au 3e passage de suite en échec, on laisse une TRACE Sentry (indépendante de Telegram : Telegram peut être
// lui-même la panne) puis on signale dans le salon « Incidents ». Même cadence que la surveillance des passages :
// silence 6 h entre deux signalements, un seul message « rétabli » quand un passage réussit de nouveau.
//
// Aucune donnée personnelle : des nombres et un nom d'étape. Redis absent ou muet = repli sans erreur.
// Sans `server-only` ni import de Next : tourne dans le worker. Imports Telegram paresseux.

import { redis } from "@/lib/redis";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";

export type IssueAlerte = "envoye" | "deja_envoye" | "non_configure" | "echec";

export const SEUIL_ECHECS_ALERTES = 3;
/** Le compteur expire s'il n'est pas relancé : des échecs espacés de plus d'une heure ne sont pas « de suite ». */
const TTL_COMPTEUR_SEC = 3600;
export const SILENCE_ECHECS_SEC = 6 * 3600;
const TTL_ETAT_SEC = 30 * 86_400;
const CLE_COMPTEUR = "apporteurs:echecs-alertes-demandes:compteur";
const CLE_ETAT = "apporteurs:echecs-alertes-demandes:en-cours";
const CLE_VERROU_RETABLI = "apporteurs:echecs-alertes-demandes:verrou-retabli";
/** Verrou court : un seul passage envoie le « rétabli » ; il saute seul si le worker meurt en route. */
const TTL_VERROU_RETABLI_SEC = 60;
const CATEGORIE = "apporteurs-surveillance";
const CLE_SIGNAL = "demandes-alertes-echec";
const CLE_TRACE = "demandes-alertes-echec-trace";

export function texteAlertesEchec(passages: number): string {
  return `⚠️ Les alertes des demandes n'ont pas pu partir sur ${passages} passages de suite (salon Clients). Elles sont reprises toutes les 5 minutes. Regarder Telegram et les travaux en file.`;
}

export function texteAlertesRetabli(): string {
  return "✅ RÉTABLI · Les alertes des demandes repartent.";
}

function stub(): boolean {
  return process.env.REDIS_URL?.includes("stub.invalid") === true;
}

/**
 * Rend `echec` | `ok` | `rien` pour un passage : un seul échec suffit à le dire en échec.
 * Pur.
 */
export function issuePassage(issues: IssueAlerte[]): "echec" | "ok" | "rien" {
  if (issues.includes("echec")) return "echec";
  if (issues.includes("envoye") || issues.includes("deja_envoye")) return "ok";
  return "rien";
}

/**
 * Clôt l'état d'incident EN SILENCE (aucun message) : à appeler quand le passage est éteint (interrupteur),
 * pour qu'un « rétabli » tardif et trompeur ne parte pas à la réactivation. Ne lève jamais.
 */
export async function cloreEchecsAlertes(): Promise<void> {
  try {
    if (stub()) return;
    const { libererDedup } = await import("@/server/notifications/dedup");
    await redis.del(CLE_COMPTEUR);
    if ((await redis.del(CLE_ETAT)) === 1) {
      await libererDedup(CATEGORIE, CLE_SIGNAL);
      await libererDedup(CATEGORIE, CLE_TRACE);
    }
  } catch (e) {
    signalerErreurReseau("demandes-alertes : clôture de l'état d'échec", e);
  }
}

/**
 * Compte les passages en échec de suite et agit au 3e. Ne lève jamais.
 * Rend vrai si un message est parti dans le salon Incidents.
 *
 * Le compteur compte les passages en ÉCHEC, pas les passages consécutifs : un passage « rien » (aucune alerte à
 * envoyer) ne le remet pas à zéro, et son délai d'une heure se prolonge à chaque échec. Deux échecs séparés par
 * des passages vides, dans l'heure, comptent donc « de suite ». Voulu : un passage vide ne prouve pas que Telegram répond.
 */
export async function suivreEchecsAlertes(issues: IssueAlerte[]): Promise<boolean> {
  try {
    if (stub()) return false;
    const verdict = issuePassage(issues);
    if (verdict === "rien") return false;
    const [{ sendTelegramRaw }, { isDuplicate, libererDedup }, { resolveTelegramTarget }] =
      await Promise.all([
        import("@/server/notifications/channels/telegram"),
        import("@/server/notifications/dedup"),
        import("@/server/notifications/routing"),
      ]);

    const envoyer = async (text: string): Promise<boolean> => {
      const cible = resolveTelegramTarget("incidents");
      if (!cible) return false;
      return (
        (await sendTelegramRaw({
          text,
          brut: true,
          silent: false,
          sansApercuLien: true,
          chatId: cible.chatId,
          botToken: cible.botToken,
        })) === true
      );
    };

    if (verdict === "ok") {
      await redis.del(CLE_COMPTEUR);
      if (!(await redis.get(CLE_ETAT))) return false;
      // Un seul gagnant : verrou court. L'état n'est supprimé qu'APRÈS l'envoi réussi ; sinon il reste et le
      // « rétabli » est retenté au passage suivant.
      const verrou = await redis.set(CLE_VERROU_RETABLI, "1", "EX", TTL_VERROU_RETABLI_SEC, "NX");
      if (verrou !== "OK") return false;
      try {
        if (!(await envoyer(texteAlertesRetabli()))) return false;
        await redis.del(CLE_ETAT);
        await libererDedup(CATEGORIE, CLE_SIGNAL);
        await libererDedup(CATEGORIE, CLE_TRACE);
        return true;
      } finally {
        await redis.del(CLE_VERROU_RETABLI).catch(() => undefined);
      }
    }

    // INCR + EXPIRE atomiques : jamais de compteur sans TTL.
    const res = await redis
      .multi()
      .incr(CLE_COMPTEUR)
      .expire(CLE_COMPTEUR, TTL_COMPTEUR_SEC)
      .exec();
    const n = Number(res?.[0]?.[1]);
    if (!Number.isFinite(n)) return false;
    if (n < SEUIL_ECHECS_ALERTES) return false;

    // 1. Trace Sentry d'abord : elle ne dépend pas de l'envoi Telegram. Une fois par silence de 6 h.
    if (!(await isDuplicate(CATEGORIE, CLE_TRACE, SILENCE_ECHECS_SEC))) {
      signalerErreurReseau(
        "demandes-alertes : envoi Telegram en échec de suite",
        new Error("echec-envoi-telegram"),
      );
    }
    // 2. Salon Incidents, silence 6 h. Si cet envoi échoue aussi, on retentera au passage suivant.
    if (await isDuplicate(CATEGORIE, CLE_SIGNAL, SILENCE_ECHECS_SEC)) return false;
    const parti = await envoyer(texteAlertesEchec(n));
    if (!parti) {
      await libererDedup(CATEGORIE, CLE_SIGNAL);
      return false;
    }
    await redis.set(CLE_ETAT, String(n), "EX", TTL_ETAT_SEC);
    return true;
  } catch (e) {
    signalerErreurReseau("demandes-alertes : suivi des échecs", e);
    return false;
  }
}
