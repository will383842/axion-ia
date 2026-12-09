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
/** Jetons et secrets de services réels : leur seule présence (valeur non vide) fait refuser le bac à sable. */
const SECRETS_REELS = [
  "SMTP_USER",
  "SMTP_PASS",
  "ZEPTOMAIL_WEBHOOK_KEY",
  "ZOHO_MAIL_CLIENT_ID",
  "ZOHO_MAIL_CLIENT_SECRET",
  "ZOHO_MAIL_REFRESH_TOKEN",
  "CALENDLY_API_TOKEN",
  "DOCUSEAL_API_KEY",
  "DOCUSEAL_WEBHOOK_SECRET",
  "SITE_SYNC_HMAC_SECRET",
] as const;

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
  for (const nom of SECRETS_REELS) {
    if (env[nom]) {
      throw new Error(`Bac à sable refusé : ${nom} est posé (service réel). Aucun message réel.`);
    }
  }
  const crm = env["CRM_SYNC_URL"];
  if (crm) {
    let hote = "";
    try {
      hote = new URL(crm).hostname;
    } catch {
      /* illisible : refusée */
    }
    if (!hoteLocal(hote)) {
      throw new Error("Bac à sable refusé : CRM_SYNC_URL doit viser un hôte local.");
    }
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

export function armerBacASable(): boolean {
  if (
    !!process.env["CI"] &&
    baseLocaleE2e() &&
    process.env["APPORTEUR_BAC_A_SABLE"] === undefined
  ) {
    process.env["APPORTEUR_BAC_A_SABLE"] = "1";
  }
  const arme = process.env["APPORTEUR_BAC_A_SABLE"] === "1";
  if (arme) verifierAucunMessageReel(process.env);
  return arme;
}

/** À appeler en tête de chaque spéc apporteur (portée du fichier). */
export function sauterSansBacASable(): void {
  test.skip(
    !armerBacASable(),
    "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1 (ou CI sur la base d'e2e locale)",
  );
}
