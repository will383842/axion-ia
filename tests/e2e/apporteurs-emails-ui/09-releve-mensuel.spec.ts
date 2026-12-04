// A4 — RELEVÉ MENSUEL : relevé préparé (base d'essai) → console « Envoyer les relevés à tout le monde » → e-mail
// avec son PDF, lu dans le puits. Période isolée (2026-09) pour n'écrire qu'à l'apporteur d'essai.
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { apporteurMonde, monde } from "../apporteurs-ui/outillage/campagne";
import {
  attendreMail,
  CAPTURES_EMAILS,
  capturerMail,
  verifierMail,
  viderLimiteurs,
} from "./outillage/puits";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });
test.describe.configure({ timeout: 600_000 });

test("A4 relevé mensuel : envoi depuis la console, e-mail + PDF", async ({ page, browser }) => {
  await viderLimiteurs();
  const ap = apporteurMonde("releve");
  const periode = "2026-09";
  const r = monde<{ numero: string }>("releve", { apporteurId: ap.id, periode });
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/releves/${periode}`, {
    waitUntil: "domcontentloaded",
  });
  await page.screenshot({ path: `${CAPTURES_EMAILS}/a4-releve-console.png`, fullPage: true });
  await page.waitForLoadState("networkidle");
  // Le relevé fictif est posé « à côté » du calcul : on le recalcule depuis la console, comme le ferait Williams.
  await page
    .locator("tr", { hasText: r.numero })
    .getByRole("button", { name: "Recalculer" })
    .click();
  await page.waitForTimeout(8000);
  console.warn(
    "RELEVE après recalcul :: " +
      (
        await page
          .locator("tr", { hasText: ap.id.slice(0, 0) })
          .first()
          .innerText()
          .catch(() => "")
      )
        .replace(/\s+/g, " ")
        .slice(0, 300),
  );
  await page.getByLabel(`Saisir ${periode} pour confirmer`).fill(periode);
  await page.getByRole("button", { name: "Envoyer les relevés à tout le monde" }).click();
  await page.waitForTimeout(6000);
  console.warn(
    "RELEVE retour console :: " +
      (await page.locator("main").innerText())
        .replace(/\s+/g, " ")
        .replace(/^.*?Déjà envoyés/, "Déjà envoyés")
        .slice(0, 500),
  );
  await expect(async () => {
    await expect(page.getByText(/Déjà envoyés : 1|sont partis/)).toBeVisible({ timeout: 15000 });
  }).toPass({ timeout: 90_000 });
  await page.screenshot({ path: `${CAPTURES_EMAILS}/a4-releve-apres-envoi.png`, fullPage: true });
  const m = await attendreMail(ap.email, /relev/i, 120_000);
  console.warn(
    `RELEVE :: « ${m.objet} » PJ=${m.pj.map((p) => `${p.nom} (${p.taille} o)`).join(" ; ")} numero=${r.numero}`,
  );
  await verifierMail(m, { habillage: true, pj: [/\.pdf$/i] });
  await capturerMail(browser, m, "a4-releve-mensuel");
});
