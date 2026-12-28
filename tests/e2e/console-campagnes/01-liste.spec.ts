import {
  alertes,
  capture,
  connecter,
  debordement,
  expect,
  LISTE,
  noter,
  carte,
  sauterHorsBac,
  test,
} from "./aides";
import { semerEtats, viderMonde } from "./monde";

sauterHorsBac();
test.beforeEach(async ({ page }) => {
  await viderMonde();
  await connecter(page);
});

test("liste vide", async ({ page }) => {
  await page.goto(LISTE);
  for (const t of [
    "Aucune campagne en cours",
    "Aucune campagne programmée",
    "Aucun brouillon",
    "Aucune campagne terminée",
  ]) {
    await expect(page.getByText(t)).toBeVisible();
  }
  await capture(page, "01-liste-vide");
  expect(await debordement(page)).toBeLessThanOrEqual(0);
});

test("liste : une campagne dans chaque état", async ({ page }) => {
  await semerEtats();
  await page.goto(LISTE);
  const groupe = async (nom: string) =>
    page
      .locator("li.cc-carte")
      .filter({ hasText: nom })
      .locator("xpath=ancestor::section[1]")
      .locator("h2")
      .first()
      .innerText();
  await capture(page, "01-liste-etats");
  const attendu: Array<[string, RegExp]> = [
    ["Essai brouillon", /Brouillons/i],
    ["Essai programmée", /À\s*venir/i],
    ["Essai en cours", /En\s*cours/i],
    ["Essai en pause", /En\s*cours/i],
    ["Essai terminée", /Terminées/i],
    ["Essai annulée", /Terminées/i],
  ];
  for (const [nom, g] of attendu) {
    await expect(carte(page, nom)).toHaveCount(1);
    expect(await groupe(nom), nom).toMatch(g);
  }
  noter("01.archivee-visible-dans-la-liste", await carte(page, "Essai archivée").count());
  noter("01.alertes", await alertes(page));
  await expect(carte(page, "Essai archivée")).toHaveCount(0);
  expect(await debordement(page)).toBeLessThanOrEqual(0);
});

test("liste : ancien écran de couverture, onglet Archivées", async ({ page }) => {
  await semerEtats();
  await page.goto(`${LISTE.replace("contenus/campagnes", "content-gen/coverage")}?view=archived`);
  await expect(page.getByText("Essai archivée").first()).toBeVisible();
  await capture(page, "01-ancien-archivees");
  noter("01.debordement-ancien-archivees", await debordement(page));
});
