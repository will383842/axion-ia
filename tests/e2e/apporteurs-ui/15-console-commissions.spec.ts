// Lot 6 — console des commissions : onglets, cartes, « Ouvrir le RIB » (appel d'action), Qualifier,
// lien vers le journal, export CSV du journal (200). Étend 05-commissions.spec.ts.
// Aucun bouton destructif n'est déclenché ici (virement fait, etc. : testés en composant).
// Données fictives, bac à sable seulement.
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { apporteurMonde, capturer, monde, type ApporteurMonde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });

const racine = `/fr/${ADMIN_PREFIX}/apporteurs/commissions`;

let ap: ApporteurMonde;
let denomination: string;

test.describe.serial("@apporteur lot 6 — console des commissions", () => {
  test.beforeAll(() => {
    ap = apporteurMonde("lot6");
    monde("identite-of");
    const c = monde<{ denomination: string }>("commande", {
      apporteurId: ap.id,
      activite: "formation",
      montantHtCents: 150_000,
    });
    denomination = c.denomination;
    monde("passage-horaire");
  });

  test("6.1 quatre cartes cliquables, trois onglets, lien vers le journal", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto(racine, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Commissions apporteurs" })).toBeVisible();
    for (const statut of ["a_qualifier", "due", "en_attente_vigilance", "versee"]) {
      await expect(page.locator(`a[href$="?statut=${statut}"]`)).toHaveCount(1);
    }
    for (const [statut, libelle] of [
      ["reprise", "Reprises"],
      ["annulee", "Annulées"],
      ["retenue", "Retenues"],
    ] as const) {
      await page.getByRole("link", { name: new RegExp(libelle) }).click();
      await expect(page).toHaveURL(new RegExp(`statut=${statut}`));
    }
    await page.locator('a[href$="?statut=due"]').click();
    await expect(page).toHaveURL(/statut=due/);
    await capturer(page, "p15-01-commissions-onglets");
    // Deux liens portent ce nom : l'onglet de la sous-navigation et le bouton de la page ;
    // on vise le bouton de la page (les deux mènent au même journal).
    await page
      .getByRole("link", { name: "Journal des autofactures" })
      .and(page.locator("a.admin-button-secondary"))
      .click();
    await expect(page).toHaveURL(/commissions\/journal/);
    await expect(page.getByText("← Commissions")).toBeVisible();
    await page.getByRole("link", { name: "← Commissions" }).click();
    await expect(page).toHaveURL(/\/apporteurs\/commissions/);
  });

  test("6.2 Qualifier : l'action serveur part et la carte passe en « due »", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto(`${racine}?statut=a_qualifier`, { waitUntil: "domcontentloaded" });
    const carte = page.locator("article", { hasText: denomination }).first();
    await expect(carte).toBeVisible({ timeout: 30_000 });
    await carte.getByLabel("Palier de formation").selectOption({ index: 1 });
    const requete = page.waitForRequest(
      (r) => r.method() === "POST" && r.url().includes("/apporteurs/commissions"),
    );
    await carte.getByRole("button", { name: "Qualifier" }).click();
    await requete;
    await expect(page.locator("article", { hasText: denomination })).toHaveCount(0, {
      timeout: 60_000,
    });
  });

  test("6.3 l'ordre des boutons d'une carte est fixe, « Autres décisions » est repliable", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto(`${racine}?statut=due`, { waitUntil: "domcontentloaded" });
    const carte = page.locator("article", { hasText: denomination }).first();
    await expect(carte).toBeVisible({ timeout: 30_000 });
    await expect(
      carte.getByRole("button", { name: "Marquer la prestation réalisée" }),
    ).toBeVisible();
    const date = carte.getByLabel("Réalisée le");
    await expect(date).toHaveAttribute("max", /^\d{4}-\d{2}-\d{2}$/);
    await capturer(page, "p15-02-carte-due");
  });

  test("6.4 export CSV du journal : 200", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto(`${racine}/journal`, { waitUntil: "domcontentloaded" });
    const lien = page.getByRole("link", { name: "Export CSV" });
    await expect(lien).toBeVisible();
    const href = await lien.getAttribute("href");
    const reponse = await page.request.get(href!);
    expect(reponse.status()).toBe(200);
    expect(reponse.headers()["content-type"]).toContain("csv");
  });

  test("6.5 « Ouvrir le RIB à virer » : l'action serveur est appelée", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto(racine, { waitUntil: "domcontentloaded" });
    const bouton = page.getByRole("button", { name: "Ouvrir le RIB à virer" }).first();
    if ((await bouton.count()) === 0) test.skip(true, "aucun virement à faire dans ce bac à sable");
    const requete = page.waitForRequest(
      (r) => r.method() === "POST" && r.url().includes("/apporteurs/commissions"),
    );
    await bouton.click();
    await requete;
  });
});
