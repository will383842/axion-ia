// Aides communes des recettes « e-mails réels » (parcours 33 et 34) : Mailpit, worker d'e-mails, décor en base et
// contrôles des écrans et des e-mails reçus. Données fictives, aucun envoi extérieur.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type Page } from "@playwright/test";
import { Queue } from "bullmq";
import Redis from "ioredis";

import { CAPTURES, capture } from "./aides";
import { INTERDITS, mailpitJoignable, messagesPour, type Message } from "./mailpit";

/** Motif de saut si Mailpit ou le worker manque, sinon `null`. */
export async function manque(): Promise<string | null> {
  if (!(await mailpitJoignable())) return "Mailpit injoignable (puits d'e-mails local non lancé)";
  const adresse = process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379";
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(adresse).hostname))
    return "Redis non local";
  const connexion = new Redis(adresse, { maxRetriesPerRequest: 1, lazyConnect: true });
  try {
    await connexion.connect();
    const file = new Queue("emails", { connection: connexion });
    const n = await file.getWorkersCount();
    await file.close();
    return n > 0
      ? null
      : "worker d'e-mails non lancé (tests/e2e/apporteurs-ui/outillage/worker-emails.ts)";
  } catch {
    return "Redis injoignable";
  } finally {
    connexion.disconnect();
  }
}

// ── Décor en base (scripts tsx) ─────────────────────────────────────────────────────────────────────────────
export function outil<T>(script: string, commande: string, arg: Record<string, unknown> = {}): T {
  const sortie = execFileSync(
    "npx",
    ["tsx", `tests/e2e/apporteurs-ui/outillage/${script}.ts`, commande, JSON.stringify(arg)],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  return JSON.parse(sortie.trim().split("\n").pop()!) as T;
}
export interface Apporteur {
  id: string;
  email: string;
  lien: string;
}
export interface Presentation {
  id: string;
  denomination: string;
  statut: string;
  code: string | null;
  regle: string | null;
  terme: string | null;
}
export const presentationDe = (apporteurId: string) =>
  outil<Presentation>("monde-emails", "presentation", { apporteurId });
export const journalDe = (adresse: string) =>
  outil<{ template: string; status: string; error: string | null }[]>("monde-emails", "journal", {
    adresse,
  });

export function nouvelApporteur(court: string, prenom = "Éléonore"): Apporteur {
  const a = outil<Apporteur>("monde", "apporteur", { court, version: "2.8" });
  outil("monde-emails", "prenommer", { apporteurId: a.id, prenom });
  return a;
}

// ── Contrôles des écrans ────────────────────────────────────────────────────────────────────────────────────
export const erreursNavigateur: string[] = [];
export function surveiller(page: Page): void {
  page.on("console", (m) => {
    // Apporteurs fictifs sans photo : la vignette répond 404, ce n'est pas une erreur de la page.
    if (m.location().url.endsWith("/photo/vignette")) return;
    if (m.type() === "error") erreursNavigateur.push(`${page.url()} : ${m.text()}`);
  });
  page.on("pageerror", (e) => erreursNavigateur.push(`${page.url()} : ${e.message}`));
}

/** Capture et absence de débordement à 1280, 375 puis 360 px. */
export async function verifierEcran(page: Page, nom: string): Promise<void> {
  for (const largeur of [1280, 375, 360]) {
    await page.setViewportSize({ width: largeur, height: largeur === 1280 ? 900 : 812 });
    const ecart = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect.soft(ecart, `${nom} à ${largeur} px : débordement`).toBeLessThanOrEqual(0);
    await capture(page, `33-${nom}-${largeur}`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

export const normaliser = (t: string): string => t.replace(/[\s\u00a0\u202f]+/g, " ").trim();

/** Lit un e-mail reçu : texte complet écrit dans les captures, contrôlé, et rendu HTML à 1280, 375 et 360 px. */
export async function verifierEmail(page: Page, m: Message, nom: string): Promise<string> {
  writeFileSync(join(CAPTURES, `33-${nom}.txt`), `Objet : ${m.objet}\n\n${m.texte}\n`, "utf8");
  const vue = await page.context().browser()!.newPage();
  try {
    // Rendu hors ligne : rien n'est chargé hors du serveur local.
    await vue.route("**/*", (r) =>
      ["localhost", "127.0.0.1"].includes(new URL(r.request().url()).hostname)
        ? r.continue()
        : r.abort(),
    );
    await vue.setContent(m.html, { waitUntil: "load" });
    const visible = await vue.locator("body").innerText();
    for (const motif of INTERDITS) {
      for (const [ou, t] of [
        ["objet", m.objet],
        ["texte brut", m.texte],
        ["HTML affiché", visible],
      ] as const)
        expect.soft(t, `${nom} (${ou}) : ${motif}`).not.toMatch(motif);
    }
    await verifierEcran(vue, `${nom}-email`);
  } finally {
    await vue.close();
  }
  return normaliser(m.texte);
}

/** Le worker plafonne les envois à l'heure ; des campagnes rapprochées l'atteignent. Compteur local remis à zéro. */
export async function viderPlafondHoraire(): Promise<void> {
  const redis = new Redis(process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379");
  await redis.del("bull:emails:limiter");
  redis.disconnect();
}

/** Attend des messages nouveaux, puis laisse le temps à un doublon d'arriver : rend exactement les nouveaux. */
export async function nouveaux(
  adresse: string,
  connus: Set<string>,
  attendus: number,
): Promise<Message[]> {
  if (attendus > 0) {
    await expect
      .poll(async () => (await messagesPour(adresse)).filter((m) => !connus.has(m.id)).length, {
        timeout: 120_000,
        message: `${attendus} e-mail(s) attendu(s)`,
      })
      .toBeGreaterThanOrEqual(attendus);
  }
  await new Promise((r) => setTimeout(r, 8_000));
  const recus = (await messagesPour(adresse)).filter((m) => !connus.has(m.id));
  expect(recus.map((m) => m.objet)).toHaveLength(attendus);
  for (const m of recus) connus.add(m.id);
  return recus;
}

/** Marque comme connus les e-mails déjà arrivés (après un délai) et les rend. */
export async function viderBoite(adresse: string, connus: Set<string>): Promise<Message[]> {
  await new Promise((r) => setTimeout(r, 8_000));
  const recus = (await messagesPour(adresse)).filter((m) => !connus.has(m.id));
  for (const m of recus) connus.add(m.id);
  return recus;
}

/** Le lien personnel de l'espace écrit dans l'e-mail (version texte), ouvert en `http` sur le serveur local. */
export function lienEspace(texte: string, apporteurId: string): string {
  const l = new RegExp(
    `https?://localhost:\\d+/apporteur/dossier/${apporteurId}/[A-Za-z0-9_-]{43}[A-Za-z0-9_/#?=&-]*`,
  ).exec(texte);
  expect(l, "lien de l'espace dans l'e-mail").not.toBeNull();
  return l![0].replace(/^https:\/\/localhost/, "http://localhost");
}
