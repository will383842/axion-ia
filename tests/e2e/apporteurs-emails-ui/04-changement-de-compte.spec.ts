// E-MAILS DU CHANGEMENT DE COMPTE BANCAIRE, PAR L'ÉCRAN : demande dans l'espace → e-mail « à confirmer »
// (lien ouvert à l'écran), validation par la console → e-mail « compte changé », demande périmée →
// e-mail « expirée ». Worker local → puits SMTP. L'IBAN ne doit JAMAIS figurer en clair dans un e-mail.
import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { refuserCookies } from "../apporteurs-ui/outillage/aides";
import { apporteurMonde, monde } from "../apporteurs-ui/outillage/campagne";
import {
  attendreMail,
  mondeEmails,
  capturerMail,
  htmlDuMail,
  mailsDe,
  verifierMail,
  viderLimiteurs,
} from "./outillage/puits";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });
test.describe.configure({ timeout: 600_000 });
test.beforeEach(async () => {
  await viderLimiteurs();
});

const IBAN_NOUVEAU = "FR14 2004 1010 0505 0001 3M02 606";

function sql(requete: string): void {
  const url = process.env["DATABASE_URL"] ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/(e2e|test|bac)/i.test(url))
    throw new Error("base non locale : refus");
  // Les gardes SQL de la table interdisent de réécrire les dates : on les suspend le temps de la simulation (base LOCALE).
  const enveloppe = `ALTER TABLE apporteur_changements_iban DISABLE TRIGGER USER; ${requete}; ALTER TABLE apporteur_changements_iban ENABLE TRIGGER USER;`;
  execFileSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-c", enveloppe], { encoding: "utf8" });
}

async function demander(page: import("@playwright/test").Page, lien: string): Promise<void> {
  await page.context().clearCookies();
  await page.goto(lien, { waitUntil: "domcontentloaded" });
  await refuserCookies(page);
  await expect(async () => {
    if (!(await page.getByLabel("Votre nouvel IBAN").isVisible())) {
      await page.getByRole("button", { name: "Changer de compte" }).click({ timeout: 5_000 });
    }
    await expect(page.getByLabel("Votre nouvel IBAN")).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  await page.getByLabel("Votre nouvel IBAN").fill(IBAN_NOUVEAU);
  const img = await sharp({
    create: { width: 800, height: 500, channels: 3, background: { r: 230, g: 230, b: 235 } },
  })
    .png()
    .toBuffer();
  await page
    .getByLabel(/Le RIB de ce compte/)
    .setInputFiles({ name: "rib-fictif.png", mimeType: "image/png", buffer: img });
  await page.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByRole("heading", { name: "Regardez vos e-mails" })).toBeVisible({
    timeout: 90_000,
  });
}

test("4.1 demande de changement : e-mail « à confirmer » (lien lu à l'écran) puis validation → « compte changé » ; jamais d'IBAN en clair", async ({
  page,
  browser,
}) => {
  const ap = apporteurMonde("rib");
  mondeEmails("telephone", ap.email, ap.id);
  await demander(page, ap.lien);
  const aConfirmer = await attendreMail(ap.email, /./, 90_000);
  await verifierMail(aConfirmer, { habillage: true, sansPj: true });
  test.info().annotations.push({ type: "objet « à confirmer »", description: aConfirmer.objet });
  await capturerMail(browser, aConfirmer, "41-compte-a-confirmer");
  const html = (await htmlDuMail(aConfirmer.n)).replace(/&amp;/g, "&");
  const lienConfirmation = [
    ...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi),
  ].find((m) => /Je confirme/i.test(m[2]!))?.[1];
  expect(lienConfirmation, "lien de confirmation dans l'e-mail").toBeTruthy();
  const nu = (x: string): string => x.replace(/\s+/g, "");
  expect(html).not.toContain(nu(IBAN_NOUVEAU));
  // Confirmation PAR L'ÉCRAN : on ouvre le lien de l'e-mail.
  const local = new URL(lienConfirmation!);
  await page.goto(`${local.pathname}${local.search}`, { waitUntil: "domcontentloaded" });
  await page.screenshot({
    path: "tests/e2e/apporteurs-emails-ui/captures/41-compte-lien-ouvert.png",
    fullPage: true,
  });
  const bouton = page.getByRole("button", { name: "Oui, je confirme" });
  await expect(bouton).toBeVisible();
  await expect(async () => {
    await bouton.click();
    await expect(bouton).not.toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  await page.screenshot({
    path: "tests/e2e/apporteurs-emails-ui/captures/41-compte-confirme.png",
    fullPage: true,
  });
  // Le délai d'opposition de 72 h est avancé en base (horloge simulée), puis la console valide.
  sql(
    `UPDATE apporteur_changements_iban SET confirmee_at = now() - interval '80 hours', statut = 'confirmee' WHERE apporteur_id = '${ap.id}'`,
  );
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte`, {
    waitUntil: "domcontentloaded",
  });
  await page.screenshot({
    path: "tests/e2e/apporteurs-emails-ui/captures/42-console-liste-changements.png",
    fullPage: true,
  });
  await page.locator('a[href*="changements-de-compte/"]').first().click();
  await page.waitForURL(/changements-de-compte\/[0-9a-f-]{36}/);
  await page.getByRole("checkbox", { name: /Le compte est au nom de l'apporteur/ }).check();
  await page.getByRole("checkbox", { name: /L'IBAN du RIB est lisible/ }).check();
  await page.getByRole("checkbox", { name: /J'ai rappelé l'apporteur/ }).check();
  await page.getByLabel(/IBAN lu sur le RIB/).fill(IBAN_NOUVEAU);
  const avant = (await mailsDe(ap.email)).at(-1)!.n;
  await page.getByRole("button", { name: "Valider le changement" }).click();
  await expect(page.getByText("Décision enregistrée.")).toBeVisible({ timeout: 120_000 });
  const change = await attendreMail(ap.email, /./, 90_000, avant);
  await verifierMail(change, { habillage: true });
  expect(await htmlDuMail(change.n)).not.toContain(nu(IBAN_NOUVEAU));
  test.info().annotations.push({
    type: "objet « compte changé »",
    description: `${change.objet} — PJ : ${change.pj.map((p) => p.nom).join(", ") || "aucune"}`,
  });
  await capturerMail(browser, change, "42-compte-change");
});

test("4.2 demande NON confirmée sous 24 h : e-mail « demande expirée »", async ({
  page,
  browser,
}) => {
  const ap = apporteurMonde("ribexp");
  mondeEmails("telephone", ap.email, ap.id);
  await demander(page, ap.lien);
  await attendreMail(ap.email, /./, 90_000);
  sql(
    `UPDATE apporteur_changements_iban SET demandee_at = now() - interval '26 hours' WHERE apporteur_id = '${ap.id}'`,
  );
  const avant = (await mailsDe(ap.email)).at(-1)!.n;
  monde("passage-quotidien");
  const m = await attendreMail(ap.email, /./, 90_000, avant);
  await verifierMail(m, { habillage: true, sansPj: true });
  test.info().annotations.push({ type: "objet « expirée »", description: m.objet });
  await capturerMail(browser, m, "43-compte-expire");
});
