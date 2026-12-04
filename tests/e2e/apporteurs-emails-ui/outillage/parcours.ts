// Parcours partagés (copiés de 01-dossier-contrat.spec.ts : un fichier .spec ne peut pas être importé par un autre).
import { expect, type Page } from "@playwright/test";
import sharp from "sharp";
import { ADMIN_PREFIX, loginAsAdmin } from "../../fixtures/admin-auth";
import { attendreMail, htmlDuMail, viderLimiteurs, type MailCapture } from "./puits";

export function sirenFictif(): string {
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
  for (;;) {
    const c = String(900_000_000 + Math.floor(Math.random() * 99_999_999));
    if (luhn(c)) return c;
  }
}
export const IBAN = "FR76 3000 6000 0112 3456 7890 189";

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
  throw new Error("siret");
}
export async function png(): Promise<Buffer> {
  return sharp({
    create: { width: 800, height: 500, channels: 3, background: { r: 230, g: 230, b: 235 } },
  })
    .png()
    .toBuffer();
}
export async function cookies(page: Page): Promise<void> {
  const b = page
    .getByRole("button", { name: /refuser|continuer sans accepter|tout refuser/i })
    .first();
  if (await b.isVisible({ timeout: 1500 }).catch(() => false))
    await b.click().catch(() => undefined);
}

export interface Dossier {
  id: string;
  email: string;
  lien: string;
  mailLien: MailCapture;
}
let seq = 0;

/** Console : « Nouvel apporteur » → envoi du lien ; rend l'identifiant, l'e-mail du lien et le lien lu DANS l'e-mail. */
export async function creerDossier(page: Page, court: string): Promise<Dossier> {
  const email = `${court}.${Date.now()}${seq++}@exemple.invalid`;
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs`, { waitUntil: "domcontentloaded" });
  await expect(async () => {
    await page.getByRole("button", { name: "Nouvel apporteur" }).click();
    await expect(page.getByLabel("Prénom", { exact: true })).toBeVisible({ timeout: 4000 });
  }).toPass({ timeout: 60_000 });
  await page.getByLabel("Prénom", { exact: true }).fill("Léa");
  await page.getByLabel("Nom", { exact: true }).fill(court);
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByRole("button", { name: /Ouvrir son dossier/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Dossier ouvert" })).toBeVisible();
  await page.getByRole("button", { name: /Envoyer le (lien|contrat et les documents)/ }).click();
  await page.waitForURL(/\/apporteurs\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  const id = page.url().match(/apporteurs\/([0-9a-f-]{36})/)![1]!;
  const m = await attendreMail(email, /./);
  const html = (await htmlDuMail(m.n)).replace(/&amp;/g, "&");
  const lien = html.match(/\/apporteur\/dossier\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{43}/)![0];
  return { id, email, lien, mailLien: m };
}

/** Dossier en ligne jusqu'aux pièces déposées (et au-delà : signature si `signer`). */
export async function remplir(page: Page, d: Dossier, signer: boolean): Promise<void> {
  await viderLimiteurs();
  await page.context().clearCookies();
  await page.goto(d.lien, { waitUntil: "domcontentloaded" });
  await cookies(page);
  await page.getByLabel("Téléphone").fill("0612345678");
  // Le serveur de dev hydrate à froid : on rejoue le clic tant que l'étape suivante n'est pas affichée.
  await expect(async () => {
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page.getByRole("heading", { name: "Votre activité" })).toBeVisible({
      timeout: 4000,
    });
  }).toPass({ timeout: 60_000 });
  await page.getByLabel("Numéro SIRET").fill(siretDe(sirenFictif()));
  await page.getByRole("button", { name: "Rechercher" }).click();
  await expect(page.getByText("✓", { exact: false }).first()).toBeVisible();
  await page.getByLabel("Votre statut").selectOption("micro_entrepreneur");
  await page.getByLabel("Non (franchise)").check();
  await page.getByLabel(/^IBAN/).fill(IBAN);
  await page.getByRole("button", { name: "Continuer" }).click();
  const img = await png();
  await page
    .getByLabel(/Pièce d'identité : (prendre une photo ou )?choisir un fichier/i)
    .setInputFiles({ name: "identite-fictive.png", mimeType: "image/png", buffer: img });
  await expect(page.getByText(/identite-fictive\.png/).first()).toBeVisible();
  await page
    .getByLabel(/RIB : (prendre une photo ou )?choisir un fichier/i)
    .setInputFiles({ name: "rib-fictif.png", mimeType: "image/png", buffer: img });
  await expect(page.getByText(/rib-fictif\.png/).first()).toBeVisible();
  if (!signer) return;
  await page.getByRole("button", { name: "Continuer" }).click();
  const cases = page.locator('input[type="checkbox"]');
  for (let i = 0; i < (await cases.count()); i++) await cases.nth(i).check();
  await page.getByRole("button", { name: "Signer mon contrat" }).click();
  await expect(page.getByRole("heading", { name: /c'est signé|Dossier reçu/ })).toBeVisible({
    timeout: 120_000,
  });
}
