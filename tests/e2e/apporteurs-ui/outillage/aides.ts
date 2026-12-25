// Aides communes des specs du bac à sable : semeur, e-mail « capturé » (file BullMQ du Redis LOCAL,
// aucun worker, rien n'est envoyé), captures d'écran.
import { execSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import Redis from "ioredis";

export const CAPTURES = join(fileURLToPath(new URL("..", import.meta.url)), "captures");
mkdirSync(CAPTURES, { recursive: true });

export interface ApporteurSeme {
  id: string;
  email: string;
  lien: string;
}

/** Crée un apporteur FICTIF directement en base locale (le semeur refuse toute base non locale). */
export function semer(
  court: string,
  statut: "signe" | "dossier_en_cours" = "signe",
): ApporteurSeme {
  const sortie = execSync(`npx tsx tests/e2e/apporteurs-ui/outillage/semer.ts ${court} ${statut}`, {
    encoding: "utf8",
  });
  return JSON.parse(sortie.trim().split("\n").pop()!) as ApporteurSeme;
}

export async function capture(page: Page, nom: string): Promise<void> {
  await page.screenshot({ path: join(CAPTURES, `${nom}.png`), fullPage: true });
}

export interface EmailCapture {
  cle: string;
  name: string;
  data: string;
}

/** Les e-mails en file (jamais envoyés) dont la charge contient `motif`. */
export async function emailsCaptures(motif: string | RegExp): Promise<EmailCapture[]> {
  const adresse = process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379";
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(adresse).hostname))
    throw new Error("Redis non local : refus");
  const redis = new Redis(adresse);
  try {
    const out: EmailCapture[] = [];
    for (const cle of await redis.keys("bull:*")) {
      if ((await redis.type(cle)) !== "hash") continue;
      const data = ((await redis.hget(cle, "data")) ?? "").replace(/\\\//g, "/");
      const ok = typeof motif === "string" ? data.includes(motif) : motif.test(data);
      if (ok) out.push({ cle, name: (await redis.hget(cle, "name")) ?? "", data });
    }
    return out;
  } finally {
    redis.disconnect();
  }
}

export async function refuserCookies(page: Page): Promise<void> {
  const b = page
    .getByRole("button", { name: /refuser|continuer sans accepter|tout refuser/i })
    .first();
  if (await b.isVisible({ timeout: 1500 }).catch(() => false))
    await b.click().catch(() => undefined);
}

export const aujourdhuiParis = (): string =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date());

/**
 * Remplit la personne rencontrée (prénom ET nom, séparés) et l'adresse de l'entreprise : champs obligatoires
 * depuis le 09/12/2026. Écrase ce que le registre aurait pré-rempli.
 */
export async function remplirPersonneEtAdresse(
  page: Page,
  personne: { prenom: string; nom: string } = { prenom: "Dupont", nom: "Fictif" },
): Promise<void> {
  await page.locator('input[name="adresseRue"]').fill("12 rue des Lilas");
  await page.locator('input[name="adresseCodePostal"]').fill("69003");
  await page.locator('input[name="adresseVille"]').fill("Lyon");
  await page.locator('input[name="personnePrenom"]').fill(personne.prenom);
  await page.locator('input[name="personneNomFamille"]').fill(personne.nom);
}

/**
 * SIREN fictif valide (clé de Luhn), tiré au hasard sur 8 chiffres (crypto.randomInt) : deux workers ou deux
 * specs en parallèle ne se partagent pas la même entreprise.
 *
 * Aucune donnée réelle : le numéro est aléatoire. À la déclaration d'une entreprise, l'application interroge
 * en lecture seule le registre public (`recherche-entreprises.api.gouv.fr`, via `constaterRegistre`, pas
 * l'API INSEE directe) ; un SIREN inventé y est « introuvable » et l'état « indisponible » est toléré par
 * l'application (jamais bloquant). Le bouchon de ce registre n'existe qu'au niveau de l'hôte, dans le bac à
 * sable dédié (`apporteur-parcours-complet/outillage/faux-services.mjs`) : il n'est pas posé en Gate B.
 */
export function sirenUnique(): string {
  const graine = String(randomInt(0, 100_000_000)).padStart(8, "0");
  const somme = [...graine].reverse().reduce((s, c, i) => {
    let d = Number(c);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    return s + d;
  }, 0);
  return `${graine}${(10 - (somme % 10)) % 10}`;
}

/** SIRET fictif (clé de Luhn valide) d'un SIREN fictif. */
export function siretDe(siren: string): string {
  const luhn = (x: string): boolean =>
    [...x].reverse().reduce((a, c, i) => {
      let d = Number(c);
      if (i % 2 === 1) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      return a + d;
    }, 0) %
      10 ===
    0;
  for (let i = 1; i < 100000; i++) {
    const c = `${siren}${String(i).padStart(5, "0")}`;
    if (luhn(c)) return c;
  }
  throw new Error("aucun SIRET de test");
}

// ── Services absents de Gate B (CI) ────────────────────────────────────────────────────────────────
// Gate B n'a ni stockage R2, ni antivirus, ni worker, ni file BullMQ allumée (`BULLMQ_DISABLED=true`
// au niveau du job), ni clé PII valide (valeur factice). Un scénario qui en dépend se SAUTE avec la
// raison écrite ; il tourne tel quel en bac à sable local, où ces services sont posés.

/** Stockage R2 (réel ou faux) configuré : sans lui, aucune pièce ni aucun contrat ne peut être déposé ou relu. */
export const r2Disponible = (): boolean =>
  ["R2_ACCOUNT_ID", "R2_BUCKET_NAME", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"].every((k) =>
    Boolean(process.env[k]),
  );

/** File d'e-mails BullMQ allumée sur un Redis non factice : sans elle, aucun message n'est mis en file. */
export const fileEmailsDisponible = (): boolean =>
  process.env["BULLMQ_DISABLED"] !== "true" &&
  !(process.env["REDIS_URL"] ?? "").includes("stub.invalid");

/** Clé de chiffrement des données personnelles valide (64 hexadécimaux), exigée pour poser un IBAN fictif. */
export const clePiiValide = (): boolean =>
  /^[0-9a-fA-F]{64}$/.test(process.env["PII_ENCRYPTION_KEY"] ?? "");
