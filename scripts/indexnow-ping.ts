// Marker ES module — isolation namespace vs autres scripts dossier `scripts/`
// (avoid duplicate `INDEXNOW_ENDPOINT` global redecl with daily-indexnow-resubmit.ts).
export {};

// IndexNow ping post-build — patch C1+C6 cert 2026-05-08.
//
// Critère 5.2 audit C6 : « IndexNow endpoint passif sans caller » → résolu.
// Lance `pnpm postbuild` (hook automatique) et POST batch URLs stratégiques
// aux points d'accès IndexNow (Microsoft refuse ce domaine, Yandex accepte).
//
// Comportement :
//   - Si `INDEXNOW_KEY` ou `NEXT_PUBLIC_SITE_URL` non définis → no-op exit 0.
//     C'est attendu en dev / preview Vercel / CI sans secret.
//   - Sinon → POST des seules URLs stratégiques (villes et galerie : voir ci-dessous).
//   - Aucun point IndexNow n'accepte : code de sortie 1, le job post-déploiement devient rouge.
//     Une clé absente reste un no-op exit 0.
//   - L'API Bing directe n'est pas appelée ici (2026-12-24) : l'envoi quotidien s'en charge.
//
// 🔴 2026-12-07 : les villes et la galerie ne sont PLUS soumises ici (ce ping part à chaque mise
// en ligne). `daily-indexnow-resubmit.ts` les signale une fois par `lastmod`, sous plafond.

import { signalerAuxMoteurs } from "../src/lib/indexnow";
import { STRATEGIC_PATHS } from "../src/lib/seo/indexnow-chemins";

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
  // `bing: "jamais"` : l'API Bing directe n'est plus appelée ici. Ce ping lui renvoyait les mêmes pages
  // à chaque mise en ligne et vidait son quota du jour. `daily-indexnow-resubmit.ts` lui donne ces pages
  // quand leur `lastmod` change. M11 : le job devient ROUGE quand aucun point IndexNow n'accepte.
  const { indexnow: result } = await signalerAuxMoteurs(host, key, urlList, "indexnow-ping", {
    bing: "jamais",
    timeoutMs: 15_000,
  });
  if (result?.accepted) {
    console.log(`[indexnow-ping] OK — ${urlList.length} URLs acceptées par ${result.accepted}.`);
    // Un endpoint a beau accepter, si l'agrégateur refuse c'est que Bing ne
    // reçoit rien : on le dit, sinon le run reste vert et l'anomalie invisible.
    const refus = result.attempts.filter((a) => !a.endsWith("OK"));
    if (refus.length > 0) {
      warn(`endpoint(s) en échec malgré le succès global — ${refus.join(" | ")}`);
    }
  } else {
    console.error(
      `[indexnow-ping] AUCUN point IndexNow n'a pris les ${urlList.length} URLs — ${(result?.attempts ?? []).join(" | ")}`,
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
