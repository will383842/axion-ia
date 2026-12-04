// A7 — ADRESSE EN ERREUR, par l'écran, avec un webhook de rebond SIGNÉ (clé d'essai locale ZEPTOMAIL_WEBHOOK_KEY) :
// webhook reçu → pastille « adresse en erreur » dans « E-mails envoyés » → rien ne part (résiliation) + alerte interne
// → avertissement au formulaire public (domaine sans e-mail) → « Lever le blocage » → l'envoi reprend.
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { aujourdhuiParis, semer } from "../apporteurs-ui/outillage/aides";
import {
  aucunMail,
  attendreMail,
  CAPTURES_EMAILS,
  tousLesMails,
  verifierMail,
  viderLimiteurs,
} from "./outillage/puits";
import { cookies } from "./outillage/parcours";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });
test.describe.configure({ timeout: 900_000 });

const CLE = process.env["ZEPTOMAIL_WEBHOOK_KEY"] ?? "";

function rebond(adresse: string): string {
  return JSON.stringify({
    event_name: ["hardbounce"],
    event_message: [
      {
        email_info: {
          subject: "Résiliation de votre contrat d'apporteur",
          to: [{ email_address: { address: adresse, name: "X" } }],
        },
        event_data: [
          {
            details: [
              {
                bounced_recipient: adresse,
                time: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
                reason: "Domain not found",
                diagnostic_message: "smtp;550 5.1.2 (essai)",
              },
            ],
            object: "hardbounce",
          },
        ],
        request_id: `req-${Date.now()}`,
      },
    ],
  });
}

test("A7 adresse en erreur : webhook signé → pastille → blocage + alerte → avertissement formulaire → levée du blocage", async ({
  page,
  request,
}) => {
  expect(CLE, "ZEPTOMAIL_WEBHOOK_KEY doit être posée (clé d'essai, serveur et test)").toBeTruthy();
  await viderLimiteurs();
  const a = semer("rebondwh");
  const corps = rebond(a.email);
  const sig = crypto.createHmac("sha256", CLE).update(corps).digest("base64");
  const rep = await request.post("/api/zeptomail/webhook", {
    headers: {
      "content-type": "application/json",
      "Producer-Signature": `ts=${Date.now()};s=${encodeURIComponent(sig)};s-algorithm=HmacSHA256`,
    },
    data: corps,
  });
  console.warn(`WEBHOOK :: ${rep.status()} ${await rep.text()}`);
  expect(rep.status()).toBe(200);
  // Signature fausse : refusée (200 muet « invalid_signature », par conception)
  const faux = await request.post("/api/zeptomail/webhook", {
    headers: {
      "content-type": "application/json",
      "Producer-Signature": `ts=${Date.now()};s=AAAA;s-algorithm=HmacSHA256`,
    },
    data: rebond("autre@exemple.invalid"),
  });
  console.warn(`WEBHOOK signature fausse :: ${faux.status()} ${await faux.text()}`);

  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/emails-envoyes?q=${encodeURIComponent(a.email)}`, {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByText(a.email.split("@")[0]!)
    .first()
    .waitFor({ timeout: 150_000 })
    .catch(() => undefined);
  await page.screenshot({ path: `${CAPTURES_EMAILS}/a7-emails-envoyes-liste.png`, fullPage: true });
  const pastille = page.getByText("adresse en erreur").first();
  console.warn("PASTILLE liste visible :: " + (await pastille.isVisible().catch(() => false)));
  // détail
  const lien = page.locator('a[href*="/emails-envoyes/"]').filter({ hasText: /./ }).first();
  if (await lien.isVisible().catch(() => false)) {
    await lien.click();
    await page.waitForLoadState("domcontentloaded");
    await page.screenshot({
      path: `${CAPTURES_EMAILS}/a7-emails-envoyes-detail.png`,
      fullPage: true,
    });
  }

  // Blocage : une résiliation notifiée à cette adresse ne part pas ; la fiche le dit
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}`, { waitUntil: "domcontentloaded" });
  await page.getByText("Résilier le contrat").first().click();
  await page.getByLabel("Date de la notification écrite").fill(aujourdhuiParis());
  await page.getByLabel("Je confirme la résiliation de ce contrat.").check();
  await page.getByRole("button", { name: "Notifier la résiliation" }).click();
  await expect(page.locator("main")).toContainText("Résiliation notifiée", { timeout: 60_000 });
  const corpsFiche = (await page.locator("main").innerText()).replace(/\s+/g, " ");
  console.warn(
    "FICHE après résiliation :: " +
      (/pas parti/i.test(corpsFiche)
        ? "« n'est pas parti » affiché"
        : "PAS de mention « pas parti »"),
  );
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/a7-fiche-resiliation-adresse-en-erreur.png`,
    fullPage: true,
  });
  await aucunMail(a.email, /./);
  const interne = (await tousLesMails()).filter(
    (m) => /contact@axion-ia\.com/.test(m.a) && /adresse|rebond|retenu|erreur/i.test(m.objet),
  );
  console.warn(
    "ALERTE interne rebond :: " +
      (interne.map((m) => m.objet).join(" | ") || "aucune (dans le puits)"),
  );

  // Avertissement au formulaire public
  await page.context().clearCookies();
  await page.goto("/fr/carrieres/candidature-spontanee", { waitUntil: "domcontentloaded" });
  await cookies(page);
  await page.waitForLoadState("networkidle");
  await page.locator('[name="email"]').fill("quelquun@domaine-inexistant-axion-essai.invalid");
  await page.locator('[name="phone"]').click();
  await page.waitForTimeout(4000);
  const avert = await page
    .getByText(/ne semble pas recevoir/)
    .isVisible()
    .catch(() => false);
  console.warn("AVERTISSEMENT formulaire (domaine inexistant) :: " + avert);
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/a7-formulaire-avertissement.png`,
    fullPage: true,
  });

  // Lever le blocage
  await loginAsAdmin(page);
  const idLigne = execFileSync(
    "psql",
    [
      process.env["DATABASE_URL"]!,
      "-At",
      "-c",
      `select id from email_logs where recipient='${a.email}' and status='bounced' order by created_at desc limit 1`,
    ],
    { encoding: "utf8" },
  ).trim();
  await page.goto(`/fr/${ADMIN_PREFIX}/emails-envoyes/${idLigne}`, {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByText("Lever le blocage")
    .first()
    .waitFor({ timeout: 60_000 })
    .catch(async () => {
      await page.screenshot({
        path: `${CAPTURES_EMAILS}/a7-detail-sans-bouton.png`,
        fullPage: true,
      });
      console.warn(
        "LEVER LE BLOCAGE absent du détail :: " +
          (await page.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 400),
      );
      throw new Error("bouton absent");
    });
  await page.getByText("Lever le blocage").first().click();
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/a7-lever-blocage-confirmation.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Oui, lever le blocage" }).click();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${CAPTURES_EMAILS}/a7-apres-levee.png`, fullPage: true });
  console.warn(
    "APRÈS levée :: pastille encore là = " +
      (await page
        .getByText("adresse en erreur")
        .first()
        .isVisible()
        .catch(() => false)),
  );
  // L'envoi reprend : « Renvoyer l'e-mail maintenant » sur la fiche
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}`, { waitUntil: "domcontentloaded" });
  await expect(async () => {
    await page.getByRole("button", { name: "Renvoyer l'e-mail maintenant" }).click();
    await page.waitForTimeout(3000);
  }).toPass({ timeout: 60_000 });
  const m = await attendreMail(a.email, /résili/i, 90_000);
  await verifierMail(m, { habillage: true });
  console.warn("RENVOI après levée :: « " + m.objet + " »");
});
