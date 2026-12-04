// A1 — Candidature PUBLIQUE (formulaire des carrières, CV, Turnstile avec clés d'essai publiques Cloudflare) et son accusé.
import { expect, test } from "@playwright/test";
import {
  attendreMail,
  CAPTURES_EMAILS,
  capturerMail,
  verifierMail,
  viderLimiteurs,
} from "./outillage/puits";
import { cookies } from "./outillage/parcours";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });
test.describe.configure({ timeout: 600_000 });

test("A1 candidature spontanée : formulaire public → accusé « candidature reçue » (CV, Turnstile d'essai)", async ({
  page,
  browser,
}) => {
  await viderLimiteurs();
  const email = `candidat.${Date.now()}@exemple.invalid`;
  await page.goto("/fr/carrieres/candidature-spontanee", { waitUntil: "domcontentloaded" });
  await cookies(page);
  await page.waitForLoadState("networkidle");
  await page
    .locator('[name="posteVise"]')
    .fill("Formateur IA (essai)")
    .catch(() => undefined);
  await page.locator('[name="firstName"]').fill("Camille");
  await page.locator('[name="lastName"]').fill("Essai");
  await page.locator('[name="email"]').fill(email);
  await page.locator('[name="phone"]').fill("0612345678");
  await page.locator('[name="city"]').fill("Lyon");
  const requis = page.locator("form [required]");
  for (let i = 0; i < (await requis.count()); i++) {
    const el = requis.nth(i);
    if (
      await el.inputValue().then(
        (v) => v === "",
        () => false,
      )
    ) {
      const tag = await el.evaluate((e) => e.tagName + ":" + (e.getAttribute("name") ?? ""));
      console.warn("CHAMP REQUIS VIDE", tag);
    }
  }
  await page.locator('input[name="cv"]').setInputFiles({
    name: "cv-fictif.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"),
  });
  await page.getByRole("checkbox").first().check();
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/a1-candidature-formulaire.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Envoyer ma candidature" }).click();
  await expect(page.getByText(/Candidature envoyée/)).toBeVisible({ timeout: 90_000 });
  await page.screenshot({ path: `${CAPTURES_EMAILS}/a1-candidature-envoyee.png`, fullPage: true });
  const m = await attendreMail(email, /candidature/i, 90_000);
  await verifierMail(m, { habillage: false });
  await capturerMail(browser, m, "a1-candidature-accuse");
});
