import {
  alertes,
  bloc,
  capture,
  carte,
  connecter,
  debordement,
  expect,
  LISTE,
  noter,
  sauterHorsBac,
  test,
  viderLimites,
} from "./aides";
import { attendreRetour, caseDepense, confirmer, envoyer, ouvrirLancer } from "./gestes";
import {
  campagne,
  clesFile,
  journal,
  nbTravaux,
  poser,
  prisma,
  reglage,
  viderMonde,
} from "./monde";

sauterHorsBac();
let id = "";
test.beforeEach(async ({ page }) => {
  await viderMonde();
  await viderLimites();
  await connecter(page);
  id = (await poser({ name: "Essai à lancer", daily: 2, total: 5 })).id;
});

const rienEnFile = async () => {
  expect(await nbTravaux()).toBe(0);
  expect(await clesFile()).toEqual([]);
};

test("récapitulatif, montants, Annuler ne change rien", async ({ page }) => {
  await page.goto(LISTE);
  await carte(page, "Essai à lancer")
    .getByRole("link", { name: /Lancer/ })
    .click();
  await expect(bloc(page)).toContainText("5 articles à écrire");
  await expect(bloc(page)).toContainText("7,50 $");
  await expect(bloc(page)).toContainText("15 $ (5 × 3 $)");
  noter("03.recap", await bloc(page).innerText());
  noter("03.debordement", await debordement(page));
  await capture(page, "03-recapitulatif");
  await bloc(page).getByRole("link", { name: "Annuler" }).click();
  await expect(bloc(page)).toHaveCount(0);
  expect((await campagne(id))!.status).toBe("draft");
  expect(await journal("content-gen.campaign.launch", id)).toBe(0);
  await rienEnFile();
});

test("lancement confirmé", async ({ page }) => {
  await ouvrirLancer(page, id);
  await envoyer(page, confirmer(page));
  noter("03.message-lancement", await alertes(page));
  await capture(page, "03-lance");
  expect((await campagne(id))!.status).toBe("running");
  expect(await journal("content-gen.campaign.launch", id)).toBe(1);
  await rienEnFile();
});

test("double clic sur Confirmer : un seul lancement", async ({ page }) => {
  await ouvrirLancer(page, id);
  await confirmer(page).dblclick();
  await attendreRetour(page);
  await page.waitForTimeout(3000);
  noter("03.message-double-clic", await alertes(page));
  expect((await campagne(id))!.status).toBe("running");
  expect(await journal("content-gen.campaign.launch", id)).toBe(1);
  await rienEnFile();
});

test("deux onglets : le second envoi est refusé", async ({ page, context }) => {
  await ouvrirLancer(page, id);
  const second = await context.newPage();
  await ouvrirLancer(second, id);
  await envoyer(page, confirmer(page));
  await envoyer(second, confirmer(second));
  noter("03.message-second-onglet", await alertes(second));
  expect(second.url()).toContain("erreur=");
  expect(await journal("content-gen.campaign.launch", id)).toBe(1);
  await rienEnFile();
});

/** Attendu du cahier : le coût AVERTIT et se confirme par une case ; il ne refuse jamais. */
async function depassement(page: import("@playwright/test").Page, nom: string) {
  await ouvrirLancer(page, id);
  const vu = {
    refus: (await bloc(page).innerText()).includes("Lancement impossible"),
    bouton: await confirmer(page).count(),
    case: await caseDepense(page).count(),
    texte: (await bloc(page).innerText()).slice(0, 1200),
  };
  noter(`03.${nom}`, vu);
  await capture(page, `03-${nom}`);
  expect(vu.refus, "le coût ne doit pas refuser le lancement").toBe(false);
  expect(vu.case, "case « Je confirme cette dépense » attendue").toBe(1);
  await confirmer(page).click(); // case non cochée
  await page.waitForTimeout(1500);
  expect((await campagne(id))!.status).toBe("draft");
  // Case non cochée et contrôle du navigateur retiré : le serveur doit refuser aussi.
  await caseDepense(page).evaluate((e) => e.removeAttribute("required"));
  await envoyer(page, confirmer(page));
  noter(`03.${nom}-sans-case`, await alertes(page));
  expect((await campagne(id))!.status).toBe("draft");
  await capture(page, `03-${nom}-sans-case`);
  await ouvrirLancer(page, id);
  await caseDepense(page).check();
  await envoyer(page, confirmer(page));
  noter(`03.${nom}-case-cochee`, await alertes(page));
  expect((await campagne(id))!.status).toBe("running");
  expect(await journal("content-gen.campaign.launch", id)).toBe(1);
  await rienEnFile();
}

test("budget du jour dépassé : avertir, confirmer, ne pas refuser", async ({ page }) => {
  await reglage("generator_daily_budget_usd", 1);
  await depassement(page, "budget-jour");
});

test("budget du mois dépassé : avertir, confirmer, ne pas refuser", async ({ page }) => {
  await prisma.providerConfig.create({
    data: {
      provider: "anthropic",
      role: "text" as never,
      model: "essai",
      monthlyCapUsd: 10,
      currentMonthSpentUsd: 9.9,
      apiKeyEnvVar: "ABSENTE",
    },
  });
  await depassement(page, "budget-mois");
});
