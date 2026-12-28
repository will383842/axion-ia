/**
 * Réseau d'apporteurs — SURVEILLANCE des passages d'argent (critique #2464, point 5).
 *
 * Un passage qui ne trouve rien se tait (doctrine du worker) : une panne était donc
 * indiscernable d'une journée calme. On horodate le dernier passage RÉUSSI (aucune étape en
 * erreur) dans Redis, sans migration, et un contrôle alerte quand il est trop ancien :
 *   · `reseau-quotidien`   : au-delà de 26 h (un passage par jour + 2 h de marge) ;
 *   · `reseau-facturation` : au-delà de 3 h (un passage par heure).
 * Clé absente (Redis vidé, premier jour) = alerte aussi : on ne peut pas prouver que ça tourne.
 *
 * Alerte INTERNE seulement (e-mail à Williams + Telegram si configuré), dédoublonnée par jour.
 * Jamais d'e-mail à un apporteur. Aucun `server-only` : tourne dans le WORKER. Fail-soft.
 *
 * Limite assumée : le contrôle tourne dans le worker ; un worker entièrement arrêté ne peut pas
 * s'alerter lui-même (relève de la supervision Coolify).
 */

import { redis } from "@/lib/redis";

import { alerteInterne } from "./alerte-interne";
import { jourParis } from "./autofacture-donnees";
import { signalerErreurReseau } from "./signaler";
import { PREFIXE_PASSAGE, redisDeBuild, TTL_PASSAGE_SEC } from "./surveillance-horloge";

export { noterPassageReussi } from "./surveillance-horloge";

export type PassageSurveille = "reseau-quotidien" | "reseau-facturation" | "reponses-entrantes";

export const SEUIL_HEURES: Record<PassageSurveille, number> = {
  "reseau-quotidien": 26,
  "reseau-facturation": 3,
  // Relevé des e-mails des apporteurs (toutes les 15 min).
  "reponses-entrantes": 2,
};

/**
 * Passage des demandes (toutes les 5 min, lot 13) : surveillé à part des passages d'argent. Seuil en MINUTES,
 * alerte dans le salon « Incidents » (jamais de coordonnée), relancée toutes les 6 h au plus. Clé absente = silence : le
 * passage la repose toutes les 5 min, et un Redis vidé sans worker vivant ne peut de toute façon pas s'alerter.
 */
export type PassageDemandes = "demandes-reprise";
export const SEUIL_MINUTES_DEMANDES = 20;

const LIBELLE: Record<PassageSurveille, string> = {
  "reseau-quotidien": "passage quotidien du réseau (commissions, vigilance, réservations)",
  "reseau-facturation": "passage horaire de la facturation (autofactures)",
  "reponses-entrantes": "relevé des e-mails des apporteurs (boîte Zoho)",
};

const ACCROCHE: Record<PassageSurveille, string> = {
  "reseau-quotidien": "Quotidien",
  "reseau-facturation": "Horaire",
  "reponses-entrantes": "Relevé e-mails",
};

/** Dernier passage réussi, ou `null` (jamais vu / Redis vide / Redis muet). */
export async function lireDernierPassage(
  nom: PassageSurveille | PassageDemandes,
): Promise<Date | null> {
  if (redisDeBuild()) return null;
  try {
    const v = await redis.get(`${PREFIXE_PASSAGE}${nom}`);
    if (!v) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

/** Pur : le passage est-il en retard ? Absent = en retard. */
export function enRetard(dernier: Date | null, nom: PassageSurveille, maintenant: Date): boolean {
  if (!dernier) return true;
  return maintenant.getTime() - dernier.getTime() > SEUIL_HEURES[nom] * 3_600_000;
}

/** Telegram, fail-soft, une fois par clé et par jour. Import paresseux : rien au chargement. */
async function telegram(cle: string, texte: string): Promise<void> {
  try {
    const [{ sendTelegramRaw }, { isDuplicate, libererDedup }, { resolveTelegramTarget }] =
      await Promise.all([
        import("@/server/notifications/channels/telegram"),
        import("@/server/notifications/dedup"),
        import("@/server/notifications/routing"),
      ]);
    const cible = resolveTelegramTarget("apporteurs");
    if (!cible) return;
    if (await isDuplicate("apporteurs-surveillance", cle, 26 * 3600)) return;
    const ok = await sendTelegramRaw({
      text: texte,
      brut: true,
      silent: false,
      sansApercuLien: true,
      chatId: cible.chatId,
      botToken: cible.botToken,
    });
    if (!ok) await libererDedup("apporteurs-surveillance", cle);
  } catch (err) {
    // Telegram muet : l'e-mail interne reste (signalé, sans donnée personnelle).
    signalerErreurReseau("surveillance : alerte Telegram", err);
  }
}

/** Alerte interne (e-mail + Telegram), une fois par jour et par code. Rend vrai si l'e-mail part. */
export async function alerteSurveillance(a: {
  code: string;
  cle: string;
  titre: string;
  message: string;
  cibleId: string;
  maintenant: Date;
  niveau?: "important" | "critique";
}): Promise<boolean> {
  const jour = jourParis(a.maintenant);
  const partie = await alerteInterne({
    jobId: `apporteur-surveillance-${a.cle}-${jour}`,
    code: a.code,
    titre: a.titre,
    message: a.message,
    cibleType: "ApporteurReseau",
    cibleId: a.cibleId,
    niveau: a.niveau ?? "critique",
    maintenant: a.maintenant,
  });
  await telegram(`${a.cle}-${jour}`, `🚨 ${a.titre}`);
  return partie;
}

/**
 * Le contrôle. Se tait si tout est à jour. Rend les passages signalés.
 * Appelé par un passage fréquent du worker (aucun état en mémoire).
 */
export async function verifierPassages(maintenant: Date = new Date()): Promise<PassageSurveille[]> {
  const signales: PassageSurveille[] = [];
  for (const nom of Object.keys(SEUIL_HEURES) as PassageSurveille[]) {
    try {
      const dernier = await lireDernierPassage(nom);
      // Relevé e-mails : clé absente = silence (premier déploiement ou réglage absent) ; un échec la
      // pose (`demarrerDelai`).
      if (!dernier && nom === "reponses-entrantes") continue;
      if (!enRetard(dernier, nom, maintenant)) continue;
      signales.push(nom);
      await alerteSurveillance({
        code: "apporteur_passage_absent",
        cle: `passage-${nom}`,
        // La différence EN TÊTE : l'objet de l'e-mail est borné à 45 caractères et le préfixe fixe en
        // consomme 30 ; les deux alertes (quotidien / horaire) ne doivent pas se ressembler avant la coupure.
        titre: `${ACCROCHE[nom]} : passage absent depuis plus de ${SEUIL_HEURES[nom]} h (${LIBELLE[nom]})`,
        message:
          nom === "reponses-entrantes"
            ? `Aucun relevé réussi depuis plus de ${SEUIL_HEURES[nom]} h : les réponses par e-mail des apporteurs n'arrivent plus sur les fiches et n'arrêtent plus les relances. Vérifier l'accès Zoho Mail du worker, puis son journal (un seul message non enregistré suffit à bloquer).`
            : dernier
              ? `Dernier passage réussi : ${dernier.toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}. Au-delà de ${SEUIL_HEURES[nom]} h, plus aucun apporteur n'est facturé ni payé : vérifier le worker, Redis et Sentry.`
              : `Aucun passage réussi enregistré (premier jour, Redis vidé ou worker arrêté). Vérifier le worker, Redis et Sentry : tant qu'il ne tourne pas, plus aucun apporteur n'est facturé ni payé.`,
        cibleId: nom,
        maintenant,
      });
    } catch (err) {
      signalerErreurReseau(`surveillance : contrôle ${nom}`, err);
    }
  }
  return signales;
}

/** Pur : le passage des demandes a-t-il plus de 20 minutes de retard ? Clé absente = non (cf. en-tête). */
export function demandesEnRetard(dernier: Date | null, maintenant: Date): boolean {
  if (!dernier) return false;
  return maintenant.getTime() - dernier.getTime() > SEUIL_MINUTES_DEMANDES * 60_000;
}

/** Relance d'une panne qui dure : au plus toutes les 6 h (jour et nuit). */
export const RELANCE_DEMANDES_SEC = 6 * 3600;
const CLE_ETAT_DEMANDES = "apporteurs:alerte-demandes:en-cours";
const CLE_RELANCE_DEMANDES = "demandes-reprise-relance";

/** Texte du salon Incidents. Aucune donnée personnelle, aucun nom de tiers. */
export function texteDemandesAbsent(minutes: number, relance = false): string {
  return `⚠️ PANNE${relance ? " toujours en cours" : ""} · Le passage des demandes n'a pas tourné depuis ${minutes} min. Les relances et alertes des demandes sont en retard. Regarder les travaux en file.`;
}

/** Texte envoyé une seule fois quand le passage repart après une alerte. */
export function texteDemandesRetabli(): string {
  return "✅ RÉTABLI · Le passage des demandes tourne de nouveau.";
}

/**
 * Contrôle du passage des demandes (salon Incidents). Fail-soft : ne lève jamais.
 *
 * Limite assumée : ce contrôle tourne dans le MÊME worker que le passage surveillé. Il détecte un passage
 * bloqué ou en échec alors que le worker vit (file bloquée, étape qui plante) ; si le worker est entièrement
 * à l'arrêt, aucune alerte ne part (relève de la supervision Coolify).
 *
 * Cadence : une alerte au départ de la panne, une relance toutes les 6 h au plus, puis un message « rétabli »
 * une seule fois quand l'horodatage redevient récent. L'état « alerte en cours » est dans Redis (clé
 * `apporteurs:alerte-demandes:en-cours`) ; Redis absent ou muet = silence total.
 * Le dédoublonnage de la relance utilise une clé fixe à durée de vie de 6 h (pas une clé par heure UTC).
 * Rend vrai si un message est PARTI.
 */
export async function verifierPassageDemandes(maintenant: Date = new Date()): Promise<boolean> {
  try {
    if (redisDeBuild()) return false;
    const dernier = await lireDernierPassage("demandes-reprise");
    const enPanne = demandesEnRetard(dernier, maintenant);
    const recent = dernier !== null && !enPanne;
    if (!enPanne && !recent) return false;
    if (!enPanne && !(await redis.get(CLE_ETAT_DEMANDES))) return false;

    const [{ sendTelegramRaw }, { isDuplicate, libererDedup }, { resolveTelegramTarget }] =
      await Promise.all([
        import("@/server/notifications/channels/telegram"),
        import("@/server/notifications/dedup"),
        import("@/server/notifications/routing"),
      ]);
    const cible = resolveTelegramTarget("incidents");
    if (!cible) return false;
    const envoyer = async (text: string): Promise<boolean> =>
      (await sendTelegramRaw({
        text,
        brut: true,
        silent: false,
        sansApercuLien: true,
        chatId: cible.chatId,
        botToken: cible.botToken,
      })) === true;

    if (enPanne) {
      const premiere = !(await redis.get(CLE_ETAT_DEMANDES));
      if (
        await isDuplicate("apporteurs-surveillance", CLE_RELANCE_DEMANDES, RELANCE_DEMANDES_SEC)
      ) {
        return false;
      }
      const minutes = Math.floor((maintenant.getTime() - dernier!.getTime()) / 60_000);
      const ok = await envoyer(texteDemandesAbsent(minutes, !premiere));
      if (!ok) {
        await libererDedup("apporteurs-surveillance", CLE_RELANCE_DEMANDES);
        return false;
      }
      await redis.set(CLE_ETAT_DEMANDES, maintenant.toISOString(), "EX", TTL_PASSAGE_SEC);
      return true;
    }

    // Rétabli : on retire l'état d'abord (un seul passage gagne), puis on prévient une seule fois.
    if ((await redis.del(CLE_ETAT_DEMANDES)) !== 1) return false;
    await libererDedup("apporteurs-surveillance", CLE_RELANCE_DEMANDES);
    return await envoyer(texteDemandesRetabli());
  } catch (err) {
    signalerErreurReseau("surveillance : passage des demandes", err);
    return false;
  }
}
