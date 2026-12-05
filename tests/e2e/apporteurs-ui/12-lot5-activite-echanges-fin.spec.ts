// Refonte console apporteurs, lot 5 — fiche : relevés, fin de vie, place dans le réseau.
// Clique les boutons NON destructifs et vérifie l'effet ; effacer / résilier / classer sont
// couverts en test de composant (jamais déclenchés en e2e).
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { capture, semer } from "./outillage/aides";
import { apporteurMonde, monde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });

test("L5.1 « Établir un relevé rectificatif » appelle l'action serveur et n'envoie rien", async ({
  page,
}) => {
  const a = apporteurMonde("lot5-rel");
  // « Établir un relevé rectificatif » n'existe que pour un relevé déjà remis (envoyé ou en échec).
  monde("releve", { apporteurId: a.id, periode: "2026-10", envoye: true });
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=activite`, {
    waitUntil: "domcontentloaded",
  });
  const bouton = page.getByRole("button", { name: "Établir un relevé rectificatif" }).first();
  await expect(bouton).toBeVisible();
  const requete = page.waitForRequest(
    (r) => r.method() === "POST" && r.headers()["next-action"] !== undefined,
  );
  // Le geste demande désormais une confirmation : la case est obligatoire.
  await page
    .getByLabel(/Je confirme : un nouveau relevé corrigé/)
    .first()
    .check();
  await bouton.click();
  await requete;
  await capture(page, "lot5-01-rectificatif");
});

test("L5.2 le bloc de fin de contrat est une zone sensible, champs en classes admin", async ({
  page,
}) => {
  const a = semer("lot5-fin");
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=fin`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator('[data-zone-sensible="resiliation"]')).toBeVisible();
  await page.getByText("Résilier le contrat").first().click();
  await expect(page.locator("#resiliation select.admin-select")).toHaveCount(2);
  await expect(page.locator("#resiliation textarea.admin-textarea")).toHaveCount(1);
  await capture(page, "lot5-02-zone-sensible");
});

test("L5.3 « Effacer le dossier » est un bouton danger, replié par défaut", async ({ page }) => {
  // Un dossier signé ne s'efface pas (« Effacement impossible ») : on sème un dossier en cours.
  const a = semer("lot5-retrait", "dossier_en_cours");
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=fin`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByText("Effacer le dossier").first().click();
  await expect(
    page.locator("button.admin-button-danger", { hasText: "Effacer le dossier" }),
  ).toBeVisible();
});
