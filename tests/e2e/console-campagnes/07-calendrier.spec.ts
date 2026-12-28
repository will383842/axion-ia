import {
  C,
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
import { poser, prisma, semerEtats, viderMonde } from "./monde";

sauterHorsBac();
test.beforeEach(async ({ page }) => {
  await viderMonde();
  await viderLimites();
  await connecter(page);
});

test("calendrier : campagnes du mois", async ({ page }) => {
  const m = await semerEtats();
  // le plafond commun (3 par jour avec relecture) doit laisser de la place au brouillon
  await prisma.coverageCampaign.update({ where: { id: m.enCours.id }, data: { dailyArticles: 1 } });
  await prisma.coverageCampaign.update({
    where: { id: m.programmee.id },
    data: { dailyArticles: 0 },
  });
  await poser({ daily: 1, name: "Essai programmée ce mois", status: "scheduled", startDays: 1 });
  await page.goto(`${C}/calendrier`);
  const zone = page.locator("section.cc-cm");
  await expect(zone).toBeVisible();
  noter("07.calendrier", await zone.innerText());
  noter("07.debordement-calendrier", await debordement(page));
  await capture(page, "07-calendrier");
  for (const nom of ["Essai en cours", "Essai en pause", "Essai brouillon"])
    await expect(zone).toContainText(nom);
  await expect(zone).not.toContainText("Essai archivée");
  await zone.getByRole("link", { name: /Lancer Essai brouillon/ }).click();
  await expect(page.locator("section#lancer")).toContainText("Essai brouillon");
});

test("Voir les résultats ne montre que la campagne choisie", async ({ page }) => {
  const a = await poser({ name: "Essai résultats A", status: "running", published: 1 });
  const b = await poser({ name: "Essai résultats B", status: "completed", published: 1 });
  const articles = await prisma.article.findMany({
    take: 3,
    include: { translations: true },
    orderBy: { id: "asc" },
  });
  expect(articles.length).toBe(3);
  for (const [i, camp] of [a.id, b.id, null].entries()) {
    // « Publiés » retrouve les articles d'une campagne par leurs travaux de génération.
    const job = await prisma.contentGenJob.create({
      data: {
        idempotencyKey: `essai-art-${i}`,
        contentType: "blog_article",
        status: "published",
        campaignId: camp,
        inputPayload: {},
        primaryProvider: "anthropic",
      },
    });
    await prisma.article.update({
      where: { id: articles[i]!.id },
      data: {
        campaignId: camp,
        generatedByJobId: job.id,
        status: "published",
        publishedAt: new Date(),
      },
    });
  }
  const titre = (i: number) => articles[i]!.translations.find((t) => t.locale === "fr")!.title;
  for (const [camp, moi, autre] of [
    [a, 0, 1],
    [b, 1, 0],
  ] as const) {
    await page.goto(LISTE);
    await carte(page, camp.name)
      .getByRole("link", { name: /Voir les résultats/ })
      .click();
    await expect(page.getByText(`Articles de la campagne « ${camp.name} ».`)).toBeVisible();
    await capture(page, `07-resultats-${moi === 0 ? "A" : "B"}`);
    noter("07.debordement-resultats", await debordement(page));
    const corps = await page.locator("main, .cc-main").first().innerText();
    expect(corps).toContain(titre(moi));
    expect(corps).not.toContain(titre(autre));
    expect(corps).not.toContain(titre(2));
  }
});
