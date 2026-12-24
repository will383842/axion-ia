// Daily IndexNow re-submit — audit indexation 2026-05-18 P1-12.
//
// Cron daily 02:00 UTC qui signale à IndexNow les URLs dont le contenu a RÉELLEMENT changé.
//
// 🔴 2026-12-07 — Bing Webmaster : trop d'URL soumises chaque jour pour peu de changements
// réels. Avant : toute URL au `lastmod` récent repartait CHAQUE
// jour (plusieurs envois par modification). Désormais : une URL part UNE fois par valeur de `lastmod`
// (empreinte conservée dans un fichier d'état, cache du runner), jamais en masse, avec un
// plafond quotidien et un journal. Logique pure : `src/lib/seo/indexnow-delta.ts`.

// Module ES (exports ci-dessous) — évite les conflits de portée globale avec les autres
// scripts du dossier `scripts/` (indexnow-ping.ts partage `INDEXNOW_ENDPOINT`).
//
// Méthode : auto-discovery via sitemap-index.xml live + sub-sitemaps + filter
// lastmod + empreinte. Pas de DB access requis (utilise les XML sitemaps que Will
// expose déjà publiquement). Compatible cron GH Actions runner.
//
// Comportement :
//   - Si `INDEXNOW_KEY` non défini → no-op exit 0 (dev sans secret)
//   - Sinon → fetch sitemap-index + sub-sitemaps + filter récents + POST batch
//   - Errors non-fatales (log warn + exit 0)
//   - Puis, quoi qu'ait répondu IndexNow : API Bing directe (2026-12-24), pages neuves et modifiées,
//     dans le restant lu chez Bing moins une réserve. File propre à Bing dans le même état.
//
// Limite : ne couvre que les URLs IN sitemap. Pour KB ressources hors sitemap
// (V1 = 0 KB entries) ou orphans, voir P1-18 BFS link graph audit.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ENDPOINTS_MICROSOFT, submitToIndexNow, type IndexNowResult } from "../src/lib/indexnow";
import {
  PLAFOND_QUOTIDIEN,
  PLAFOND_RETIREES,
  appliquerBing,
  appliquerEnvoi,
  appliquerRetirees,
  choisirRetirees,
  choisirUrlsAEnvoyer,
  retenirParCodeHttp,
  retireesEnAttente,
  jourUtc,
  lireEtat,
  ligneJournal,
  nombrePourBing,
  preparerBing,
  type EtatEnvois,
  type UrlSitemap,
} from "../src/lib/seo/indexnow-delta";
import { STRATEGIC_PATHS } from "../src/lib/seo/indexnow-chemins";
import { lireTousLesPlans, premieresDates } from "../src/lib/seo/plan-du-site-lecture";
import { lireQuotaAvantEnvoi, submitUrlsToBingDetaille } from "../src/lib/seo/bing-wmt-submit";

/** L'endpoint Microsoft (agrégateur) : le premier de la cascade de `src/lib/indexnow.ts`. */
export const ENDPOINT_MICROSOFT = "https://api.indexnow.org/indexnow";
/** Second point d'accès Microsoft de la cascade. */
export const ENDPOINT_BING = "https://www.bing.com/indexnow";

/**
 * Audit GEO du 2026-11-11 — le refus de Microsoft était invisible : la cascade bascule sur
 * Yandex, le lot passe « OK », et le journal ne disait que « acceptées par yandex ». Or
 * Microsoft, c'est Bing ET Copilot. Cette fonction rend le refus VISIBLE sans faire
 * échouer le cron : une annotation `::warning::` (affichée sur la page du run) quand
 * Microsoft n'a pas accepté, `null` sinon. Pure, donc testée sans réseau.
 */
export function alerteRefusMicrosoft(
  result: IndexNowResult,
  nbUrls: number,
  gha: boolean,
): string | null {
  const refus403 = (result.echecs ?? []).filter(
    (e) => e.statut === 403 && ENDPOINTS_MICROSOFT.includes(e.endpoint),
  );
  if (refus403.length === 0) return null;
  const detail = refus403
    .map((e) => `${e.endpoint} → 403${e.errorCode ? ` ${e.errorCode}` : ""}`)
    .join(" ; ");
  const repli = result.accepted
    ? `accepté par ${result.accepted}`
    : "aucun point d'accès n'a accepté";
  const refusBing = refus403.some((e) => e.endpoint === ENDPOINT_BING);
  // Bing / Copilot ne sont nommés que si le point Bing direct a vraiment répondu 403.
  // Sinon seul l'agrégateur a refusé : on ne dit jamais que Bing refuse.
  const message = refusBing
    ? `Microsoft (Bing, Copilot) refuse la soumission IndexNow de ${nbUrls} URLs — ${detail} ; ${repli}.`
    : result.accepted === ENDPOINT_BING
      ? `L'agrégateur IndexNow refuse la soumission de ${nbUrls} URLs, Bing direct accepte — ${detail} ; ${repli}.`
      : `L'agrégateur IndexNow refuse la soumission de ${nbUrls} URLs (Bing direct n'a pas répondu 403) — ${detail} ; ${repli}.`;
  return gha
    ? `::warning title=IndexNow Microsoft refuse::${message}`
    : `[daily-indexnow-resubmit] ${message}`;
}
const DEFAULT_SITE_URL = "https://axion-ia.com";

// Fichier d'état (empreintes + quota + journal). Lu s'il existe (cache du runner, si le workflow en
// restaure un) ; absent, le script retombe sur la fenêtre de 26 h : toujours sans doublon d'un jour à l'autre.
const FICHIER_ETAT = process.env["INDEXNOW_ETAT_FICHIER"] ?? ".indexnow-etat/etat.json";

async function pingBatch(urls: string[], host: string, key: string): Promise<string | null> {
  if (urls.length === 0) return null;
  // Cascade d'endpoints (SSOT `src/lib/indexnow.ts`) : `api.indexnow.org` refuse
  // ce domaine (403 `UserForbiddedToAccessSite`, cause non établie). Sans la
  // bascule, ce cron re-soumettait dans le vide tous les jours, en silence.
  const result = await submitToIndexNow(host, key, urls);
  const gha = process.env["GITHUB_ACTIONS"] === "true";
  // Journal par point d'accès : {endpoint, statut, errorCode}, jamais la clé.
  for (const j of result.journal ?? []) {
    console.log(
      `[daily-indexnow-resubmit] ${j.endpoint} → ${j.statut ?? "pas de réponse"}` +
        (j.errorCode ? ` (${j.errorCode})` : "") +
        (j.statut === 202 ? " — 202 = clé en attente de validation" : ""),
    );
  }
  const alerte = alerteRefusMicrosoft(result, urls.length, gha);
  if (alerte) {
    console.warn(alerte);
    // Résumé du run : visible sans ouvrir le journal.
    const resume = process.env["GITHUB_STEP_SUMMARY"];
    if (gha && resume) {
      try {
        appendFileSync(
          resume,
          `### ⚠️ IndexNow : Microsoft refuse\n\n${result.attempts.map((a) => `- ${a}`).join("\n")}\n`,
        );
      } catch {
        // Le résumé est un confort : son échec ne doit pas masquer l'annotation.
      }
    }
  }
  if (result.accepted) {
    console.log(
      `[daily-indexnow-resubmit] OK — ${urls.length} URLs acceptées par ${result.accepted}.`,
    );
    return result.accepted;
  } else {
    console.warn(
      process.env["GITHUB_ACTIONS"] === "true"
        ? `::warning title=IndexNow::resoumission quotidienne refusée par tous les endpoints (${urls.length} URLs) — ${result.attempts.join(" | ")}`
        : `[daily-indexnow-resubmit] refusé par tous les endpoints — ${result.attempts.join(" | ")}`,
    );
    return null;
  }
}

/** Code HTTP actuel d'une adresse, sans suivre les redirections (un 301 doit rester un 301). */
export async function codeHttp(url: string): Promise<number> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: { "User-Agent": "axion-ia-indexnow-resubmit-bot/1.0" },
    });
    return res.status;
  } catch {
    return -1;
  }
}

/** Vérifie les candidates par petits groupes ; s'arrête dès que le plafond de retenues est atteint. */
export async function verifierRetirees(
  candidates: ReadonlyArray<string>,
  host: string,
  plafond: number,
): Promise<{ retenues: string[]; codes: ReadonlyMap<string, number> }> {
  const codes = new Map<string, number>();
  const sures = candidates.filter((u) => {
    try {
      return new URL(u).host === host;
    } catch {
      return false;
    }
  });
  for (let i = 0; i < sures.length; i += 10) {
    const groupe = sures.slice(i, i + 10);
    const rendus = await Promise.all(groupe.map((u) => codeHttp(u)));
    groupe.forEach((u, k) => codes.set(u, rendus[k] ?? -1));
    if (retenirParCodeHttp(sures, codes, plafond + 1).length > plafond) break;
  }
  return { retenues: retenirParCodeHttp(sures, codes, plafond), codes };
}

function enregistrerEtat(etat: EtatEnvois): void {
  try {
    mkdirSync(path.dirname(FICHIER_ETAT), { recursive: true });
    writeFileSync(FICHIER_ETAT, JSON.stringify(etat));
  } catch (err) {
    console.warn(
      "[daily-indexnow-resubmit] état non enregistré :",
      err instanceof Error ? err.message : err,
    );
  }
}

function chargerEtat() {
  try {
    return existsSync(FICHIER_ETAT) ? lireEtat(readFileSync(FICHIER_ETAT, "utf8")) : null;
  } catch {
    return null;
  }
}

/** Annotation visible sur la page du run ; simple ligne ailleurs. */
function avertirBing(message: string): void {
  console.warn(
    process.env["GITHUB_ACTIONS"] === "true"
      ? `::warning title=API Bing directe::${message}`
      : `[daily-indexnow-resubmit] API Bing directe : ${message}`,
  );
}

/**
 * Donne à l'API Bing directe les premières pages de sa file, dans le restant lu chez Bing. Rend l'état à
 * enregistrer. Une page n'est retenue comme envoyée que si Bing a accepté tout le passage.
 */
async function donnerABing(
  etat: EtatEnvois,
  urls: ReadonlyArray<UrlSitemap>,
  planEntier: boolean,
  siteUrl: string,
  maintenant: Date,
): Promise<EtatEnvois> {
  const cle = process.env["BING_WMT_API_KEY"]?.trim();
  if (!cle) {
    console.log("[daily-indexnow-resubmit] API Bing directe : clé absente, rien n'est fait.");
    return etat;
  }
  const { file, empreintes, premierPassage, neuves } = preparerBing(
    etat,
    urls,
    maintenant,
    STRATEGIC_PATHS.map((p) => `${siteUrl}/fr${p === "/" ? "" : p}`),
  );
  if (premierPassage && !planEntier) {
    // Les pages d'un plan non lu passeraient demain pour neuves, anciennes comprises.
    avertirBing("premier passage reporté, tous les plans du site n'ont pas pu être lus");
    return etat;
  }

  let restant: number | null = null;
  let lot: ReadonlyArray<UrlSitemap> = [];
  let acceptees: ReadonlyArray<UrlSitemap> = [];
  if (file.length > 0) {
    const quota = await lireQuotaAvantEnvoi(cle, siteUrl);
    const nombre = quota === null || quota === "refusee" ? null : nombrePourBing(quota);
    if (quota === "refusee") avertirBing("clé refusée, rien n'est envoyé, file gardée");
    else if (quota === null || nombre === null)
      avertirBing("quota illisible, rien n'est envoyé, file gardée");
    else {
      restant = quota.dailyQuota;
      lot = file.slice(0, nombre);
    }
  }
  if (lot.length > 0) {
    const r = await submitUrlsToBingDetaille(
      lot.map((u) => u.loc),
      "daily-indexnow-resubmit",
    );
    if (r.configured && r.failed === 0 && r.submitted === lot.length) acceptees = lot;
    else avertirBing(`envoi refusé ou en échec, ${lot.length} page(s) gardée(s) pour demain`);
  }

  const ligne =
    `restant ${restant === null ? "non lu" : `lu ${restant}`} · envoyées ${lot.length} · acceptées ${acceptees.length}` +
    ` · en attente ${file.length - acceptees.length} (dont jamais acceptées au départ : ${neuves})` +
    (premierPassage ? " · premier passage" : "");
  console.log(`[daily-indexnow-resubmit] API Bing directe — ${ligne}`);
  const resume = process.env["GITHUB_STEP_SUMMARY"];
  if (process.env["GITHUB_ACTIONS"] === "true" && resume) {
    try {
      appendFileSync(resume, `### API Bing directe\n\n- ${ligne}\n`);
    } catch {
      // Confort : son échec ne doit rien casser.
    }
  }
  return appliquerBing(etat, empreintes, acceptees);
}

export async function main(): Promise<void> {
  const key = process.env["INDEXNOW_KEY"];
  const siteUrl = (process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL).replace(/\/$/, "");

  if (!key) {
    console.log("[daily-indexnow-resubmit] skipped — INDEXNOW_KEY not set.");
    return;
  }
  if (siteUrl.includes("localhost") || siteUrl.includes("127.0.0.1")) {
    console.log("[daily-indexnow-resubmit] skipped — SITE_URL points to localhost.");
    return;
  }

  const host = new URL(siteUrl).host;

  // IndexNow : la dernière date lue gagne (comportement d'origine). Le tri est dans `indexnow-delta`.
  const { plans, complet } = await lireTousLesPlans(siteUrl, "daily-indexnow-resubmit");
  const candidates = [...new Map(plans.flat().map((u) => [u.loc, u])).values()];
  if (candidates.length === 0) {
    console.log("[daily-indexnow-resubmit] aucune URL lue dans les sitemaps — rien à signaler.");
    return;
  }

  const maintenant = new Date();
  const etat = chargerEtat();
  // Retirées du plan (hier → aujourd'hui) : elles partent AVANT les pages modifiées et
  // comptent dans le plafond commun du jour.
  const planCourant = candidates.map((u) => u.loc);
  const retirees = choisirRetirees(etat, planCourant, maintenant);
  // Les retirées ne dépassent jamais ce qui reste du quota du jour.
  const quotaRestant = Math.max(0, PLAFOND_QUOTIDIEN - (etat?.quota[jourUtc(maintenant)] ?? 0));
  const plafondRetirees = Math.min(PLAFOND_RETIREES, quotaRestant);
  const verif =
    retirees.candidates.length > 0 && plafondRetirees > 0
      ? await verifierRetirees(retirees.candidates, host, plafondRetirees)
      : { retenues: [] as string[], codes: new Map<string, number>() };
  const retenues = verif.retenues;
  if (retirees.chute) {
    const message = `le plan du site a perdu plus de 20 % de ses adresses depuis hier (${etat?.planPrecedent?.length ?? 0} → ${new Set(planCourant).size}) : aucune adresse retirée n'est signalée, plan d'hier conservé comme référence. À vérifier (sitemap tronqué ?).`;
    console.warn(
      process.env["GITHUB_ACTIONS"] === "true"
        ? `::warning title=IndexNow chute du plan::${message}`
        : `[daily-indexnow-resubmit] ${message}`,
    );
  } else if (retirees.sansReference) {
    console.log("[daily-indexnow-resubmit] pas de plan d'hier en cache : aucune retirée signalée.");
  } else {
    console.log(
      `[daily-indexnow-resubmit] retirées : ${retirees.candidates.length} candidates · à signaler ${retenues.length} (404/410/301, plafond ${plafondRetirees})${retirees.chuteAcceptee ? " · chute stable depuis 3 jours : nouveau plan accepté" : ""}`,
    );
  }
  const choix = choisirUrlsAEnvoyer(
    candidates,
    etat,
    maintenant,
    PLAFOND_QUOTIDIEN - retenues.length,
  );
  console.log(
    `[daily-indexnow-resubmit] ${candidates.length} URLs au sitemap · à signaler ${choix.aEnvoyer.length}` +
      ` · déjà signalées ${choix.dejaSignalees} · trop anciennes ${choix.tropAnciennes}` +
      ` · reportées (plafond ${PLAFOND_QUOTIDIEN}/jour) ${choix.plafonnees}` +
      (choix.amorcage
        ? " · AMORÇAGE (pas d'état : on enregistre sans re-soumettre tout le sitemap)"
        : ""),
  );

  // Un seul lot : le plafond quotidien (1 000) tient dans un lot IndexNow.
  const urls = [...retenues, ...choix.aEnvoyer.map((u) => u.loc)];
  const acceptee = urls.length > 0 ? await pingBatch(urls, host, key) : null;

  const apresEnvoi = appliquerEnvoi(etat, candidates, choix, acceptee, maintenant);
  const retireesSignalees = acceptee !== null ? retenues.length : 0;
  console.log(`[daily-indexnow-resubmit] retirées signalées : ${retireesSignalees}`);
  const nouvelEtat = appliquerRetirees(
    apresEnvoi,
    planCourant,
    retenues,
    acceptee !== null,
    retirees.chute,
    maintenant,
    retireesEnAttente(retirees.candidates, verif.codes, retenues, acceptee !== null),
  );
  // Enregistré AVANT Bing : rien de ce qui suit ne peut faire perdre l'état d'IndexNow.
  enregistrerEtat(nouvelEtat);

  // Journal des envois : stdout + résumé du run (les 14 derniers passages).
  const dernier = nouvelEtat.journal[nouvelEtat.journal.length - 1];
  if (dernier) console.log(`[daily-indexnow-resubmit] journal — ${ligneJournal(dernier)}`);
  const resume = process.env["GITHUB_STEP_SUMMARY"];
  if (process.env["GITHUB_ACTIONS"] === "true" && resume) {
    try {
      appendFileSync(
        resume,
        `### Journal IndexNow\n\nretirées signalées : ${retireesSignalees}\n\n${nouvelEtat.journal
          .slice(-14)
          .map((j) => `- ${ligneJournal(j)}`)
          .join("\n")}\n`,
      );
    } catch {
      // Confort : son échec ne doit rien casser.
    }
  }

  try {
    // Une adresse d'un autre domaine ferait refuser le lot entier.
    const urls = premieresDates(plans).filter((u) => u.loc.startsWith(`${siteUrl}/`));
    const planEntier = complet && !retirees.chute;
    enregistrerEtat(await donnerABing(nouvelEtat, urls, planEntier, siteUrl, maintenant));
  } catch (err) {
    // Le nom seul : un message pourrait recopier l'adresse appelée, donc la clé.
    avertirBing(`passage interrompu (${err instanceof Error ? err.name : "erreur"})`);
  }
}

// Pas d'exécution sous Vitest : le test importe `alerteRefusMicrosoft` seule.
if (!process.env["VITEST"]) void main();
