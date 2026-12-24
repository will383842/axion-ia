// Soumission d'URLs à Bing Webmaster Tools — GEO-105 / GEO-106.
//
// 🔴 POURQUOI CE FICHIER EXISTE
//
// Mesuré par l'audit GEO/AEO du 2026-08-14 : quand le site publie, **seul
// Yandex est réellement prévenu**. La cascade `@/lib/indexnow` vise trois
// endpoints, mais celui de Microsoft (`api.indexnow.org`) répond **403 depuis le
// 2026-08-11** — cause racine côté Microsoft, ticket ouvert, décision actée : on
// ne re-diagnostique pas.
//
// Or Bing alimente Copilot et le grounding de ChatGPT Search. Ne pas l'avertir,
// c'est laisser hors du circuit le moteur qui nourrit deux des moteurs de
// réponse qu'on cherche à atteindre.
//
// Un client Bing WMT existait déjà — avec ses fonctions de LECTURE, sans aucun
// appelant, et **sans fonction de soumission** : elle n'avait jamais été écrite.
// C'est ce trou que ce fichier comble, par une voie indépendante d'IndexNow.
//
// ⚠️ POURQUOI ICI ET PAS À CÔTÉ DU CLIENT EXISTANT
//
// Le client de lecture vit dans la zone dédiée au générateur de contenu, que le
// garde d'isolation (§ 4.1bis) interdit d'importer depuis `src/lib`. L'importer
// ferait rougir la CI sur une règle d'architecture parfaitement légitime. Ce
// module est donc autonome : il ne dépend d'aucun code de cette zone, et
// duplique volontairement les quelques lignes d'appel HTTP plutôt que de percer
// la frontière.
//
// (Le garde est nommé par sa règle et non par son chemin : il signale tout
// fichier hors zone qui contient le nom de la zone, y compris dans un simple
// commentaire. Le citer littéralement ici ferait rougir ce fichier-ci — c'est
// arrivé, et c'est exactement le genre de rouge qui use une garde utile.)

import {
  cleBingRefusee,
  plafondDeclare,
  planifierEnvoiBing,
  type QuotaRestant,
} from "./bing-wmt-quota";
import { memoriserDebutQuota } from "./bing-wmt-quota-memoire";

const BING_WMT_API = "https://ssl.bing.com/webmaster/api.svc/json";
const DEFAULT_SITE_URL = "https://axion-ia.com";

/**
 * Plafond par appel imposé par l'API `SubmitUrlBatch` de Bing.
 * Au-delà, l'appel entier est rejeté — on découpe donc en lots.
 */
const MAX_URLS_PAR_LOT = 500;

export interface BingSubmitResult {
  /** `false` quand la clé est absente : ce n'est PAS un échec, c'est une absence de configuration. */
  readonly configured: boolean;
  readonly submitted: number;
  readonly failed: number;
}

/** Détail d'un échec de lot, pour le journal et l'alerte (V1-07). */
export interface BingEchec {
  /** Code HTTP, `null` pour un timeout ou une panne réseau. */
  readonly statut: number | null;
  readonly detail: string;
  readonly erreur?: unknown;
}

export interface BingSubmitDetail extends BingSubmitResult {
  readonly echecs: ReadonlyArray<BingEchec>;
}

/** True si `BING_WMT_API_KEY` est renseignée. */
export function isBingSubmitReady(): boolean {
  return Boolean(process.env["BING_WMT_API_KEY"]?.trim());
}

/**
 * Soumet une liste d'URLs à Bing Webmaster Tools.
 *
 * Fail-soft, comme le reste de la chaîne de notification aux moteurs : ne throw
 * jamais. Une soumission ratée ne doit pas faire échouer une publication.
 *
 * 🔑 L'absence de clé est distinguée d'un échec d'envoi. Les confondre enverrait
 * chercher une panne réseau là où il manque une variable d'environnement —
 * exactement le temps perdu qu'on veut éviter à la prochaine personne.
 *
 * ⚠️ Bing partage un MÊME quota entre IndexNow et l'API de soumission. Si la
 * cascade IndexNow se remet un jour à fonctionner côté Microsoft, les deux
 * puiseront dans le même pool : surveiller `GetUrlSubmissionQuota` avant
 * d'augmenter la cadence.
 */
export async function submitUrlsToBing(
  urls: ReadonlyArray<string>,
  context = "publication",
): Promise<BingSubmitResult> {
  const { configured, submitted, failed } = await submitUrlsToBingDetaille(urls, context);
  return { configured, submitted, failed };
}

/** Comme `submitUrlsToBing`, avec la cause de chaque lot en échec (V1-07). */
export async function submitUrlsToBingDetaille(
  urls: ReadonlyArray<string>,
  context = "publication",
): Promise<BingSubmitDetail> {
  const echecs: BingEchec[] = [];
  const apiKey = process.env["BING_WMT_API_KEY"]?.trim();
  if (!apiKey) {
    return { configured: false, submitted: 0, failed: 0, echecs };
  }
  if (urls.length === 0) {
    return { configured: true, submitted: 0, failed: 0, echecs };
  }

  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL;
  // La clé est dans l'adresse appelée : une réponse ou une erreur peut la recopier.
  const masquer = (t: string): string =>
    t.split(apiKey).join("[clé]").split(encodeURIComponent(apiKey)).join("[clé]");
  let submitted = 0;
  let failed = 0;

  // P-bing-5 : garde de quota, éteinte par défaut. Quota illisible : on envoie comme avant.
  // LIMITE : aucun verrou entre envois simultanés (site, worker, ping du déploiement). Deux envois
  // lancés ensemble lisent le même restant et peuvent à eux deux dépasser 90 % ; Bing refuse alors
  // lui-même au-delà du quota. Le ping du déploiement n'a pas de base : il juge sans mémoire.
  if (process.env["BING_QUOTA_GARDE_ENABLED"] === "true") {
    const garde = await lireQuotaAvantEnvoi(apiKey, siteUrl);
    if (garde === "refusee") {
      console.warn(`[bing-submit] ${context} — clé Bing refusée (révoquée ?) : rien n'est envoyé`);
      echecs.push({ statut: 401, detail: "clé Bing refusée (révoquée ?)" });
      return { configured: true, submitted: 0, failed: urls.length, echecs };
    }
    if (garde) {
      const debut = await memoriserDebutQuota(garde);
      const plan = planifierEnvoiBing(urls.length, garde, plafondDeclare(), debut);
      if (plan.incoherent) {
        console.warn(
          `[bing-submit] ${context} — BING_QUOTA_PLAFOND_JOUR incohérent avec le quota réel : ignoré`,
        );
      }
      if (plan.alerte) {
        console.warn(
          `[bing-submit] ${context} — quota Bing à surveiller : ${plan.envoyer} envoyée(s), ${plan.retenues} retenue(s)`,
        );
      }
      if (plan.retenues > 0) {
        failed += plan.retenues;
        echecs.push({
          statut: 429,
          detail: `quota Bing à 90 % : ${plan.retenues} URL retenue(s)`,
        });
        urls = urls.slice(0, plan.envoyer);
      }
    }
  }

  for (let i = 0; i < urls.length; i += MAX_URLS_PAR_LOT) {
    const lot = urls.slice(i, i + MAX_URLS_PAR_LOT);
    const endpoint = `${BING_WMT_API}/SubmitUrlBatch?apikey=${encodeURIComponent(apiKey)}`;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteUrl, urlList: [...lot] }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        submitted += lot.length;
      } else {
        failed += lot.length;
        // Le corps de Bing porte souvent la cause exacte (quota, site non
        // vérifié, clé invalide) : le journaliser evite un aller-retour.
        // Masquer AVANT de tronquer : une clé coupée ne serait plus reconnue.
        const corps = masquer(await res.text().catch(() => ""));
        echecs.push({ statut: res.status, detail: corps.slice(0, 200) });
        console.warn(
          `[bing-submit] ${context} — HTTP ${res.status} sur ${lot.length} URLs : ${corps.slice(0, 200)}`,
        );
      }
    } catch (err) {
      failed += lot.length;
      const detail = masquer(err instanceof Error ? err.message : String(err));
      echecs.push({ statut: null, detail, erreur: err });
      console.warn(`[bing-submit] ${context} — echec reseau sur ${lot.length} URLs : ${detail}`);
    }
  }

  return { configured: true, submitted, failed, echecs };
}

/** Quota lu chez Bing avec la clé de l'environnement ; `null` si elle manque ou si la lecture échoue. */
export async function lireQuotaBing(): Promise<QuotaRestant | "refusee" | null> {
  const apiKey = process.env["BING_WMT_API_KEY"]?.trim();
  if (!apiKey) return null;
  return lireQuotaAvantEnvoi(apiKey, process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL);
}

/** Quota restant, `"refusee"` si la clé est refusée, `null` si illisible. L'URL (clé) n'est jamais journalisée. */
async function lireQuotaAvantEnvoi(
  apiKey: string,
  siteUrl: string,
): Promise<QuotaRestant | "refusee" | null> {
  const url = `${BING_WMT_API}/GetUrlSubmissionQuota?apikey=${encodeURIComponent(apiKey)}&siteUrl=${encodeURIComponent(siteUrl)}`;
  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return (await cleBingRefusee(res)) ? "refusee" : null;
    const d = ((await res.json()) as { d?: Record<string, unknown> }).d;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return d ? { dailyQuota: n(d["DailyQuota"]), monthlyQuota: n(d["MonthlyQuota"]) } : null;
  } catch {
    return null;
  }
}
