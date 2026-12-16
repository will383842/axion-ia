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
//   - Échec total (ni IndexNow ni l'API Bing directe) : code de sortie 1, le job post-déploiement
//     devient rouge. Une clé absente reste un no-op exit 0.
//
// 🔴 2026-12-07 : les villes et la galerie ne sont PLUS soumises ici (ce ping part à chaque mise
// en ligne). `daily-indexnow-resubmit.ts` les signale une fois par `lastmod`, sous plafond.

import { signalerAuxMoteurs } from "../src/lib/indexnow";
import { STRATEGIC_PATHS } from "../src/lib/seo/indexnow-chemins";

async function main(): Promise<void> {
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
  // M11 : l'API Bing directe part AUSSI, quoi que dise IndexNow (Yandex qui accepte ne prouve rien
  // pour Bing), et le job devient ROUGE quand aucune des deux portes n'a pris les URLs : avant,
  // `|| true` et `exit 0` rendaient l'échec invisible.
  const rapport = await signalerAuxMoteurs(host, key, urlList, "indexnow-ping", {
    bing: "toujours",
    timeoutMs: 15_000,
  });
  const result = rapport.indexnow;
  const bing = rapport.bing;
  const bingOk = bing != null && bing.configured && bing.failed === 0 && bing.submitted > 0;
  if (result?.accepted) {
    console.log(`[indexnow-ping] OK — ${urlList.length} URLs acceptées par ${result.accepted}.`);
    // Un endpoint a beau accepter, si l'agrégateur refuse c'est que Bing ne
    // reçoit rien : on le dit, sinon le run reste vert et l'anomalie invisible.
    const refus = result.attempts.filter((a) => !a.endsWith("OK"));
    if (refus.length > 0) {
      warn(`endpoint(s) en échec malgré le succès global — ${refus.join(" | ")}`);
    }
  }
  if (bingOk) {
    console.log(`[indexnow-ping] OK — ${bing.submitted} URLs acceptées par l'API Bing directe.`);
  } else {
    warn(
      bing?.configured
        ? "API Bing directe : soumission en échec ou incomplète."
        : "API Bing directe non configurée (BING_WMT_API_KEY absente) : Bing n'est pas notifié.",
    );
  }
  if (!result?.accepted && !bingOk) {
    console.error(
      `[indexnow-ping] AUCUNE porte n'a pris les ${urlList.length} URLs — ${(result?.attempts ?? []).join(" | ")}`,
    );
    process.exitCode = 1;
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

main().then(
  () => process.exit(process.exitCode ?? 0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
