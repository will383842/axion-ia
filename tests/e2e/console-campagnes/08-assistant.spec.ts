import {
  ANCIEN,
  capture,
  connecter,
  debordement,
  expect,
  noter,
  sauterHorsBac,
  test,
  viderLimites,
} from "./aides";
import { campagne, clesFile, journal, nbTravaux, poser, prisma, viderMonde } from "./monde";

sauterHorsBac();
test.beforeEach(async ({ page }) => {
  await viderMonde();
  await viderLimites();
  await connecter(page);
});

async function jusquAuBout(page: import("@playwright/test").Page, nom: string) {
  await page.goto(`${ANCIEN}/campaigns/new`);
  const suivant = page.getByRole("button", { name: /Suivant/ });
  await page
    .getByRole("radiogroup", { name: "Type de contenu" })
    .getByRole("radio", { name: /Articles de blog/ })
    .click();
  noter("08.debordement-etape1", await debordement(page));
  await capture(page, "08-etape1");
  await suivant.click();
  await page
    .getByRole("radiogroup", { name: "Verticale Axion-IA" })
    .getByRole("radio")
    .first()
    .click();
  noter("08.debordement-etape2", await debordement(page));
  await capture(page, "08-etape2");
  await suivant.click();
  await page.getByLabel("Nom de la campagne").fill(nom);
  await page.getByLabel("Contenus par jour").fill("2");
  noter("08.debordement-etape3", await debordement(page));
  await capture(page, "08-etape3");
  await suivant.click();
  noter("08.debordement-etape4", await debordement(page));
  noter("08.etape4", (await page.locator("main").first().innerText()).slice(0, 1200));
  await capture(page, "08-etape4");
}

test("assistant complet : enregistrer en brouillon", async ({ page }) => {
  await jusquAuBout(page, "Essai assistant brouillon");
  await page.getByRole("button", { name: "Enregistrer en brouillon" }).click();
  await page.waitForURL(/coverage\/[a-z0-9]{10,}/, { timeout: 180_000 });
  const c = await prisma.coverageCampaign.findFirstOrThrow();
  expect(c.status).toBe("draft");
  await expect(page.getByText("Essai assistant brouillon").first()).toBeVisible();
  noter("08.debordement-detail", await debordement(page));
  await capture(page, "08-detail-brouillon");
});

test("assistant complet : lancer, Annuler puis accepter", async ({ page }) => {
  await jusquAuBout(page, "Essai assistant lancé");
  let texte = "";
  page.once("dialog", (d) => {
    texte = d.message();
    void d.dismiss();
  });
  await page.getByRole("button", { name: "Lancer la campagne" }).click();
  await page.waitForTimeout(2000);
  noter("08.confirmation", texte);
  expect(texte).toContain("Lancer");
  expect(await prisma.coverageCampaign.count()).toBe(0);
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Lancer la campagne" }).click();
  await page.waitForTimeout(8000);
  const toasts = await page.locator("[data-sonner-toast]").allInnerTexts();
  noter("08.apres-lancement", {
    toasts,
    url: new URL(page.url()).pathname.replace(/\/fr\/[^/]+/, ""),
  });
  await capture(page, "08-apres-lancement");
  // Dépense au-dessus du budget restant : l'assistant avertit, on coche puis on relance.
  const caseDep = page.getByLabel("Je confirme cette dépense");
  if (await caseDep.count()) {
    noter("08.debordement-avertissement", await debordement(page));
    expect(await prisma.coverageCampaign.count()).toBe(0);
    await caseDep.check();
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Lancer la campagne" }).click();
    await page.waitForURL(/coverage\/[a-z0-9]{10,}/, { timeout: 180_000 });
    await capture(page, "08-apres-confirmation");
  }
  const c = await prisma.coverageCampaign.findFirst();
  noter(
    "08.campagne",
    c ? { statut: c.status, rythme: c.dailyArticles, total: c.totalTargetCount } : null,
  );
  expect(c?.status).toBe("running");
  expect(await nbTravaux()).toBe(0);
  expect(await clesFile()).toEqual([]);
});

test("ancien écran de couverture : liste, détail, lancer, pause", async ({ page }) => {
  const c = await poser({ name: "Essai ancien écran", daily: 1, total: 3 });
  await page.goto(`${ANCIEN}/coverage`);
  await expect(page.getByText(c.name).first()).toBeVisible();
  noter("08.debordement-ancien-liste", await debordement(page));
  await capture(page, "08-ancien-liste");
  await page
    .locator("tr")
    .filter({ hasText: c.name })
    .getByRole("button", { name: "Lancer cette campagne" })
    .click();
  await expect
    .poll(async () => (await campagne(c.id))!.status, { timeout: 120_000 })
    .toBe("running");
  expect(await journal("content-gen.campaign.launch", c.id)).toBe(1);
  await page.goto(`${ANCIEN}/coverage/${c.id}`);
  noter("08.debordement-ancien-detail", await debordement(page));
  await capture(page, "08-ancien-detail");
  await page
    .getByRole("button", { name: /Mettre en pause|Pause/ })
    .first()
    .click();
  await expect
    .poll(async () => (await campagne(c.id))!.status, { timeout: 120_000 })
    .toBe("paused");
});
