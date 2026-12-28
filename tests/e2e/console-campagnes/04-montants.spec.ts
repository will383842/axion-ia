import {
  alertes,
  bloc,
  capture,
  connecter,
  expect,
  noter,
  sauterHorsBac,
  test,
  viderLimites,
} from "./aides";
import { confirmer, envoyer, ouvrirLancer } from "./gestes";
import { campagne, journal, poser, prisma, reglage, viderMonde } from "./monde";

sauterHorsBac();
let id = "";
test.beforeEach(async ({ page }) => {
  await viderMonde();
  await viderLimites();
  await connecter(page);
  id = (await poser({ name: "Essai montants", daily: 2, total: 5 })).id;
});

const CHANGEMENTS: Array<[string, () => Promise<unknown>]> = [
  [
    "total d'articles",
    () => prisma.coverageCampaign.update({ where: { id }, data: { totalTargetCount: 9 } }),
  ],
  [
    "rythme de la campagne",
    () => prisma.coverageCampaign.update({ where: { id }, data: { dailyArticles: 1 } }),
  ],
  [
    "plafond commun pris par une autre campagne",
    () => poser({ name: "Autre", status: "running", daily: 2 }),
  ],
  ["budget du jour abaissé", () => reglage("generator_daily_budget_usd", 3)],
];

for (const [nom, changer] of CHANGEMENTS) {
  test(`montants changés pendant la fenêtre : ${nom}`, async ({ page }) => {
    await ouvrirLancer(page, id);
    await changer();
    await envoyer(page, confirmer(page));
    const messages = await alertes(page);
    noter(`04.${nom}`, messages);
    await capture(page, `04-${nom.replace(/\W+/g, "-")}`);
    expect((await campagne(id))!.status).toBe("draft");
    expect(await journal("content-gen.campaign.launch", id)).toBe(0);
    // Refus attendu : « chiffres changés », ou demande de confirmation si la dépense dépasse.
    expect(messages.join(" ")).toMatch(/Les chiffres ont changé|Cette dépense peut dépasser/);
    await expect(bloc(page)).toBeVisible();
    // La fenêtre rafraîchie doit permettre de confirmer les nouveaux montants.
    const caseDep = page.getByLabel("Je confirme cette dépense");
    if (await caseDep.count()) await caseDep.check();
    await envoyer(page, confirmer(page));
    expect((await campagne(id))!.status).toBe("running");
  });
}
