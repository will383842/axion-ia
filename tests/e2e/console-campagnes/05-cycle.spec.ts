import { Queue } from "bullmq";

import {
  alertes,
  ANCIEN,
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
import { attendreRetour, confirmer, envoyer, ouvrirLancer } from "./gestes";
import { campagne, journal, nbTravaux, poser, prisma, redis, viderMonde } from "./monde";

sauterHorsBac();
test.beforeEach(async ({ page }) => {
  await viderMonde();
  await viderLimites();
  await connecter(page);
});

/** Un travail en file, comme l'orchestrateur en poserait (aucun worker ne tourne). */
async function mettreEnFile(campaignId: string) {
  const job = await prisma.contentGenJob.create({
    data: {
      idempotencyKey: `essai-${campaignId}`,
      contentType: "blog_article",
      status: "queued",
      campaignId,
      inputPayload: {},
      primaryProvider: "anthropic",
    },
  });
  const file = new Queue("content-gen", {
    connection: {
      host: "127.0.0.1",
      port: Number(new URL(process.env["REDIS_URL"]!).port || 6379),
    },
  });
  await file.add("essai", { jobId: job.id }, { jobId: `gen-${job.id}` });
  await file.close();
  return job.id;
}
const enFile = async (jobId: string) => (await redis.exists(`bull:content-gen:gen-${jobId}`)) === 1;

test("mettre en pause puis reprendre", async ({ page }) => {
  const c = await poser({ name: "Essai cycle", status: "running", daily: 2, total: 20 });
  const j = await mettreEnFile(c.id);
  await page.goto(LISTE);
  await carte(page, c.name)
    .getByRole("button", { name: /Mettre en pause/ })
    .click();
  await expect(carte(page, c.name).getByRole("button", { name: /Reprendre/ })).toBeVisible({
    timeout: 120_000,
  });
  expect((await campagne(c.id))!.status).toBe("paused");
  expect(await enFile(j), "le travail en file est retiré par la pause").toBe(false);
  noter("05.apres-pause", {
    travail: (await prisma.contentGenJob.findUnique({ where: { id: j } }))?.status,
    messages: await alertes(page),
  });
  await capture(page, "05-en-pause");
  await carte(page, c.name)
    .getByRole("button", { name: /Reprendre/ })
    .click();
  await expect(carte(page, c.name).getByRole("button", { name: /Mettre en pause/ })).toBeVisible({
    timeout: 120_000,
  });
  expect((await campagne(c.id))!.status).toBe("running");
  expect(await journal("content-gen.campaign.resume", c.id)).toBe(1);
  expect(await nbTravaux()).toBe(1);
  noter("05.apres-reprise", await alertes(page));
  await capture(page, "05-reprise");
});

test("reprise par le récapitulatif (coût affiché)", async ({ page }) => {
  const c = await poser({ name: "Essai reprise", status: "paused", daily: 2, total: 20 });
  await page.goto(LISTE);
  await carte(page, c.name)
    .getByRole("link", { name: /Voir le coût de la reprise/ })
    .click();
  await expect(bloc(page)).toContainText("20 articles à écrire");
  await capture(page, "05-recap-reprise");
  await confirmer(page).dblclick();
  await attendreRetour(page);
  expect((await campagne(c.id))!.status).toBe("running");
  expect(await journal("content-gen.campaign.resume", c.id)).toBe(1);
});

test("archiver depuis l'ancien écran, puis tenter de lancer l'archivée", async ({ page }) => {
  const c = await poser({ name: "Essai à archiver", status: "running", daily: 2, total: 20 });
  const j = await mettreEnFile(c.id);
  await page.goto(`${ANCIEN}/coverage`);
  const ligne = page.locator("tr").filter({ hasText: c.name });
  await capture(page, "05-ancien-avant-archive");
  noter("05.debordement-ancien", await debordement(page));
  await ligne.getByRole("button", { name: "Archiver cette campagne" }).click();
  await expect
    .poll(async () => (await campagne(c.id))!.archivedAt !== null, { timeout: 120_000 })
    .toBe(true);
  const apres = (await campagne(c.id))!;
  noter("05.archive", {
    statut: apres.status,
    travail: (await prisma.contentGenJob.findUnique({ where: { id: j } }))?.status,
    encoreEnFile: await enFile(j),
  });
  expect(apres.status).toBe("paused");
  await page.goto(LISTE);
  await expect(carte(page, c.name)).toHaveCount(0);
  await ouvrirLancer(page, c.id);
  noter("05.lancer-archivee", await bloc(page).innerText());
  await capture(page, "05-lancer-archivee");
  await expect(bloc(page)).toContainText("archivée");
  await expect(confirmer(page)).toHaveCount(0);
  expect(await enFile(j), "archiver doit retirer le travail en file").toBe(false);
});

test("brouillon archivé pendant que la fenêtre est ouverte : lancement refusé", async ({
  page,
}) => {
  const c = await poser({ name: "Essai archivé en route", daily: 1, total: 3 });
  await ouvrirLancer(page, c.id);
  await prisma.coverageCampaign.update({ where: { id: c.id }, data: { archivedAt: new Date() } });
  await envoyer(page, confirmer(page));
  noter("05.archivee-en-route", await alertes(page));
  await capture(page, "05-archivee-en-route");
  expect((await campagne(c.id))!.status).toBe("draft");
  expect(await journal("content-gen.campaign.launch", c.id)).toBe(0);
});
