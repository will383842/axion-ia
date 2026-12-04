// Aides des specs « e-mails des apporteurs par l'écran » : lecture du puits SMTP local
// (`puits-smtp.mjs`), vérifications de l'habillage, captures d'écran du rendu (clair, sombre, mobile).
// Aucun e-mail réel : le worker local envoie vers 127.0.0.1:2525 (jamais vers un fournisseur).
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Browser } from "@playwright/test";
import Redis from "ioredis";

export const PUITS = process.env["PUITS_URL"] ?? "http://127.0.0.1:8026";
export const CAPTURES_EMAILS = join(fileURLToPath(new URL("..", import.meta.url)), "captures");
mkdirSync(CAPTURES_EMAILS, { recursive: true });

export interface PieceJointe {
  nom: string;
  type: string;
  taille: number;
  sha: string;
}
export interface MailCapture {
  n: number;
  recu: string;
  de: string;
  a: string;
  objet: string;
  htmlTaille: number;
  pj: PieceJointe[];
}

export async function tousLesMails(): Promise<MailCapture[]> {
  const r = await fetch(`${PUITS}/api/messages`);
  return (await r.json()) as MailCapture[];
}
export async function htmlDuMail(n: number): Promise<string> {
  return await (await fetch(`${PUITS}/m/${n}/html`)).text();
}
export async function octetsPj(n: number, k: number): Promise<Buffer> {
  return Buffer.from(await (await fetch(`${PUITS}/m/${n}/pj/${k}`)).arrayBuffer());
}

/** Les mails reçus par `destinataire` (sous-chaîne de l'adresse), du plus ancien au plus récent. */
export async function mailsDe(destinataire: string): Promise<MailCapture[]> {
  return (await tousLesMails()).filter((m) =>
    m.a.toLowerCase().includes(destinataire.toLowerCase()),
  );
}

/** Attend (≤ `ms`) un mail pour `destinataire` dont l'objet correspond ; sinon lève l'erreur avec l'inventaire. */
export async function attendreMail(
  destinataire: string,
  objet: RegExp,
  ms = 90_000,
  apresN = -1,
): Promise<MailCapture> {
  const fin = Date.now() + ms;
  for (;;) {
    // Le worker d'e-mails plafonne à 40 envois par heure (`limiter` de BullMQ) : une campagne de parcours
    // l'atteint en quelques minutes. On remet le compteur à zéro (Redis LOCAL) ; le plafond lui-même
    // reste celui de la production et n'est pas touché.
    await viderLimiteurs();
    const m = (await mailsDe(destinataire)).find((x) => x.n > apresN && objet.test(x.objet));
    if (m) return m;
    if (Date.now() > fin) {
      const vus = (await mailsDe(destinataire)).map((x) => `#${x.n} « ${x.objet} »`);
      throw new Error(
        `aucun e-mail « ${objet} » pour ${destinataire} sous ${ms / 1000} s ; reçus : ${vus.join(" | ") || "aucun"}`,
      );
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/** Vérifie que RIEN de tel n'est arrivé (laisse au worker `ms` pour le faire). */
export async function aucunMail(destinataire: string, objet: RegExp, ms = 8000): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
  const m = (await mailsDe(destinataire)).filter((x) => objet.test(x.objet));
  expect(
    m.map((x) => x.objet),
    `e-mail inattendu pour ${destinataire}`,
  ).toEqual([]);
}

export interface Attendus {
  /** noms de pièces jointes attendus (au moins un fichier par motif, non vide) */
  pj?: RegExp[];
  /** vrai = aucune pièce jointe attendue */
  sansPj?: boolean;
  /** habillage commun famille apporteur (salutation seule sur sa ligne + signature) */
  habillage?: boolean;
  /** fragments HTML/texte attendus */
  contient?: (RegExp | string)[];
  /** interne : pas d'habillage apporteur exigé */
  interne?: boolean;
}

/**
 * Vérifie un mail : pièces jointes présentes ET NON VIDES (et d'un type crédible : un PDF commence par %PDF),
 * habillage commun (salutation seule sur sa ligne, signature « Williams Jullin »), fragments attendus.
 */
export async function verifierMail(m: MailCapture, att: Attendus): Promise<void> {
  const html = await htmlDuMail(m.n);
  expect(html.length, `HTML vide : « ${m.objet} »`).toBeGreaterThan(200);
  for (const motif of att.pj ?? []) {
    const k = m.pj.findIndex((p) => motif.test(p.nom));
    expect(
      k,
      `pièce jointe ${motif} absente de « ${m.objet} » (présentes : ${m.pj.map((p) => p.nom).join(", ") || "aucune"})`,
    ).toBeGreaterThanOrEqual(0);
    const p = m.pj[k]!;
    expect(p.taille, `pièce jointe vide : ${p.nom}`).toBeGreaterThan(500);
    if (/pdf/i.test(p.type)) {
      const o = await octetsPj(m.n, k);
      expect(o.subarray(0, 5).toString("latin1"), `${p.nom} n'est pas un PDF`).toBe("%PDF-");
    }
  }
  if (att.sansPj)
    expect(
      m.pj.map((p) => p.nom),
      `pièces jointes non attendues dans « ${m.objet} »`,
    ).toEqual([]);
  if (att.habillage) {
    const texte = html
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, "\n")
      .replace(/&nbsp;/g, " ");
    expect(texte, `signature absente de « ${m.objet} »`).toMatch(/Williams Jullin/);
    expect(
      texte.split("\n").map((l) => l.trim()),
      `salutation « Bonjour X, » seule sur sa ligne absente de « ${m.objet} »`,
    ).toContainEqual(expect.stringMatching(/^Bonjour[^,]*,$/));
  }
  for (const c of att.contient ?? []) {
    if (typeof c === "string") expect(html, `« ${m.objet} » ne contient pas « ${c} »`).toContain(c);
    else expect(html, `« ${m.objet} » ne correspond pas à ${c}`).toMatch(c);
  }
}

/** Capture le rendu d'un mail : clair 1000 px, sombre 1000 px, mobile 390 px (sombre aussi). */
export async function capturerMail(browser: Browser, m: MailCapture, nom: string): Promise<void> {
  const variantes = [
    { suffixe: "clair", viewport: { width: 1000, height: 900 }, colorScheme: "light" as const },
    { suffixe: "sombre", viewport: { width: 1000, height: 900 }, colorScheme: "dark" as const },
    { suffixe: "mobile", viewport: { width: 390, height: 844 }, colorScheme: "light" as const },
  ];
  for (const v of variantes) {
    const ctx = await browser.newContext({ viewport: v.viewport, colorScheme: v.colorScheme });
    const p = await ctx.newPage();
    await p.goto(`${PUITS}/m/${m.n}`, { waitUntil: "load" });
    await p.waitForTimeout(300);
    await p.screenshot({ path: join(CAPTURES_EMAILS, `${nom}.${v.suffixe}.png`), fullPage: true });
    await ctx.close();
  }
}

/** Vide le puits. */
export async function viderPuits(): Promise<void> {
  await fetch(`${PUITS}/api/reset`);
}

/** Joue une commande de `monde.ts` (base locale seulement). */
export function monde<T = Record<string, unknown>>(
  commande: string,
  args: Record<string, unknown> = {},
): T {
  const sortie = execFileSync(
    "npx",
    ["tsx", "tests/e2e/apporteurs-ui/outillage/monde.ts", commande, JSON.stringify(args)],
    { encoding: "utf8", timeout: 240_000 },
  );
  return JSON.parse(sortie.trim().split("\n").pop()!) as T;
}

/** Simulations de base locale propres à ces parcours (adresse en erreur, opposition, effacement). */
export function mondeEmails(
  commande:
    | "rebond-dur"
    | "opposition"
    | "effacement"
    | "telephone"
    | "lire-telephone"
    | "reculer-avenant"
    | "marqueur-registre"
    | "vigilance-demande"
    | "vieillir-emails"
    | "commission-en-attente"
    | "kbis-passage",
  email: string,
  id?: string,
  extra: Record<string, unknown> = {},
  env: Record<string, string | undefined> = {},
): string {
  return execFileSync(
    "npx",
    [
      "tsx",
      "tests/e2e/apporteurs-emails-ui/outillage/monde-emails.ts",
      commande,
      JSON.stringify({ email, id, ...extra }),
    ],
    { encoding: "utf8", timeout: 120_000, env: { ...process.env, ...env } },
  );
}

/**
 * Vide les compteurs de débit du Redis LOCAL (jamais les files `bull:*`) : le dossier, la déclaration
 * et la connexion se partagent un plafond par IP, qu'une campagne de parcours dépasse vite.
 */
export async function viderLimiteurs(): Promise<void> {
  const adresse = process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379";
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(adresse).hostname))
    throw new Error("Redis non local : refus");
  const redis = new Redis(adresse);
  try {
    const cles = (await redis.keys("*")).filter(
      (k) =>
        !k.startsWith("bull:") &&
        /^(apporteur-dossier|apporteur-declaration|apporteur:iban|declaration)/i.test(k),
    );
    if (cles.length) await redis.del(...cles);
    await redis.del("bull:emails:limiter");
  } finally {
    redis.disconnect();
  }
}
