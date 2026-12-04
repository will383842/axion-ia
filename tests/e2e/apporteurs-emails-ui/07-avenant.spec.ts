// A2 — AVENANT, par l'écran : proposé (console) → relance J+14 (horloge simulée en base) → accepté (écran apporteur,
// deux cases) → acceptation enregistrée (console) avec ses TROIS pièces jointes vérifiées.
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { semer } from "../apporteurs-ui/outillage/aides";
import {
  attendreMail,
  CAPTURES_EMAILS,
  capturerMail,
  htmlDuMail,
  mondeEmails,
  octetsPj,
  verifierMail,
  viderLimiteurs,
} from "./outillage/puits";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });
test.describe.configure({ timeout: 900_000 });

test("A2 avenant : proposé → relancé → accepté à l'écran → enregistré (3 pièces jointes)", async ({
  page,
  browser,
}) => {
  await viderLimiteurs();
  const a = semer("avenant");
  await loginAsAdmin(page);
  const fiche = `/fr/${ADMIN_PREFIX}/apporteurs/${a.id}`;
  await page.goto(fiche, { waitUntil: "domcontentloaded" });
  await expect(async () => {
    await page.getByRole("button", { name: /Proposer l'avenant/ }).click();
    await expect(page.getByText(/Proposé le/).first()).toBeVisible({ timeout: 6000 });
  }).toPass({ timeout: 90_000 });
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/a2-avenant-propose-fiche.png`,
    fullPage: true,
  });
  const propose = await attendreMail(a.email, /mise à jour de votre contrat/i);
  await verifierMail(propose, { habillage: true });
  await capturerMail(browser, propose, "a2-avenant-propose");
  const html = (await htmlDuMail(propose.n)).replace(/&amp;/g, "&");
  const lienDossier = html.match(
    /\/apporteur\/dossier\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{43}(\/avenant)?/,
  )?.[0];
  test.info().annotations.push({ type: "lien dans l'e-mail", description: String(lienDossier) });
  expect(lienDossier, "le lien de l'avenant doit figurer dans l'e-mail").toBeTruthy();

  // Relance à J+14 : horloge simulée en base d'essai
  mondeEmails("reculer-avenant", a.email, undefined, { jours: 15 });
  await page.goto(fiche, { waitUntil: "domcontentloaded" });
  await expect(async () => {
    await page.getByRole("button", { name: "Relancer", exact: true }).click();
    await expect(page.getByText(/Relancé le/).first()).toBeVisible({ timeout: 6000 });
  }).toPass({ timeout: 90_000 });
  const relance = await attendreMail(a.email, /./, 90_000, propose.n);
  await verifierMail(relance, { habillage: true });
  await capturerMail(browser, relance, "a2b-avenant-relance");

  // L'apporteur accepte à l'écran
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await ctx.newPage();
  const url = lienDossier!.endsWith("/avenant") ? lienDossier! : `${lienDossier}/avenant`;
  await p2.goto(url, { waitUntil: "domcontentloaded" });
  await p2.waitForLoadState("networkidle");
  await p2.screenshot({
    path: `${CAPTURES_EMAILS}/a2-avenant-ecran-apporteur.png`,
    fullPage: true,
  });
  const cases = p2.locator('input[type="checkbox"]');
  await expect(cases.first()).toBeVisible({ timeout: 60_000 });
  for (let i = 0; i < (await cases.count()); i++) await cases.nth(i).check();
  await expect(async () => {
    await p2.getByRole("button", { name: "J'accepte" }).click();
    await expect(
      p2.locator("#avenant-accepte, [aria-labelledby=avenant-accepte]").first(),
    ).toBeVisible({ timeout: 8000 });
  }).toPass({ timeout: 90_000 });
  await p2.screenshot({ path: `${CAPTURES_EMAILS}/a2-avenant-accepte-ecran.png`, fullPage: true });
  await ctx.close();

  // La console enregistre
  await page.goto(fiche, { waitUntil: "domcontentloaded" });
  await expect(async () => {
    await page.getByRole("button", { name: "Enregistrer l'acceptation" }).click();
    await expect(page.getByText(/Date d'effet/).first()).toBeVisible({ timeout: 8000 });
  }).toPass({ timeout: 90_000 });
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/a2-avenant-enregistre-fiche.png`,
    fullPage: true,
  });
  const enregistre = await attendreMail(a.email, /./, 90_000, relance.n);
  test.info().annotations.push({
    type: "pièces jointes de l'acceptation",
    description: enregistre.pj.map((p) => `${p.nom} (${p.taille} o)`).join(" ; ") || "AUCUNE",
  });
  expect(enregistre.pj.length, "trois pièces jointes attendues").toBe(3);
  for (let k = 0; k < enregistre.pj.length; k++) {
    const o = await octetsPj(enregistre.n, k);
    expect(o.length).toBeGreaterThan(500);
    if (/\.pdf$/i.test(enregistre.pj[k]!.nom)) expect(o.subarray(0, 5).toString()).toBe("%PDF-");
  }
  console.warn("PJ AVENANT :: " + enregistre.pj.map((p) => `${p.nom} (${p.taille} o)`).join(" ; "));
  await verifierMail(enregistre, { habillage: true });
  await capturerMail(browser, enregistre, "a2c-avenant-enregistre");
});
