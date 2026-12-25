// Armement du « bac à sable » des parcours apporteurs, IDENTIQUE pour toutes les spécs.
//
// Avant (constat du 2026-12-05, run 47485246413) : seule 11-espace-toutes-les-pages posait la variable en CI,
// et Playwright charge les fichiers dans l'ordre alphabétique dans le processus principal. Les spécs chargées
// AVANT la 11 (01 à 10) voyaient la variable absente et étaient sautées en silence ; celles d'après (12 à 17)
// la voyaient posée et jouaient. L'armement dépendait donc d'un nom de fichier.
//
// Désormais : chaque spéc appelle `sauterSansBacASable()` en tête de fichier. Le bac à sable est armé si
//   - on est en CI ET la base est LOCALE et porte `e2e`/`test`/`bac` dans son nom (Gate B), ou
//   - `APPORTEUR_BAC_A_SABLE=1` est posé à la main.
// Les gardes de `semer.ts` / `monde.ts` (base locale, nom de base de test, `=1` exact) restent entières.
// Les services externes (R2, ClamAV, SIRENE, e-mail) restent des faux ou sont absents : ce sont les spécs
// qui se sautent, avec leur motif écrit, quand un faux service manque (`r2Disponible()`, `redisReel()`…).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { test } from "@playwright/test";

export function baseLocaleE2e(url: string | undefined = process.env["DATABASE_URL"]): boolean {
  try {
    const u = new URL(url ?? "");
    return ["localhost", "127.0.0.1"].includes(u.hostname) && /(e2e|test|bac)/i.test(u.pathname);
  } catch {
    return false;
  }
}

const HOTES_LOCAUX = ["localhost", "127.0.0.1", "::1", "[::1]", "mailpit", "axion-ia-mailpit"];
const DOMAINE_FICTIF = "@exemple.invalid";
/**
 * Jetons, clés et secrets de services réels : leur seule présence (valeur non vide) fait refuser le bac à sable.
 * Revue de `src/env.ts` (10/12) : toute variable qui permet d'ENVOYER un message ou une donnée vers l'extérieur
 * (e-mail, Telegram, CRM, signature électronique, paiement, IA, stockage distant, mesure, calendrier) y figure.
 * Les variables qui ne font que RECEVOIR, signer ou chiffrer en local sont listées avec leur raison dans
 * `tests/unit/ci/bac-a-sable-n-envoie-rien.spec.ts` (test d'exhaustivité : une variable de `src/env.ts` au nom
 * TOKEN/KEY/SECRET/API_URL/WEBHOOK/SMTP qui n'est dans aucune des deux listes fait échouer la CI).
 */
export const SECRETS_REELS = [
  // E-mail
  "SMTP_USER",
  "SMTP_PASS",
  "PMTA_API_URL",
  "PMTA_API_KEY",
  "MAILWIZZ_API_URL",
  "MAILWIZZ_API_KEY",
  "ZEPTOMAIL_WEBHOOK_KEY",
  "ZOHO_MAIL_CLIENT_ID",
  "ZOHO_MAIL_CLIENT_SECRET",
  "ZOHO_MAIL_REFRESH_TOKEN",
  "GSC_BOITE_ZOHO_CLIENT_ID",
  "GSC_BOITE_ZOHO_CLIENT_SECRET",
  "GSC_BOITE_ZOHO_REFRESH_TOKEN",
  // Messagerie d'équipe, CRM, calendrier, signature, mesure publicitaire
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CALENDLY_BOT_TOKEN",
  "CALENDLY_API_TOKEN",
  "DOCUSEAL_API_KEY",
  "DOCUSEAL_WEBHOOK_SECRET",
  "SITE_SYNC_HMAC_SECRET",
  "CRM_RESEAU_SECRET",
  "META_CAPI_ACCESS_TOKEN",
  "GOOGLE_CALENDAR_PRIVATE_KEY",
  // Réseau, stockage distant, supervision, indexation
  "CLOUDFLARE_API_TOKEN",
  "HETZNER_STORAGE_KEY",
  "HETZNER_STORAGE_SECRET",
  "SENTRY_DSN",
  "NEXT_PUBLIC_SENTRY_DSN",
  "SENTRY_AUTH_TOKEN",
  "SENTRY_READ_TOKEN",
  "NEXT_PUBLIC_PLAUSIBLE_API_URL",
  "INDEXNOW_KEY",
  "GOOGLE_PSI_API_KEY",
  // Services d'IA et d'images (le contenu des requêtes part chez un tiers)
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_API_KEY_2",
  "ANTHROPIC_API_KEY_3",
  "PERPLEXITY_API_KEY",
  "UNSPLASH_ACCESS_KEY",
  "VOYAGE_API_KEY",
  // Paiement
  "STRIPE_SECRET_KEY",
  // Vérification anti-robot (appel à Cloudflare) : seules les clés de test publiques sont tolérées
  "TURNSTILE_SECRET_KEY",
] as const;

/**
 * Valeurs de TEST connues, tolérées malgré la présence du nom dans `SECRETS_REELS` :
 * - `STRIPE_SECRET_KEY` en `sk_test_…` : mode test de Stripe, aucun mouvement d'argent ni reçu réel
 *   (la CI pose déjà une clé factice de ce format) ; `sk_live_…` reste refusée, et `STRIPE_LIVE_MODE=true` aussi ;
 * - `TURNSTILE_SECRET_KEY` : clés de test publiques de Cloudflare (`1x…AA` réussit toujours, `2x…AA` échoue,
 *   `3x…AA` demande un défi), posées par la CI.
 */
const VALEURS_DE_TEST_TOLEREES: Readonly<Record<string, RegExp>> = {
  STRIPE_SECRET_KEY: /^sk_test_/,
  TURNSTILE_SECRET_KEY: /^[123]x0{28,}AA$/,
};

/** Variables d'URL qui, si elles sont posées, doivent viser un hôte local. */
const URLS_LOCALES_EXIGEES = [
  "CRM_SYNC_URL",
  "CRM_RESEAU_URL",
  "R2_ENDPOINT",
  "HETZNER_STORAGE_ENDPOINT",
] as const;

/** Ports SMTP de Mailpit : 2525 (hôte) ou 1025 (conteneur). 25, 465 et 587 sont ceux de vrais relais. */
const PORTS_MAILPIT = ["2525", "1025"];

function hoteLocal(hote: string): boolean {
  return HOTES_LOCAUX.includes(hote.trim().toLowerCase());
}

/**
 * Refuse (exception) tout ce qui pourrait faire partir un message réel ou toucher une vraie base.
 * Appelée à l'armement quand APPORTEUR_BAC_A_SABLE=1. `destinataires` : adresses que le scénario compte écrire.
 */
export function verifierAucunMessageReel(
  env: Readonly<Record<string, string | undefined>> = process.env,
  destinataires: readonly string[] = [],
): void {
  const smtp = env["SMTP_HOST"];
  if (smtp && !hoteLocal(smtp)) {
    throw new Error(`Bac à sable refusé : SMTP_HOST doit être local (reçu « ${smtp} »).`);
  }
  // Hôte local (ou absent : `localhost` par défaut) ne suffit pas : un relais local sur 25/465/587 peut être un
  // vrai MTA ou un tunnel. Port absent = défaut de `src/env.ts` (2525, Mailpit).
  const port = (env["SMTP_PORT"] ?? "").trim();
  if (port && !PORTS_MAILPIT.includes(port)) {
    throw new Error(
      `Bac à sable refusé : SMTP_PORT doit être ${PORTS_MAILPIT.join(" ou ")} (Mailpit), ` +
        `reçu « ${port} » (25, 465 et 587 sont refusés).`,
    );
  }
  for (const nom of SECRETS_REELS) {
    const valeur = env[nom];
    if (!valeur) continue;
    if (VALEURS_DE_TEST_TOLEREES[nom]?.test(valeur)) continue;
    throw new Error(`Bac à sable refusé : ${nom} est posé (service réel). Aucun message réel.`);
  }
  if (env["STRIPE_LIVE_MODE"] === "true") {
    throw new Error("Bac à sable refusé : STRIPE_LIVE_MODE=true (paiement réel).");
  }
  for (const nom of URLS_LOCALES_EXIGEES) {
    const url = env[nom];
    if (!url) continue;
    let hote = "";
    try {
      hote = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`).hostname;
    } catch {
      /* illisible : refusée */
    }
    if (!hoteLocal(hote)) {
      throw new Error(`Bac à sable refusé : ${nom} doit viser un hôte local.`);
    }
  }
  const compteR2 = env["R2_ACCOUNT_ID"];
  if (compteR2 && !/(local|test|e2e|bac)/i.test(compteR2)) {
    throw new Error(
      "Bac à sable refusé : R2_ACCOUNT_ID doit désigner un faux R2 (ex. localtest-axion), pas un compte réel.",
    );
  }
  if (!baseLocaleE2e(env["DATABASE_URL"])) {
    throw new Error(
      "Bac à sable refusé : DATABASE_URL doit être locale et son nom de base contenir e2e, test ou bac.",
    );
  }
  for (const adresse of destinataires) {
    if (!adresse.toLowerCase().endsWith(DOMAINE_FICTIF)) {
      throw new Error(
        `Bac à sable refusé : le destinataire « ${adresse} » n'est pas en ${DOMAINE_FICTIF}.`,
      );
    }
  }
}

// ── Configuration que le serveur et le worker de test chargeront ──────────────────────────────────────────────
// L'app et le worker testés sont des processus à part, et Next.js charge ses propres fichiers `.env*`. Contrôler
// seulement `process.env` du processus Playwright ne couvre donc pas ce qu'ils lisent. On relit les fichiers avec
// la préséance de Next.js (@next/env `loadEnvConfig`, sans l'importer : le paquet n'est pas une dépendance directe) :
// 1. `process.env` du lanceur (gagne toujours), 2. `.env.<mode>.local`, 3. `.env.local` (jamais en mode `test`),
// 4. `.env.<mode>`, 5. `.env`. Le premier qui définit une variable l'emporte.

const MODES_NEXT = ["development", "production", "test"] as const;

/** Analyse minimale du format dotenv : `CLE=valeur`, `export CLE=valeur`, guillemets, commentaires `#`. */
export function analyserDotenv(texte: string): Record<string, string> {
  const sortie: Record<string, string> = {};
  for (const brut of texte.replace(/\r\n?/g, "\n").split("\n")) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/.exec(brut);
    if (!m) continue;
    const cle = m[1] as string;
    let valeur = (m[2] ?? "").trim();
    const guillemet = valeur[0];
    if ((guillemet === '"' || guillemet === "'") && valeur.lastIndexOf(guillemet) > 0) {
      valeur = valeur.slice(1, valeur.lastIndexOf(guillemet));
    } else {
      valeur = valeur.replace(/\s+#.*$/, "");
    }
    sortie[cle] = valeur;
  }
  return sortie;
}

/**
 * Environnement que Next.js donnerait à un serveur ou à un worker lancé depuis `racine` dans `mode`,
 * en partant de `base` (le `process.env` du lanceur). Fichiers absents : ignorés.
 */
export function lireEnvironnementServeur(
  racine: string,
  mode: (typeof MODES_NEXT)[number],
  base: Readonly<Record<string, string | undefined>> = process.env,
): Record<string, string | undefined> {
  const fichiers = [
    `.env.${mode}.local`,
    ...(mode === "test" ? [] : [".env.local"]),
    `.env.${mode}`,
    ".env",
  ];
  const fusion: Record<string, string | undefined> = {};
  for (const nom of fichiers) {
    let texte: string;
    try {
      texte = readFileSync(resolve(racine, nom), "utf8");
    } catch {
      continue;
    }
    for (const [cle, valeur] of Object.entries(analyserDotenv(texte))) {
      if (!(cle in fusion)) fusion[cle] = valeur;
    }
  }
  return { ...fusion, ...base };
}

/** Racine du dépôt = dossier de lancement (celui où Next.js lit ses `.env*` ; Playwright se lance depuis la racine). */
const RACINE_DEPOT = process.cwd();

/**
 * Applique `verifierAucunMessageReel` à `process.env` ET à ce que Next.js chargerait dans chacun des trois modes
 * (`development`, `production`, `test`) depuis les fichiers d'environnement du dépôt.
 * Limite écrite : un serveur ou un worker lancé depuis un autre dossier, ou avec des variables que le lanceur
 * de Playwright ne voit pas (autre shell, conteneur), n'est PAS couvert. Voir LISEZ-MOI.md.
 * Aucune route de test n'existe pour envoyer un e-mail de contrôle au serveur : pas de sonde, contrôle des fichiers seul.
 */
export function verifierConfigurationServeur(
  racine: string = RACINE_DEPOT,
  base: Readonly<Record<string, string | undefined>> = process.env,
): void {
  verifierAucunMessageReel(base);
  for (const mode of MODES_NEXT) {
    try {
      verifierAucunMessageReel(lireEnvironnementServeur(racine, mode, base));
    } catch (e) {
      throw new Error(
        `${(e as Error).message} (configuration chargée par Next.js en mode ${mode}, fichiers .env* du dépôt)`,
      );
    }
  }
}

export function armerBacASable(): boolean {
  if (
    !!process.env["CI"] &&
    baseLocaleE2e() &&
    process.env["APPORTEUR_BAC_A_SABLE"] === undefined
  ) {
    process.env["APPORTEUR_BAC_A_SABLE"] = "1";
  }
  const arme = process.env["APPORTEUR_BAC_A_SABLE"] === "1";
  if (arme) verifierConfigurationServeur();
  return arme;
}

/** À appeler en tête de chaque spéc apporteur (portée du fichier). */
export function sauterSansBacASable(): void {
  test.skip(
    !armerBacASable(),
    "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1 (ou CI sur la base d'e2e locale)",
  );
}
