// E-MAILS DU CHANGEMENT DE COMPTE BANCAIRE, PAR L'ÉCRAN : demande dans l'espace → e-mail « à confirmer »
// (lien ouvert à l'écran), validation par la console → e-mail « compte changé », demande périmée →
// e-mail « expirée ». Worker local → puits SMTP. L'IBAN ne doit JAMAIS figurer en clair dans un e-mail.
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { refuserCookies } from "../apporteurs-ui/outillage/aides";
import { apporteurMonde } from "../apporteurs-ui/outillage/campagne";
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

test("A5a compte bancaire REFUSÉ par la console : e-mail « demande refusée » avec le motif", async ({
  page,
  browser,
}) => {
  const ap = apporteurMonde("ribrefus");
  mondeEmails("telephone", ap.email, ap.id);
  await demander(page, ap.lien);
  const aConfirmer = await attendreMail(ap.email, /./, 90_000);
  const html = (await htmlDuMail(aConfirmer.n)).replace(/&amp;/g, "&");
  const lien = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].find((m) =>
    /Je confirme/i.test(m[2]!),
  )?.[1];
  const local = new URL(lien!);
  await page.goto(`${local.pathname}${local.search}`, { waitUntil: "domcontentloaded" });
  const bouton = page.getByRole("button", { name: "Oui, je confirme" });
  await expect(async () => {
    await bouton.click();
    await expect(bouton).not.toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 60_000 });
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte`, {
    waitUntil: "domcontentloaded",
  });
  await page.locator('a[href*="changements-de-compte/"]').first().click();
  await page.waitForURL(/changements-de-compte\/[0-9a-f-]{36}/);
  await page
    .getByLabel(/Motif \(envoyé à l'apporteur\)/)
    .fill("Le RIB n'est pas au nom de l'apporteur (essai).");
  const avant = (await mailsDe(ap.email)).at(-1)!.n;
  await page.getByRole("button", { name: "Refuser la demande" }).click();
  await page.waitForTimeout(4000);
  await page.screenshot({
    path: "tests/e2e/apporteurs-emails-ui/captures/a5a-compte-refuse-console.png",
    fullPage: true,
  });
  const m = await attendreMail(ap.email, /./, 90_000, avant);
  console.warn(`COMPTE REFUSE :: « ${m.objet} »`);
  await verifierMail(m, { habillage: true, sansPj: true, contient: [/pas au nom/i] });
  await capturerMail(browser, m, "a5a-compte-refuse");
});

test("A5b compte bancaire BLOQUÉ par l'apporteur (« je n'ai rien demandé ») : e-mail, état de la demande", async ({
  page,
  browser,
}) => {
  const ap = apporteurMonde("ribbloque");
  mondeEmails("telephone", ap.email, ap.id);
  await demander(page, ap.lien);
  const aConfirmer = await attendreMail(ap.email, /./, 90_000);
  const html = (await htmlDuMail(aConfirmer.n)).replace(/&amp;/g, "&");
  const liens = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map(
    (m) => `${m[2]!.replace(/<[^>]+>/g, "").trim()} -> ${m[1]}`,
  );
  console.warn("COMPTE liens de l'e-mail :: " + liens.join(" | "));
  const lien = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].find((m) =>
    /rien demandé|bloqu|pas moi/i.test(m[2]!),
  )?.[1];
  expect(lien, "lien « bloquer » dans l'e-mail").toBeTruthy();
  const local = new URL(lien!);
  const avant = (await mailsDe(ap.email)).at(-1)!.n;
  await page.goto(`${local.pathname}${local.search}`, { waitUntil: "domcontentloaded" });
  await page.screenshot({
    path: "tests/e2e/apporteurs-emails-ui/captures/a5b-compte-bloquer-lien.png",
    fullPage: true,
  });
  const bouton = page.getByRole("button", { name: "Je n'ai rien demandé : bloquer" });
  await expect(async () => {
    await bouton.click();
    await expect(bouton).not.toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  await page.screenshot({
    path: "tests/e2e/apporteurs-emails-ui/captures/a5b-compte-bloque-ecran.png",
    fullPage: true,
  });
  const m = await attendreMail(ap.email, /./, 90_000, avant);
  console.warn(`COMPTE BLOQUE :: « ${m.objet} »`);
  await verifierMail(m, { habillage: true, sansPj: true });
  await capturerMail(browser, m, "a5b-compte-bloque");
  const interne = await attendreMail("contact@axion-ia.com", /compte|IBAN|bancaire/i, 60_000).catch(
    (e: Error) => e.message.slice(0, 200),
  );
  console.warn(
    "COMPTE BLOQUE alerte interne :: " + (typeof interne === "string" ? interne : interne.objet),
  );
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte`, {
    waitUntil: "domcontentloaded",
  });
  await page.screenshot({
    path: "tests/e2e/apporteurs-emails-ui/captures/a5b-compte-bloque-console.png",
    fullPage: true,
  });
});
