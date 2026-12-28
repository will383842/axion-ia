import {
  alertes,
  bloc,
  capture,
  connecter,
  debordement,
  expect,
  LISTE,
  noter,
  sauterHorsBac,
  test,
  viderLimites,
  pageStable,
} from "./aides";
import { confirmer, envoyer } from "./gestes";
import { clesFile, journal, nbTravaux, prisma, viderMonde } from "./monde";

sauterHorsBac();
test.beforeEach(async ({ page }) => {
  await viderMonde();
  await viderLimites();
  await connecter(page);
});

const lire = async () => {
  const c = await prisma.coverageCampaign.findFirst();
  const l = c
    ? await prisma.contentGenConfig.findUnique({ where: { key: `campagne_titres:${c.id}` } })
    : null;
  return { c, titres: (l?.value as { titres?: string[] } | undefined)?.titres };
};

async function proposer(page: import("@playwright/test").Page, nombre: number) {
  await page.goto(`${LISTE}?nouvelle=1#nouvelle`);
  await page.getByLabel("Thème (obligatoire)").selectOption("offre:journee-ia");
  await page.locator("#nv-nombre").fill(String(nombre));
  await page.getByRole("button", { name: /récapitulatif/i }).click();
  await expect(page.locator("#titres-nouveaux")).toBeVisible();
  await pageStable(page);
}

test("sujets proposés, modifier, supprimer, trop court, doublon, enregistrer, recharger, lancer", async ({
  page,
}) => {
  await proposer(page, 5);
  const zone = page.locator("#titres-nouveaux");
  const sujets = (await zone.inputValue()).split("\n");
  expect(sujets.length).toBe(5);
  noter("06.debordement-proposition", await debordement(page));
  await capture(page, "06-sujets-proposes");
  // modifier la 1re, supprimer la 2e, ajouter un titre trop court et un doublon
  const modifie = "Journée IA en entreprise : préparer vos équipes la veille ?";
  await zone.fill([modifie, sujets[2]!, sujets[3]!, "Trop court", sujets[3]!].join("\n"));
  await page.getByRole("button", { name: "Enregistrer en brouillon" }).click();
  await page.waitForURL(/lancer=|erreur=/, { timeout: 180_000 });
  await expect(bloc(page)).toBeVisible();
  await pageStable(page);
  noter("06.problemes", await alertes(page));
  await capture(page, "06-problemes");
  await expect(bloc(page)).toContainText("Ligne 4");
  await expect(bloc(page)).toContainText("Ligne 5 : Ce titre est en double (ligne 3)");
  await expect(confirmer(page)).toHaveCount(0);
  let e = await lire();
  expect(e.c!.status).toBe("draft");
  expect(e.titres!.length).toBe(5);
  // corriger dans le bloc « Lancer »
  const corrige = [modifie, sujets[2]!, sujets[3]!];
  await page.locator("#titres-campagne").fill(corrige.join("\n"));
  await envoyer(page, page.getByRole("button", { name: "Enregistrer les titres" }));
  noter("06.enregistre", await alertes(page));
  e = await lire();
  expect(e.titres).toEqual(corrige);
  expect(e.c!.totalTargetCount).toBe(3);
  await page.reload();
  await expect(page.locator("#titres-campagne")).toHaveValue(corrige.join("\n"));
  await expect(bloc(page)).toContainText("3 articles à écrire");
  noter("06.recap", (await bloc(page).innerText()).slice(0, 1500));
  noter("06.debordement-lancer", await debordement(page));
  await capture(page, "06-pret-a-lancer");
  await envoyer(page, confirmer(page));
  noter("06.lance", await alertes(page));
  await capture(page, "06-lance");
  e = await lire();
  expect(["running", "scheduled"]).toContain(e.c!.status);
  expect(await journal("content-gen.campaign.launch", e.c!.id)).toBe(1);
  expect(await nbTravaux()).toBe(0);
  expect(await clesFile()).toEqual([]);
});

test("liste vide refusée (création puis correction)", async ({ page }) => {
  await proposer(page, 3);
  await page.locator("#titres-nouveaux").fill("   \n  \n");
  await page.getByRole("button", { name: "Enregistrer en brouillon" }).click();
  await page.waitForURL(/erreur=/, { timeout: 180_000 });
  noter("06.liste-vide-creation", await alertes(page));
  await capture(page, "06-liste-vide-creation");
  expect(await prisma.coverageCampaign.count()).toBe(0);
  await expect(page.getByText("Ajoutez au moins un titre.")).toBeVisible();

  await proposer(page, 3);
  await page.getByRole("button", { name: "Enregistrer en brouillon" }).click();
  await page.waitForURL(/lancer=/, { timeout: 180_000 });
  await pageStable(page);
  const avant = (await lire()).titres!;
  await page.locator("#titres-campagne").fill(" \n ");
  await envoyer(page, page.getByRole("button", { name: "Enregistrer les titres" }));
  noter("06.liste-vide-correction", await alertes(page));
  await capture(page, "06-liste-vide-correction");
  expect((await lire()).titres).toEqual(avant);
  await expect(bloc(page)).toContainText("Ajoutez au moins un titre.");
});

test("saisie conservée quand la correction est refusée (plus de 50 titres)", async ({ page }) => {
  await proposer(page, 3);
  await page.getByRole("button", { name: "Enregistrer en brouillon" }).click();
  await page.waitForURL(/lancer=/, { timeout: 180_000 });
  await pageStable(page);
  const trop = Array.from(
    { length: 201 },
    (_, i) => `Journée IA : sujet numéro ${i} à traiter en équipe`,
  );
  await page.locator("#titres-campagne").fill(trop.join("\n"));
  await envoyer(page, page.getByRole("button", { name: "Enregistrer les titres" }));
  noter("06.trop-de-titres", {
    messages: await alertes(page),
    lignesApres: (await page.locator("#titres-campagne").inputValue()).split("\n").length,
  });
});

test("titres réécrits mais non enregistrés, puis « Confirmer et lancer »", async ({ page }) => {
  await proposer(page, 3);
  await page.getByRole("button", { name: "Enregistrer en brouillon" }).click();
  await page.waitForURL(/lancer=/, { timeout: 180_000 });
  await pageStable(page);
  const saisis = [1, 2, 3].map((n) => `Journée IA : titre réécrit à l'écran, version numéro ${n}`);
  await page.locator("#titres-campagne").fill(saisis.join("\n"));
  await confirmer(page).click();
  await page.waitForTimeout(8000);
  const { c, titres } = await lire();
  noter("06.non-enregistres", { statut: c!.status, titres, messages: await alertes(page) });
  await capture(page, "06-titres-non-enregistres");
  // Attendu : soit rien n'est lancé, soit ce sont les titres saisis qui partent.
  if (c!.status !== "draft") expect(titres).toEqual(saisis);
});
