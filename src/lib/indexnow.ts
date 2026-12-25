// Helper IndexNow centralisé — utilisable depuis toute server action de publication.
//
// Pourquoi un helper plutôt qu'un fetch vers /api/indexnow :
//   - Évite un round-trip HTTP interne (Node → Node) coûteux et fragile en cold-start
//   - Évite le risque de mismatch payload (`urls` vs `urlList` — bug réel 2026-05-13)
//   - Un seul point de logging Sentry / console.error pour tout le pipeline IndexNow
//   - Compatible Edge runtime ET Node runtime (uses fetch natif uniquement)
//
// Spec : https://www.indexnow.org/documentation
// Notifie Bing + Yandex + Seznam + Naver — via l'agrégateur quand il veut bien,
// via les endpoints de repli sinon (voir ci-dessous).
//
// Faits constatés (2026-08-11, à relire avant toute conclusion) :
//   - `api.indexnow.org` répond 403 avec le code d'erreur `UserForbiddedToAccessSite`
//     pour axion-ia.com ; le step CI « IndexNow ping » finissait en succès
//     (`|| true`), le refus n'était donc lu par personne.
//   - `/{key}.txt` répond 200, 32 octets, `text/plain`, sans BOM, en https.
//   - Yandex et Naver ont répondu 202 avec la même clé et le même keyLocation.
// La cause du 403 n'est pas établie ici. Un 202 signifie « reçu, clé en attente de
// validation », pas « pris en compte ».
//
// Cascade : api.indexnow.org, www.bing.com, yandex.com, search.seznam.cz,
// searchadvisor.naver.com, dans cet ordre. Elle s'arrête au premier 2xx ; si ce
// 2xx est un 202, www.bing.com est tenté une fois de plus (s'il ne l'a pas déjà
// été). Le 403 d'un point d'accès Microsoft n'est plus écarté : il déclenche
// l'alerte `microsoft-refus` (au plus une par jour).
import {
  isBingSubmitReady,
  submitUrlsToBingDetaille,
  type BingSubmitDetail,
} from "@/lib/seo/bing-wmt-submit";
import {
  alerterEchecSignalement,
  classerErreur,
  FENETRE_QUOTIDIENNE_SEC,
  type TypeErreurSignalement,
} from "@/lib/seo/signalement-moteurs";

export const ENDPOINTS = [
  "https://api.indexnow.org/indexnow",
  "https://www.bing.com/indexnow",
  "https://yandex.com/indexnow",
  "https://search.seznam.cz/indexnow",
  "https://searchadvisor.naver.com/indexnow",
] as const;

const ENDPOINT_BING = "https://www.bing.com/indexnow";
/** Délai d'expiration par défaut, par point d'accès. */
const DELAI_INDEXNOW_PAR_DEFAUT_MS = 15_000;
/** Points d'accès Microsoft : un 403 ici déclenche `microsoft-refus`. */
export const ENDPOINTS_MICROSOFT: ReadonlyArray<string> = [ENDPOINTS[0], ENDPOINT_BING];

/** Extrait `errorCode` d'un corps de réponse, sans jamais recopier la clé. */
function extraireErrorCode(corps: string, key: string): string | null {
  let code: unknown;
  try {
    code = (JSON.parse(corps) as { errorCode?: unknown }).errorCode;
  } catch {
    code = corps.match(/"?errorCode"?\s*[:=]\s*"?([A-Za-z0-9_.-]{1,64})/)?.[1];
  }
  if (typeof code !== "string" || !/^[A-Za-z0-9_.-]{1,64}$/.test(code)) return null;
  return key && code.includes(key) ? null : code;
}

// Nommé `…Body` et gardé privé : un `buildIndexNowPayload` existe déjà dans les
// factories SEO, avec une autre signature — deux symboles homonymes aux formes
// différentes, c'est un piège à import.
// ⚠️ Ne PAS citer ici le chemin de ce fichier de factories : son nom contient un
// marqueur que l'isolation-check (§ 4.1bis) interdit hors de ses zones dédiées.
// Le mentionner suffit à faire rougir la CI, sur un simple commentaire.
function buildIndexNowBody(host: string, key: string, urlList: ReadonlyArray<string>): string {
  return JSON.stringify({
    host,
    key,
    // P1-11 (audit re-run 2026-05-15 AGENT 4) — keyLocation canonique
    // `/{key}.txt`. Avant : `/api/indexnow/key` faisait IndexNow.org renvoyer
    // 422 (la spec exige une URL terminant par `.txt`).
    keyLocation: `https://${host}/${key}.txt`,
    urlList,
  });
}

/** Un endpoint IndexNow en échec — pour le journal et l'alerte (V1-07). */
export interface EchecEndpoint {
  readonly endpoint: string;
  /** Code HTTP, `null` pour un timeout ou une panne réseau. */
  readonly statut: number | null;
  readonly type: TypeErreurSignalement;
  /** `errorCode` du corps de réponse, s'il y en a un. */
  readonly errorCode?: string | null;
}

/** Une ligne de journal par point d'accès essayé — jamais la clé. */
export interface JournalEndpoint {
  readonly endpoint: string;
  readonly statut: number | null;
  readonly errorCode: string | null;
}

export interface IndexNowResult {
  /** Détail structuré des endpoints en échec, dans l'ordre d'essai. */
  echecs?: EchecEndpoint[];
  /** Endpoint ayant accepté, ou `null` si tous ont échoué. */
  accepted: string | null;
  /** Un message par endpoint essayé, dans l'ordre — pour le log. */
  attempts: string[];
  /** {endpoint, statut, errorCode} par point d'accès essayé, dans l'ordre. */
  journal?: JournalEndpoint[];
}

/**
 * Soumet à IndexNow en essayant les endpoints dans l'ordre, jusqu'au premier
 * 2xx. Si ce 2xx est un 202 (clé en attente de validation), www.bing.com est
 * tenté une fois de plus s'il ne l'a pas déjà été. Ne throw jamais.
 *
 * ⚠️ Ne PAS réduire cette fonction à un seul endpoint : c'est exactement la
 * situation qui a rendu le pipeline muet pendant des semaines.
 */
export async function submitToIndexNow(
  host: string,
  key: string,
  urlList: ReadonlyArray<string>,
  options: { timeoutMs?: number } = {},
): Promise<IndexNowResult> {
  const body = buildIndexNowBody(host, key, urlList);
  const attempts: string[] = [];
  const echecs: EchecEndpoint[] = [];
  const journal: JournalEndpoint[] = [];
  const masquer = (t: string): string => (key ? t.split(key).join("[clé]") : t);

  /** Un POST ; ne throw jamais. */
  const essayer = async (endpoint: string): Promise<{ ok: boolean; statut: number | null }> => {
    // Délai d'expiration PAR endpoint : sans lui, un endpoint qui pend bloque
    // la bascule vers le suivant — donc la cascade ne sert à rien.
    const delai = options.timeoutMs ?? DELAI_INDEXNOW_PAR_DEFAUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), delai);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body,
        signal: controller.signal,
      });
      if (res.ok) {
        journal.push({ endpoint, statut: res.status, errorCode: null });
        attempts.push(`${endpoint} → ${res.status} OK`);
        return { ok: true, statut: res.status };
      }
      const detail = await res.text().catch(() => "");
      const errorCode = extraireErrorCode(detail, key);
      journal.push({ endpoint, statut: res.status, errorCode });
      echecs.push({ endpoint, statut: res.status, type: classerErreur(res.status), errorCode });
      // Masquer AVANT de tronquer : une clé à cheval sur la coupure ne serait plus reconnue.
      attempts.push(
        `${endpoint} → ${res.status} ${res.statusText} ${masquer(detail).slice(0, 160)}`.trim(),
      );
      return { ok: false, statut: res.status };
    } catch (err: unknown) {
      journal.push({ endpoint, statut: null, errorCode: null });
      echecs.push({ endpoint, statut: null, type: classerErreur(null, err), errorCode: null });
      attempts.push(masquer(`${endpoint} → ${err instanceof Error ? err.message : String(err)}`));
      return { ok: false, statut: null };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  let accepted: string | null = null;
  const dejaEssayes = new Set<string>();
  for (const endpoint of ENDPOINTS) {
    dejaEssayes.add(endpoint);
    const r = await essayer(endpoint);
    if (!r.ok) continue;
    accepted = endpoint;
    if (r.statut === 202 && !dejaEssayes.has(ENDPOINT_BING)) {
      dejaEssayes.add(ENDPOINT_BING);
      await essayer(ENDPOINT_BING);
    }
    break;
  }
  return { accepted, attempts, echecs, journal };
}

export interface RapportSignalement {
  /** `null` : clé absente, IndexNow non tenté. */
  readonly indexnow: IndexNowResult | null;
  /** `null` : Bing non tenté (mode « jamais », ou « repli » et IndexNow a accepté). */
  readonly bing: BingSubmitDetail | null;
}

/**
 * Échec qui classe l'alerte IndexNow : le premier qui n'est pas un refus 4xx
 * (5xx, timeout, panne réseau : la panne la plus actionnable), sinon le premier
 * échec, 403 compris. Le 403 Microsoft n'est plus écarté ; il a de plus sa propre
 * alerte, `microsoft-refus`.
 */
function echecRepresentatif(echecs: ReadonlyArray<EchecEndpoint> | undefined) {
  if (!echecs?.length) return undefined;
  return echecs.find((e) => e.type !== "refus-4xx") ?? echecs[0];
}

/**
 * GEO V1-07 — signale des URLs aux deux portes (IndexNow, API Bing) et NE LAISSE
 * PLUS un refus passer inaperçu : journal structuré + alerte (anti-bruit : une
 * par heure et par type), et repli sur l'autre porte.
 *
 * - `bing: "toujours"` (défaut, publication par action serveur) : les deux
 *   portes partent en parallèle, chacune est le repli de l'autre.
 * - `bing: "repli"` : Bing n'est appelé que si IndexNow n'a été accepté par aucun endpoint.
 *   Plus utilisé par le worker `content-indexnow` (audit M11 : Yandex accepte pendant que
 *   Microsoft refuse, donc le repli ne partait jamais) ; il passe en « toujours ».
 *
 * - `bing: "jamais"` : IndexNow seul. Pour le ping de mise en ligne : l'envoi quotidien donne à Bing
 *   les pages modifiées (`daily-indexnow-resubmit.ts`).
 *
 * Alerte IndexNow : seulement quand AUCUN endpoint n'accepte (type : `echecRepresentatif`).
 * Alerte `microsoft-refus` : dès qu'un point d'accès Microsoft (api.indexnow.org,
 * www.bing.com) répond 403, même si un autre moteur a accepté ; au plus une par jour.
 * Exception : si www.bing.com a accepté et qu'aucun échec bing n'est un 403, le 403
 * d'api.indexnow.org (permanent) n'alerte pas : Bing direct est servi.
 * Ne throw jamais.
 */
export async function signalerAuxMoteurs(
  host: string,
  key: string | undefined,
  urls: ReadonlyArray<string>,
  label: string,
  options: {
    bing?: "toujours" | "repli" | "jamais";
    timeoutMs?: number;
    /** IndexNow a déjà accepté ces adresses : seul Bing reste à prévenir. */
    indexnowDejaFait?: boolean;
  } = {},
): Promise<RapportSignalement> {
  const mode = options.bing ?? "toujours";
  const timeoutMs = options.timeoutMs ?? DELAI_INDEXNOW_PAR_DEFAUT_MS;
  const versBing = (): Promise<BingSubmitDetail | null> =>
    submitUrlsToBingDetaille([...urls], label).catch((err: unknown) => {
      console.error(`[${label}] bing : echec inattendu —`, err);
      return null;
    });
  const versIndexNow = (): Promise<IndexNowResult | null> =>
    key && !options.indexnowDejaFait
      ? submitToIndexNow(host, key, urls, { timeoutMs }).catch((err: unknown) => ({
          accepted: null,
          attempts: [err instanceof Error ? err.message : String(err)],
          echecs: [{ endpoint: "indexnow", statut: null, type: classerErreur(null, err) }],
        }))
      : Promise.resolve(null);

  let indexnow: IndexNowResult | null;
  let bing: BingSubmitDetail | null;
  if (mode === "toujours") {
    [indexnow, bing] = await Promise.all([versIndexNow(), versBing()]);
  } else {
    indexnow = await versIndexNow();
    bing = mode === "jamais" || indexnow?.accepted ? null : await versBing();
  }

  const bingOk = bing != null && bing.configured && bing.failed === 0 && bing.submitted > 0;
  try {
    if (indexnow && !indexnow.accepted) {
      const premier = echecRepresentatif(indexnow.echecs);
      await alerterEchecSignalement({
        moteur: "indexnow",
        type: premier?.type ?? "reseau",
        statut: premier?.statut ?? null,
        // `attempts` porte le code de CHAQUE endpoint essayé.
        detail: indexnow.attempts.join(" | "),
        nbUrls: urls.length,
        contexte: label,
        repli: bingOk
          ? "API Bing a pris le relais (soumission acceptée)"
          : bing?.configured
            ? "API Bing tentée mais en échec aussi"
            : mode === "jamais"
              ? "API Bing servie par l'envoi quotidien (pages modifiées)"
              : "aucun repli configuré (BING_WMT_API_KEY absente)",
      });
    }
    const bingAccepteSansRefus =
      indexnow?.accepted === ENDPOINT_BING &&
      !indexnow.echecs?.some((e) => e.statut === 403 && e.endpoint === ENDPOINT_BING);
    const refusMicrosoft = bingAccepteSansRefus
      ? undefined
      : indexnow?.echecs?.find((e) => e.statut === 403 && ENDPOINTS_MICROSOFT.includes(e.endpoint));
    if (indexnow && refusMicrosoft) {
      await alerterEchecSignalement({
        moteur: "indexnow",
        type: "microsoft-refus",
        statut: 403,
        detail: `${refusMicrosoft.endpoint} → 403 ${refusMicrosoft.errorCode ?? "sans errorCode"}`,
        nbUrls: urls.length,
        contexte: label,
        repli: indexnow.accepted
          ? `accepté par ${indexnow.accepted}`
          : bingOk
            ? "API Bing a pris le relais (soumission acceptée)"
            : "aucun point d'accès n'a accepté",
        fenetreSec: FENETRE_QUOTIDIENNE_SEC,
      });
    }
    if (bing && bing.configured && bing.failed > 0) {
      const premier = bing.echecs[0];
      await alerterEchecSignalement({
        moteur: "bing",
        type: classerErreur(premier?.statut ?? null, premier?.erreur),
        statut: premier?.statut ?? null,
        detail: premier?.detail || `${bing.failed} url(s) refusée(s)`,
        nbUrls: bing.failed,
        contexte: label,
        repli: options.indexnowDejaFait
          ? "IndexNow avait déjà accepté"
          : !key
            ? "aucun repli configuré (INDEXNOW_KEY absente)"
            : indexnow?.accepted
              ? `IndexNow a pris le relais (${indexnow.accepted})`
              : "IndexNow tenté mais en échec aussi",
      });
    }
  } catch {
    // jamais d'échec de publication à cause d'une alerte
  }
  return { indexnow, bing };
}

function siteHost(): string {
  return (process.env["NEXT_PUBLIC_SITE_URL"] ?? "https://axion-ia.com").replace(
    /^https?:\/\//,
    "",
  );
}

/**
 * Notifie IndexNow d'un set d'URLs nouvelles ou mises à jour.
 *
 * Comportement fire-and-forget — n'attend pas la réponse upstream pour
 * débloquer l'admin. Log Sentry/console en cas d'échec, jamais throw.
 *
 * No-op (warn) si INDEXNOW_KEY non défini → safe en dev et en preview.
 *
 * @param urls Liste d'URLs absolues (https://axion-ia.com/...)
 * @param context Label optionnel pour les logs (ex: "blog", "case-study:abc123")
 */
export function pingIndexNow(urls: ReadonlyArray<string>, context?: string): void {
  if (urls.length === 0) return;

  const key = process.env["INDEXNOW_KEY"];
  const host = siteHost();
  const label = context ?? "indexnow";

  // Validation REMONTEE avant le controle de cle (GEO-105) : elle ne depend
  // d'aucune cle, et Bing doit pouvoir etre notifie meme si `INDEXNOW_KEY` est
  // absente. Les deux mecanismes sont independants — les enchainer ferait
  // dependre l'un de la configuration de l'autre.
  //
  // Toutes les URLs doivent matcher l'host configure (IndexNow refuse le batch
  // entier sinon, code 422).
  const valid = urls.filter((u) => {
    try {
      return new URL(u).host === host;
    } catch {
      return false;
    }
  });
  if (valid.length === 0) {
    console.error(`[${label}] no valid URLs for host=${host}, ignored ${urls.length} input(s)`);
    return;
  }

  // 🔴 GEO-105 / GEO-106 / V1-07 — BING ET INDEXNOW, EN PARALLELE, CHACUN
  // REPLI DE L'AUTRE. Mesure de l'audit : l'endpoint Microsoft de la cascade
  // repond 403 depuis le 2026-08-11 (cause non etablie) ; la voie directe Bing (`SubmitUrlBatch`) n'est pas
  // concernee. Un echec, d'un cote ou de l'autre, est journalise et alerte par
  // `signalerAuxMoteurs`. Fire-and-forget : une soumission ratee ne doit jamais
  // faire echouer une publication. L'absence de cle est distinguee d'une panne.
  if (!key && !isBingSubmitReady() && process.env["NODE_ENV"] !== "production") {
    console.warn(
      `[${label}] INDEXNOW_KEY et BING_WMT_API_KEY absentes — ${valid.length} url(s) non soumises`,
    );
  }
  void signalerAuxMoteurs(host, key, valid, label).catch((err: unknown) => {
    console.error(`[${label}] signalement aux moteurs : echec inattendu —`, err);
  });
}
