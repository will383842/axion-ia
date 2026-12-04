// E-MAILS DU DOSSIER APPORTEUR, PAR L'ÉCRAN : ouverture du dossier (lien + contrat + documents), pièce
// refusée AVANT signature, signature (alerte interne), pièce refusée APRÈS signature, contresignature
// (contrat signé joint). Le worker local envoie vers le puits SMTP (aucun fournisseur réel).
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import {
  attendreMail,
  CAPTURES_EMAILS,
  capturerMail,
  htmlDuMail,
  mailsDe,
  verifierMail,
  viderLimiteurs,
  type MailCapture,
} from "./outillage/puits";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });
test.describe.configure({ timeout: 900_000 });

function sirenFictif(): string {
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
const IBAN = "FR76 3000 6000 0112 3456 7890 189";

function siretDe(siren: string): string {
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
async function png(): Promise<Buffer> {
  return sharp({
    create: { width: 800, height: 500, channels: 3, background: { r: 230, g: 230, b: 235 } },
  })
    .png()
    .toBuffer();
}
async function cookies(page: Page): Promise<void> {
  const b = page
    .getByRole("button", { name: /refuser|continuer sans accepter|tout refuser/i })
    .first();
  if (await b.isVisible({ timeout: 1500 }).catch(() => false))
    await b.click().catch(() => undefined);
}

interface Dossier {
  id: string;
  email: string;
  lien: string;
  mailLien: MailCapture;
}
let seq = 0;

/** Console : « Nouvel apporteur » → envoi du lien ; rend l'identifiant, l'e-mail du lien et le lien lu DANS l'e-mail. */
async function creerDossier(page: Page, court: string): Promise<Dossier> {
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
async function remplir(page: Page, d: Dossier, signer: boolean): Promise<void> {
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

async function fiche(page: Page, d: Dossier): Promise<void> {
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${d.id}`, { waitUntil: "domcontentloaded" });
}

/** Pièce « À retransmettre » (motif par défaut), puis « Demander les pièces » → aperçu → Envoyer. */
async function demanderPieces(page: Page, d: Dossier, nomPiece: RegExp): Promise<void> {
  await expect(async () => {
    await page.getByRole("button", { name: nomPiece }).first().click();
    await expect(page.getByText("Aucune pièce à demander pour l'instant.")).toHaveCount(0, {
      timeout: 5000,
    });
  }).toPass({ timeout: 90_000 });
  await page.getByRole("button", { name: /Demander les pièces|Renvoyer la demande/ }).click();
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/apercu-console-${d.id.slice(0, 6)}-demande-pieces.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Envoyer", exact: true }).last().click();
}

test("1.1 ouverture du dossier : e-mail du lien (contrat lu en ligne, aucune pièce jointe)", async ({
  page,
  browser,
}) => {
  const d = await creerDossier(page, "Alpha");
  await verifierMail(d.mailLien, {
    habillage: true,
    sansPj: true,
    contient: [/apporteur\/dossier\//, /personnel/i],
  });
  await capturerMail(browser, d.mailLien, "01-dossier-lien");
});

test("1.2 signature : alerte INTERNE « à vérifier » (pas d'habillage apporteur, rien à l'apporteur)", async ({
  page,
  browser,
}) => {
  const d = await creerDossier(page, "Bravo");
  const avant = (await mailsDe(d.email)).length;
  await remplir(page, d, true);
  const interne = await attendreMail("contact@axion-ia.com", /vérifier|dossier/i, 60_000);
  await verifierMail(interne, { interne: true });
  await capturerMail(browser, interne, "02-alerte-interne-dossier-a-verifier");
  // L'apporteur reçoit l'accusé « dossier bien reçu » AVEC son contrat signé (PDF non vide).
  const accuse = await attendreMail(d.email, /bien re\s?çu/i, 60_000, avant);
  await verifierMail(accuse, { habillage: true, pj: [/Contrat.*sign/i] });
  await capturerMail(browser, accuse, "02b-accuse-dossier-recu");
});

test("1.3 pièce refusée APRÈS signature : « pièces à renvoyer »", async ({ page, browser }) => {
  const d = await creerDossier(page, "Charlie");
  await remplir(page, d, true);
  await fiche(page, d);
  const avant = (await mailsDe(d.email)).at(-1)!.n;
  await demanderPieces(page, d, /Demander de renvoyer : Pièce d'identité/i);
  const m = await attendreMail(d.email, /./, 90_000, avant);
  await verifierMail(m, { habillage: true, sansPj: true, contient: [/identit/i, /personnel/i] });
  await capturerMail(browser, m, "03-pieces-a-renvoyer-apres-signature");
});

test("1.4 pièce refusée AVANT signature : « pièces à renvoyer »", async ({ page, browser }) => {
  const d = await creerDossier(page, "Delta");
  await remplir(page, d, false);
  await fiche(page, d);
  const avant = (await mailsDe(d.email)).at(-1)!.n;
  await page.waitForTimeout(4000);
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/04-fiche-avant-signature.png`,
    fullPage: true,
  });
  if ((await page.getByRole("button", { name: /Demander de renvoyer/ }).count()) === 0) {
    test.info().annotations.push({
      type: "constat",
      description:
        "AVANT signature la fiche ne propose aucun bouton « À retransmettre » : refus de pièce non réalisable par l'écran à ce stade (voir 04-fiche-avant-signature.png)",
    });
    return;
  }
  await demanderPieces(page, d, /Demander de renvoyer : Pièce d'identité/i);
  const m = await attendreMail(d.email, /./, 90_000, avant);
  await verifierMail(m, { habillage: true, sansPj: true, contient: [/identit/i] });
  await capturerMail(browser, m, "04-pieces-a-renvoyer-avant-signature");
});

test("1.5 « À compléter » puis « Non, définitif » : e-mails de décision", async ({
  page,
  browser,
}) => {
  const d = await creerDossier(page, "Echo");
  await remplir(page, d, true);
  await fiche(page, d);
  const avant = (await mailsDe(d.email)).at(-1)!.n;
  await page.getByLabel(/Note pour l'apporteur/).fill("Merci de préciser votre activité.");
  await expect(async () => {
    await page.getByRole("button", { name: "À compléter", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Envoyer la demande de complément" }),
    ).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 90_000 });
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/apercu-console-a-completer.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Envoyer la demande de complément" }).click();
  const m = await attendreMail(d.email, /./, 90_000, avant);
  await verifierMail(m, { habillage: true, sansPj: true, contient: [/Merci de préciser/] });
  await capturerMail(browser, m, "05-dossier-a-completer");
});

test("1.6 « Non, définitif » : e-mail de refus du dossier", async ({ page, browser }) => {
  const d = await creerDossier(page, "Foxtrot");
  await remplir(page, d, true);
  await fiche(page, d);
  const avant = (await mailsDe(d.email)).at(-1)!.n;
  await expect(async () => {
    await page.getByRole("button", { name: "Non, définitif" }).click();
    await expect(page.getByRole("button", { name: "Envoyer le refus" })).toBeVisible({
      timeout: 5000,
    });
  }).toPass({ timeout: 90_000 });
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/apercu-console-non-definitif.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Envoyer le refus" }).click();
  const m = await attendreMail(d.email, /./, 90_000, avant);
  await verifierMail(m, { habillage: true, sansPj: true });
  await capturerMail(browser, m, "06-dossier-refuse");
});

test("1.7 contresignature : contrat signé JOINT (PDF non vide), habillage commun", async ({
  page,
  browser,
}) => {
  const d = await creerDossier(page, "Golf");
  await remplir(page, d, true);
  await fiche(page, d);
  const avant = (await mailsDe(d.email)).at(-1)!.n;
  const conformes = page.getByRole("button", { name: /^Marquer conforme/ });
  await expect(conformes).toHaveCount(2, { timeout: 60_000 });
  for (let i = 0; i < 2; i++) {
    await conformes.nth(i).click();
    await expect(page.getByText("Pièce conforme.")).toHaveCount(i + 1, { timeout: 60_000 });
  }
  await expect(async () => {
    await page.getByRole("button", { name: "Oui, contresigner" }).click();
    await expect(
      page.getByRole("button", { name: "Contresigner et envoyer le contrat" }),
    ).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 90_000 });
  const verifie = page.getByLabel(/J'ai vérifié : cette personne a bien le droit/);
  if (await verifie.isVisible().catch(() => false)) await verifie.check();
  await page.getByRole("button", { name: "Contresigner et envoyer le contrat" }).click();
  await expect(page.getByText("Contrat contresigné et envoyé.")).toBeVisible({ timeout: 120_000 });
  const m = await attendreMail(d.email, /./, 120_000, avant);
  await verifierMail(m, { habillage: true, pj: [/contrat/i] });
  await capturerMail(browser, m, "07-contrat-contresigne");
});
