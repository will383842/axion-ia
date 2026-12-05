// Lot 9 (refonte console apporteurs) : pages comptes bancaires, registre, modèles d'e-mails.
// Bac à sable seulement. Vérifie le h1, le retour « ← Comptes bancaires » et l'absence d'IBAN entier.
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";

test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });
// Ouvre une session admin (Argon2id, quatre workers) : le défaut de 30 s ne suffit pas.
test.describe.configure({ timeout: 300_000 });

const base = `/fr/${ADMIN_PREFIX}/apporteurs`;

test.describe("@apporteur lot 9 — comptes bancaires, registre, modèles", () => {
  test("liste des comptes bancaires → reprise des empreintes, avec retour", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto(`${base}/changements-de-compte`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Changements de compte");
    await page.getByRole("link", { name: "Reprise des empreintes IBAN" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Reprise des empreintes");
    await page.getByRole("link", { name: "← Comptes bancaires" }).click();
    await expect(page).toHaveURL(/changements-de-compte$/);
    expect(await page.locator("main").innerText()).not.toMatch(/FR\d{2}\s?\d{4}\s?\d{4}/);
  });

  test("demande inconnue : 404", async ({ page }) => {
    await loginAsAdmin(page);
    // Le dossier `apporteurs/` porte un `loading.tsx` (lot 0) : la réponse est diffusée en flux, le
    // statut 200 part avant `notFound()` — qui ne remplace que la suite du flux. Le statut HTTP n'est
    // donc pas observable ; on exige le contenu « Page introuvable » ET l'absence de la fiche.
    await page.goto(`${base}/changements-de-compte/00000000-0000-4000-8000-000000000000`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByText("Page introuvable")).toBeVisible();
    await expect(page.getByText("Changement de compte bancaire")).toHaveCount(0);
  });

  test("registre et modèles s'ouvrent", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto(`${base}/registre`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Contrôle du registre");
    await page.goto(`${base}/modeles-emails`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "Enregistrer" }).first()).toBeVisible();
  });
});
