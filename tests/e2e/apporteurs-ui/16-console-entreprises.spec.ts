// Lot 7 de la refonte de la console des apporteurs — entreprises présentées, file d'attente,
// annulations. Bac à sable seulement. On clique chaque bouton NON destructif et on vérifie l'effet ;
// les boutons qui engagent (confirmer, étendre, répondre…) sont couverts en composant
// (`actions-reliees.spec.tsx`), jamais déclenchés ici.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { refuserCookies, siretDe } from "./outillage/aides";

/** SIREN fictif valide (clé de Luhn), unique par exécution : évite que deux specs en parallèle se partagent la même entreprise. */
function sirenUniqueDeLExecution(): string {
  const graine = `${Date.now() % 10_000_000}${Math.floor(Math.random() * 10)}`
    .slice(-8)
    .padStart(8, "0");
  const somme = [...graine].reverse().reduce((s, c, i) => {
    let d = Number(c);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    return s + d;
  }, 0);
  return `${graine}${(10 - (somme % 10)) % 10}`;
}

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

const BASE = `/fr/${ADMIN_PREFIX}/apporteurs/entreprises`;

test.describe.serial("@apporteur parcours 16 — console des entreprises présentées", () => {
  test("16.1 les onglets changent de liste (À traiter, Protégées, Toutes)", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await refuserCookies(page);
    await expect(page.getByRole("heading", { name: "Entreprises présentées" })).toBeVisible();
    for (const [nom, valeur] of [
      ["Protégées", "protegees"],
      ["Toutes", "toutes"],
      ["À traiter", "a-traiter"],
    ] as const) {
      // Par l'adresse, pas par le nom : la barre latérale porte aussi un lien « À traiter »
      // (`/contacts/a-traiter`) qui précède l'onglet dans le DOM. L'onglet est le lien dont
      // l'adresse porte `?onglet=<valeur>` et dont le nom est celui de l'onglet.
      await page
        .locator(`a[href*="/apporteurs/entreprises?onglet=${valeur}"]`)
        .filter({ hasText: nom })
        .first()
        .click();
      await expect(page).toHaveURL(new RegExp(`onglet=${valeur}`));
    }
  });

  test("16.2 « File d'attente » et « Annulations » sont atteignables, avec retour", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: "File d'attente" }).first().click();
    await expect(page).toHaveURL(/entreprises\/file-attente/);
    await expect(page.getByRole("heading", { name: /File d'attente/ }).first()).toBeVisible();
    await page.getByRole("link", { name: "← Entreprises présentées" }).click();
    await expect(page).toHaveURL(/\/apporteurs\/entreprises(\?|$)/);
    await page.getByRole("link", { name: "Annulations" }).first().click();
    await expect(page).toHaveURL(/entreprises\/annulations/);
    await expect(page.getByRole("heading", { name: /annulés à qualifier/ }).first()).toBeVisible();
    await page.getByRole("link", { name: "← Entreprises présentées" }).click();
    await expect(page).toHaveURL(/\/apporteurs\/entreprises(\?|$)/);
  });

  test("16.3 « Rattraper une déclaration » ouvre le formulaire, « Vérifier » appelle la vérification du SIRET", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await expect(page.getByLabel("SIRET de l'établissement visité")).toHaveCount(0);
    await page.getByRole("link", { name: "Rattraper une déclaration" }).click();
    await expect(page).toHaveURL(/rattrapage=1/);
    await page
      .getByLabel(/SIRET de l'établissement visité/)
      .fill(siretDe(sirenUniqueDeLExecution()));
    const requete = page.waitForRequest(
      (r) => r.method() === "POST" && r.headers()["next-action"] !== undefined,
    );
    await page.getByRole("button", { name: "Vérifier" }).click();
    await requete;
    await page.getByRole("link", { name: "Fermer le rattrapage" }).click();
    await expect(page).not.toHaveURL(/rattrapage=1/);
  });
});
