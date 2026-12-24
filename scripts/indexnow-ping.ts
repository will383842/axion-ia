// Marker ES module — isolation namespace vs autres scripts dossier `scripts/`
// (avoid duplicate `INDEXNOW_ENDPOINT` global redecl with daily-indexnow-resubmit.ts).
export {};

// IndexNow ping post-build — patch C1+C6 cert 2026-05-08.
//
// Critère 5.2 audit C6 : « IndexNow endpoint passif sans caller » → résolu.
// Lance `pnpm postbuild` (hook automatique) et POST batch URLs stratégiques
// à api.indexnow.org pour signaler à Bing/Yandex que les pages sont fraîches.
//
// Bénéfice : time-to-index ≤ 24-48h sur Bing au lieu de 7+ jours en crawl
// passif (cible cert : ≥ 80 % indexation J+30 sur nouvelles URLs).
//
// Comportement :
//   - Si `INDEXNOW_KEY` ou `NEXT_PUBLIC_SITE_URL` non définis → no-op exit 0.
//     C'est attendu en dev / preview Vercel / CI sans secret.
//   - Sinon → POST des seules URLs stratégiques (villes et galerie : voir ci-dessous).
//   - Échec total (IndexNow refusé partout ET l'API Bing directe en échec) : code de sortie 1, le job
//     post-déploiement devient rouge. Rien à envoyer à Bing, ou quota épuisé, n'est pas un échec.
//     Une clé INDEXNOW absente reste un no-op exit 0.
//
// 2026-12-24 : l'API Bing directe ne reçoit plus que les pages stratégiques MODIFIÉES depuis leur
// dernier envoi accepté. Renvoyer les mêmes à chaque mise en ligne vidait le quota du jour.
//
// 🔴 2026-12-07 : les villes et la galerie ne sont PLUS soumises ici (ce ping part à chaque mise
// en ligne). `daily-indexnow-resubmit.ts` les signale une fois par `lastmod`, sous plafond.

import { signalerAuxMoteurs } from "../src/lib/indexnow";
import type { RapportBing } from "../src/lib/seo/bing-pages-modifiees";
import { isBingSubmitReady } from "../src/lib/seo/bing-wmt-submit";
import { STRATEGIC_PATHS } from "../src/lib/seo/indexnow-chemins";
import { lirePagesStrategiques } from "../src/lib/seo/plan-du-site-lecture";
import { chargerEtatBing, passageBing } from "./bing-etat-fichier";

/**
 * Pages stratégiques modifiées → API Bing directe. Sans état en cache, rien ne part et rien n'est
 * écrit : le passage quotidien, qui lit tout le plan, est le seul à créer l'état. Sinon une panne
 * passagère du cache remplacerait l'attente de toutes les pages par celle des seules stratégiques.
 */
async function donnerABing(siteUrl: string, urlList: string[]): Promise<RapportBing | null> {
  const etat = chargerEtatBing();
  if (!etat) {
    warn("pas d'état Bing en cache : pages modifiées laissées au passage quotidien.");
    return null;
  }
  const urls = await lirePagesStrategiques(siteUrl, urlList, "indexnow-ping");
  const datees = new Set(urls.map((u) => u.loc));
  const absentes = urlList.filter((u) => !datees.has(u));
  if (absentes.length > 0) {
    console.log(
      `[indexnow-ping] absentes des plans lus, pas envoyées à Bing : ${absentes.join(", ")}`,
    );
  }
  return passageBing(
    {
      etat,
      urls,
      complet: false,
      strategiques: urlList,
      maintenant: new Date(),
      profil: "mise-en-ligne",
    },
    "indexnow-ping",
  );
}

export async function main(): Promise<void> {
  const key = process.env["INDEXNOW_KEY"];
  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"];

  if (!key || !siteUrl) {
    console.log(
      "[indexnow-ping] skipped — INDEXNOW_KEY or NEXT_PUBLIC_SITE_URL not set (dev/preview).",
    );
    return;
  }

  // Skip pinging if we're on localhost (dev / CI without prod env).
  if (siteUrl.includes("localhost") || siteUrl.includes("127.0.0.1")) {
    console.log("[indexnow-ping] skipped — SITE_URL points to localhost.");
    return;
  }

  const host = new URL(siteUrl).host;

  // Audit indexation 2026-05-18 P0-5 — respect EN_LOCALE_ENABLED (2026-05-16 EN OFF).
  // Émet uniquement les URLs des locales effectivement servies en prod.
  const enEnabled = process.env["EN_LOCALE_ENABLED"] === "true";
  const effectiveLocales = enEnabled ? (["fr", "en"] as const) : (["fr"] as const);

  // Build URL list : strategic paths × locales.
  const urlList: string[] = [];
  for (const p of STRATEGIC_PATHS) {
    for (const locale of effectiveLocales) {
      urlList.push(`${siteUrl}/${locale}${p === "/" ? "" : p}`);
    }
  }

  // 🔴 2026-12-07 — PLUS de villes ni de galerie ici. Ce ping part à CHAQUE mise en ligne
  // (plusieurs fois par jour) : y renvoyer toutes les villes et toute la galerie revenait à
  // re-soumettre en masse l'inchangé (constat Bing Webmaster : volume quotidien très
  // supérieur aux changements réels). Les villes, la galerie et tout le reste sont signalés par
  // `daily-indexnow-resubmit.ts`, UNE fois par valeur de `lastmod`, sous plafond quotidien.
  // Ici : uniquement les pages stratégiques (une quinzaine).

  // Cascade d'endpoints (SSOT `src/lib/indexnow.ts`) : `api.indexnow.org`
  // renvoie 403 `UserForbiddedToAccessSite` pour ce domaine — cause non
  // établie, pas un défaut établi de notre clé (cf. le commentaire du SSOT).
  //
  // M11 : le job devient ROUGE quand aucune des deux portes ne marche : avant, `|| true` et `exit 0`
  // rendaient l'échec invisible. L'API Bing est traitée à part : elle ne prend que le modifié.
  const [rapport, bing] = await Promise.all([
    signalerAuxMoteurs(host, key, urlList, "indexnow-ping", { bing: "jamais", timeoutMs: 15_000 }),
    donnerABing(siteUrl.replace(/\/$/, ""), urlList).catch((err: unknown) => {
      warn(
        `API Bing directe : passage interrompu (${err instanceof Error ? err.name : "erreur"}).`,
      );
      return "interrompu" as const;
    }),
  ]);
  const result = rapport.indexnow;
  const bingConfigure = isBingSubmitReady();
  if (!bingConfigure) warn("API Bing directe non configurée (BING_WMT_API_KEY absente).");
  const bingEnEchec =
    !bingConfigure ||
    bing === "interrompu" ||
    (bing !== null && ["echec", "cle-refusee", "cle-absente"].includes(bing.statut));
  if (result?.accepted) {
    console.log(`[indexnow-ping] OK — ${urlList.length} URLs acceptées par ${result.accepted}.`);
    // Un endpoint a beau accepter, si l'agrégateur refuse c'est que Bing ne
    // reçoit rien : on le dit, sinon le run reste vert et l'anomalie invisible.
    const refus = result.attempts.filter((a) => !a.endsWith("OK"));
    if (refus.length > 0) {
      warn(`endpoint(s) en échec malgré le succès global — ${refus.join(" | ")}`);
    }
  }
  if (bingEnEchec && bing !== null && bing !== "interrompu") {
    warn(`API Bing directe : ${bing.statut}, ${bing.reportees} page(s) gardée(s) en attente.`);
  }
  if (!result?.accepted) {
    const detail = (result?.attempts ?? []).join(" | ");
    if (bingEnEchec) {
      console.error(`[indexnow-ping] AUCUNE porte n'a pris les ${urlList.length} URLs — ${detail}`);
      process.exitCode = 1;
    } else {
      warn(`IndexNow refusé par tous les points d'accès — ${detail}`);
    }
  }
}

/** Annotation GitHub Actions — visible dans le résumé du run, pas noyée dans le log. */
function warn(message: string): void {
  console.warn(
    process.env["GITHUB_ACTIONS"] === "true"
      ? `::warning title=IndexNow::${message}`
      : `[indexnow-ping] ${message}`,
  );
}

// Pas d'exécution sous Vitest : le test appelle `main` lui-même.
if (!process.env["VITEST"]) {
  main().then(
    () => process.exit(process.exitCode ?? 0),
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}
