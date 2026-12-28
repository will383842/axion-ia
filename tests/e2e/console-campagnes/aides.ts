// Fixtures communes : connexion par rôle, surveillance du navigateur, captures hors dépôt.
import { appendFileSync, existsSync, mkdirSync } from "node:fs";

import { expect, test as base, type Page } from "@playwright/test";

import { loginAsAdmin } from "../fixtures/admin-auth";
import { courriel, MOT_DE_PASSE, redis, semerComptes, type Role } from "./monde";

export const CAPTURES = process.env["CAPTURES_DIR"] ?? "/tmp/campagnes-captures";
export const PREFIXE = process.env["ADMIN_URL_PREFIX"] ?? "admin-dev-x7k2n9";
export const C = `/fr/${PREFIXE}/contenus`;
export const ANCIEN = `/fr/${PREFIXE}/content-gen`;
export const LISTE = `${C}/campagnes`;

/** Le bac à sable n'est armé que par la variable ; sinon le fichier entier se saute. */
export const sauterHorsBac = () =>
  base.skip(process.env["CAMPAGNES_BAC_A_SABLE"] !== "1", "CAMPAGNES_BAC_A_SABLE=1 requis");

export const test = base.extend<{ surveillance: string[] }>({
  surveillance: [
    async ({ page }, use, info) => {
      const vus: string[] = [];
      page.on("console", (m) => {
        if (m.type() === "error") vus.push(`console: ${m.text().slice(0, 3000)}`);
      });
      page.on("pageerror", (e) => vus.push(`pageerror: ${e.message.slice(0, 400)}`));
      page.on("response", (r) => {
        if (r.status() >= 500) vus.push(`HTTP ${r.status()} ${new URL(r.url()).pathname}`);
      });
      await use(vus);
      mkdirSync(CAPTURES, { recursive: true });
      for (const v of vus) {
        appendFileSync(
          `${CAPTURES}/incidents.jsonl`,
          `${JSON.stringify({ projet: info.project.name, essai: info.title, v })}\n`,
        );
      }
    },
    { auto: true },
  ],
});
export { expect };

const sessions = new Map<Role, Awaited<ReturnType<ReturnType<Page["context"]>["cookies"]>>>();

export async function connecter(page: Page, role: Role = "super_admin"): Promise<void> {
  const cookies = sessions.get(role);
  await page.context().clearCookies();
  if (cookies) {
    await page.context().addCookies(cookies);
    return;
  }
  await semerComptes();
  await loginAsAdmin(page, {
    email: courriel(role),
    password: MOT_DE_PASSE,
    sansCachePartage: true,
  });
  sessions.set(role, await page.context().cookies());
}

/** Lève la limite de débit des écritures (les essais enchaînent les gestes). */
export async function viderLimites(): Promise<void> {
  const cles = (await redis.keys("*")).filter((k) => !k.startsWith("bull:"));
  if (cles.length) await redis.del(...cles);
}

export async function capture(page: Page, nom: string): Promise<void> {
  const dossier = `${CAPTURES}/${base.info().project.name}`;
  if (!existsSync(dossier)) mkdirSync(dossier, { recursive: true });
  await page.screenshot({ path: `${dossier}/${nom}.png`, fullPage: true });
}

/** Largeur en trop (px) par rapport à la fenêtre : 0 = aucun défilement horizontal de la page. */
export const debordement = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export const carte = (page: Page, nom: string) =>
  page
    .locator("li.cc-carte")
    .filter({ has: page.getByRole("heading", { name: nom, exact: true }) });

export const bloc = (page: Page) => page.locator("section#lancer");
export const alertes = async (page: Page) =>
  (await page.locator("[role=alert],[role=status]").allInnerTexts())
    .map((t) => t.replace(/\s+/g, " ").trim())
    .filter(Boolean);

/** Note une observation (lue ensuite pour le rapport), sans faire échouer l'essai. */
export function noter(cle: string, valeur: unknown): void {
  mkdirSync(CAPTURES, { recursive: true });
  appendFileSync(
    `${CAPTURES}/observations.jsonl`,
    `${JSON.stringify({ projet: base.info().project.name, cle, valeur })}\n`,
  );
}

/** Attend la fin du chargement : saisir avant l'hydratation laisse React remettre la valeur d'origine. */
export async function pageStable(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(2000);
}
