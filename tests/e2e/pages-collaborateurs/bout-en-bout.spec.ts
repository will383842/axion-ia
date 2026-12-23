// [ZE] Essais de bout en bout des pages collaborateurs, PAR L'INTERFACE, contre le bac à sable LOCAL.
// Lancer (base et Redis locaux, interrupteurs `equipe.*` allumés en local seulement) :
//   PAGES_COLLABORATEURS_BAC_A_SABLE=1 DATABASE_URL=postgresql://…@127.0.0.1/… \
//   pnpm exec playwright test -c playwright.bac-a-sable.config.ts bout-en-bout
// Jamais lancé par la CI (testIgnore) ni contre la production. Aucun e-mail : le worker d'e-mails n'est pas lancé.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";

import {
  amorcerApporteur,
  capturer,
  motsInterdits,
  photoFictive,
  semerVillesEssai,
  atteindre,
  remplirChamp,
  remplirFormulaire,
  sql,
} from "./bout-en-bout-outils";

test.describe.configure({ timeout: 240_000 });

// Un seul navigateur, ordre du fichier ; un échec n'arrête pas les scénarios suivants (rapport complet).

/** Adresse de la fiche : le prénom, puis la ville ou le département (« camille-lyon », « paul-gironde »). */
const slugDe = (prenom: string): string =>
  sql(`select slug from team_members where first_name='${prenom}'`)[0] ?? prenom.toLowerCase();

// Playwright relance le module après un test en échec : la marque est donc gardée dans un fichier pour que les
// apporteurs fictifs de la passe restent les mêmes. Supprimer ce fichier pour une passe neuve.
const FICHIER_MARQUE = join(tmpdir(), "essai-pages-collaborateurs.marque");
const MARQUE = (() => {
  if (existsSync(FICHIER_MARQUE)) return readFileSync(FICHIER_MARQUE, "utf8").trim();
  const m = String(Date.now()).slice(-6);
  writeFileSync(FICHIER_MARQUE, m);
  return m;
})();
const liens: Record<string, string> = {};
let photo = "";

test.beforeAll(async () => {
  photo = await photoFictive(join(tmpdir(), "portrait-essai.jpg"));
  sql("select 1");
  semerVillesEssai();
  for (const p of ["Camille", "Paul", "Alix"]) liens[p] = amorcerApporteur(`${p}${MARQUE}`).chemin;
});

test("S1a collaboratrice : brouillon, reprise, aperçu, correction, envoi, accord", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.goto(`${liens["Camille"]}/ma-page`, { waitUntil: "networkidle" });
  await remplirFormulaire(
    page,
    { prenom: "Camille", genre: "Collaboratrice", lieu: "Lyon", afficherVille: true, secteurs: 2 },
    photo,
  );
  // Brouillon enregistré puis repris.
  await page.getByRole("button", { name: "Enregistrer et continuer plus tard" }).click();
  await expect(page.locator("main")).toContainText("Vos réponses sont enregistrées");
  await page.goto(`${liens["Camille"]}/ma-page`, { waitUntil: "networkidle" });
  await expect(page.locator("main")).toContainText("Vous aviez commencé le");
  await expect(await atteindre(page, page.locator("#q-prenom"))).toHaveValue("Camille");
  await expect(await atteindre(page, page.locator("#q-secteur_2_nom"))).toHaveValue("Santé");
  // BUG connu : le brouillon tronque « collaboratrice » à 12 signes (page-equipe-brouillon.ts:37-46,75).
  await expect
    .soft(await atteindre(page, page.getByLabel("Collaboratrice", { exact: true })))
    .toBeChecked();
  await capturer(page, "s1a-brouillon-repris");
  await (
    await atteindre(page, page.getByLabel("Collaboratrice", { exact: true }))
  ).check({ force: true });
  // Préparer, aperçu.
  await page.locator('input[name="accord"]').check();
  await page.getByRole("button", { name: "Préparer ma page" }).click();
  // Depuis l'assistant à étapes, « Préparer ma page » enchaîne « En préparation » puis l'envoi : l'écran
  // « Votre page est prête » et le bouton « C'est bon pour moi » n'existent plus.
  await expect(page.locator("main")).toContainText("Envoyée à Axion-IA.com", { timeout: 180_000 });
  const apercu = page.getByRole("link", { name: "Voir l'aperçu de ma page" });
  if (await apercu.count()) {
    await apercu.click();
    await page.waitForLoadState("networkidle", { timeout: 30_000 });
    await expect(page.locator("body")).not.toContainText("Un souci est survenu");
    await expect(page.locator("[data-palette='collaboratrice']").first()).toBeVisible();
    await capturer(page, "s1a-apercu");
  }
  // Correction : « Modifier mes réponses », nouvelle phrase, renvoi.
  await page.goto(`${liens["Camille"]}/ma-page?modifier=1`, { waitUntil: "networkidle" });
  await remplirChamp(page, "#q-intitule", "Je connais les artisans de la région lyonnaise.");
  await (await atteindre(page, page.locator('input[name="accord"]'))).check();
  await page.getByRole("button", { name: "Préparer ma page" }).click();
  // Renvoi : l'envoi suit la préparation, sans étape de validation de la personne.
  await expect(page.locator("main")).toContainText("Envoyée à Axion-IA.com", { timeout: 180_000 });
  const [accord, statut] = sql(
    "select (page_clause_accord_at is not null)::text, status from team_members where first_name='Camille'",
  )[0]!.split("|");
  expect(accord).toBe("true");
  expect(statut).toBe("a_valider");
});

test("S1b collaborateur : palette verte, deux secteurs, envoi", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${liens["Paul"]}/ma-page`, { waitUntil: "networkidle" });
  await remplirFormulaire(
    page,
    { prenom: "Paul", genre: "Collaborateur", lieu: "Bordeaux", afficherVille: false, secteurs: 2 },
    photo,
  );
  await page.getByRole("button", { name: "Préparer ma page" }).click();
  await expect(page.locator("main")).toContainText("Envoyée à Axion-IA.com", { timeout: 180_000 });
  const apercuPaul = page.getByRole("link", { name: "Voir l'aperçu de ma page" });
  if (await apercuPaul.count()) {
    await apercuPaul.click();
    await page.waitForLoadState("networkidle", { timeout: 30_000 });
    await expect(page.locator("[data-palette='collaborateur']").first()).toBeVisible();
    await capturer(page, "s1b-apercu");
  }
  await page.goto(`${liens["Paul"]}/ma-page`, { waitUntil: "networkidle" });
  await expect(page.locator("main")).toContainText(/En relecture|Envoyée à Axion-IA\.com/);
});

test("S1c le formulaire accepte 2 à 5 secteurs (en attente de #3374 pour 4 et 5)", async ({
  page,
}) => {
  await page.goto(`${liens["Alix"]}/ma-page`, { waitUntil: "networkidle" });
  const n = await page.locator('input[name^="q_secteur_"][name$="_nom"]').count();
  test.skip(n < 5, `en attente de #3374 : ${n} secteurs seulement (attendu 5)`);
  expect(n).toBe(5);
});

test("S2 refus « Je ne souhaite pas de page » : message avant, confirmation, état", async ({
  page,
}) => {
  await page.goto(`${liens["Alix"]}/ma-page`, { waitUntil: "networkidle" });
  await page.getByText("Je ne souhaite pas de page").first().click();
  await expect(page.locator("main")).toContainText(
    "C'est votre choix, et il n'a aucune conséquence",
  );
  await capturer(page, "s2-refus-message");
  await page.getByRole("button", { name: "Je ne souhaite pas de page" }).click();
  await expect(page.locator("main")).toContainText("Vous avez indiqué ne pas souhaiter de page");
  await capturer(page, "s2-refus-etat");
  await page.getByRole("button", { name: /Finalement, je souhaite créer ma page/ }).click();
  await expect(page.locator("#q-prenom")).toBeVisible();
});

/** Carte d'une fiche dans « Fiches à valider » : le plus petit bloc qui porte « <Prénom> · ». */
const carte = (page: Page, prenom: string) =>
  page.locator("article").filter({ hasText: `${prenom} ·` });

test("S3a console : validation et mise en ligne des deux fiches", async ({ page }) => {
  test.setTimeout(240_000);
  await loginAsAdmin(page);
  for (const prenom of ["Camille", "Paul"]) {
    await page.goto(`/fr/${ADMIN_PREFIX}/collaborateurs/a-valider`, { waitUntil: "networkidle" });
    const c = carte(page, prenom);
    await expect(c).toBeVisible();
    await capturer(page, `s3a-console-${prenom.toLowerCase()}`);
    const photoValidee = c.getByRole("button", { name: "Photo validée" });
    if (await photoValidee.count()) await photoValidee.click();
    await page.waitForLoadState("networkidle", { timeout: 30_000 });
    await carte(page, prenom).getByRole("button", { name: "Valider et mettre en ligne" }).click();
    const etat = () => sql(`select status from team_members where first_name='${prenom}'`)[0];
    // BUG observé : juste après « Photo validée », le premier clic sur « Valider et mettre en ligne » ne publie rien
    // et n'affiche aucun message (la version de la fiche a changé) ; le second clic publie.
    await page.waitForTimeout(5000);
    const premierClic = etat();
    expect
      .soft(premierClic, `${prenom} : le premier clic doit publier (ou dire pourquoi)`)
      .toBe("publie");
    if (premierClic !== "publie") {
      await page.goto(`/fr/${ADMIN_PREFIX}/collaborateurs/a-valider`, { waitUntil: "networkidle" });
      await carte(page, prenom).getByRole("button", { name: "Valider et mettre en ligne" }).click();
    }
    await expect
      .poll(etat, { timeout: 60_000, message: `${prenom} n'est pas « publie »` })
      .toBe("publie");
  }
});

const pagesPubliques = () =>
  [
    ["fiche Camille", `/fr/equipe/${slugDe("Camille")}`],
    ["fiche Paul", `/fr/equipe/${slugDe("Paul")}`],

    ["hub équipe", "/fr/equipe"],
    ["hub par type", "/fr/equipe/mise-en-relation"],
    ["page de Williams", "/fr/equipe/williams"],
    ["page Rejoindre", "/fr/devenir-commercial-ia"],
  ] as const;

test("S3b pages publiques : fiche, hub, hub par type, Williams, Rejoindre", async ({ page }) => {
  test.setTimeout(240_000);
  for (const [nom, url] of pagesPubliques()) {
    const rep = await page.goto(url, { waitUntil: "networkidle" });
    expect(rep?.status(), `${nom} (${url})`).toBe(200);
    await expect(page.locator("h1").first(), nom).toBeVisible();
  }
  await page.goto(`/fr/equipe/${slugDe("Camille")}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-palette='collaboratrice']").first()).toBeVisible();
  await page.goto(`/fr/equipe/${slugDe("Paul")}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-palette='collaborateur']").first()).toBeVisible();
  await page.goto("/fr/equipe/mise-en-relation", { waitUntil: "networkidle" });
  await expect(page.locator("main")).toContainText("Camille");
  await expect(page.locator("main")).toContainText("Paul");
});

test("S3c cartes : ville seulement si cochée, point sur hub et fiche seulement", async ({
  page,
}) => {
  test.setTimeout(240_000);
  // Camille a coché « Afficher ma ville » (Lyon) ; Paul non (Bordeaux, donc département seulement).
  await page.goto(`/fr/equipe/${slugDe("Camille")}`, { waitUntil: "networkidle" });
  const fc = await page.locator("main").innerText();
  expect.soft(fc, "fiche Camille : la ville cochée est affichée").toContain("Lyon");
  await page.goto(`/fr/equipe/${slugDe("Paul")}`, { waitUntil: "networkidle" });
  const fp = await page.locator("main").innerText();
  expect.soft(fp, "fiche Paul : la ville non cochée n'apparaît pas").not.toContain("Bordeaux");
  // Point individuel : sur la fiche (cercle « pin-ici ») ; absent de la page de Williams et de la page Rejoindre.
  await page.goto(`/fr/equipe/${slugDe("Camille")}`, { waitUntil: "networkidle" });
  await page
    .locator(".pin-ici")
    .first()
    .scrollIntoViewIfNeeded()
    .catch(() => undefined);
  const pointsFiche = await page.locator(".pin-ici").count();
  const [lat] = sql("select latitude from team_members where first_name='Camille'");
  test.skip(lat === "" || lat === undefined, "Camille sans coordonnées en base (géocodage)");
  expect.soft(pointsFiche, "fiche Camille : un point de la personne").toBeGreaterThan(0);
  await capturer(page, "s3c-carte-fiche-camille");
  await page.goto("/fr/equipe", { waitUntil: "networkidle" });
  await capturer(page, "s3c-carte-hub");
});

test("S4 retrait de la page par la personne", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${liens["Paul"]}/ma-page`, { waitUntil: "networkidle" });
  await capturer(page, "s4-en-ligne");
  await expect(page.locator("main")).toContainText("Votre page web est en ligne");
  await page.getByRole("link", { name: "Retirer ma page" }).click();
  await expect(page.locator("main")).toContainText("Retirer ma page web ?");
  await page.getByRole("button", { name: "Oui, retirer ma page" }).click();
  await expect(page.locator("main")).toContainText("Votre page web est retirée");
  await capturer(page, "s4-retiree");
  const rep = await page.goto(`/fr/equipe/${slugDe("Paul")}`, { waitUntil: "networkidle" });
  expect([404, 410, 301, 308]).toContain(rep?.status() ?? 0);
  await page.goto("/fr/equipe/mise-en-relation", { waitUntil: "networkidle" });
  await expect(page.locator("main")).not.toContainText("Paul");
  expect(sql("select status from team_members where first_name='Paul'")[0]).toBe("retire");
});

test("S5 demande de correction depuis la page en ligne", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${liens["Camille"]}/ma-page`, { waitUntil: "networkidle" });
  await capturer(page, "s5-ma-page-camille");
  await page.getByRole("link", { name: "Signaler une correction" }).click();
  await page.waitForLoadState("networkidle", { timeout: 30_000 });
  await capturer(page, "s5-corriger");
  const champ = page.locator("textarea").first();
  await champ.fill(
    "Merci de remplacer « vingt ans » par « plus de vingt ans » dans ma présentation.",
  );
  await page.getByRole("button", { name: /Envoyer/ }).click();
  await expect(page.locator("main")).toContainText(/Merci|reçu|envoy/i);
  await capturer(page, "s5-corriger-envoye");
});

const LARGEURS = [
  ["mobile-390", 390, 844],
  ["bureau-1440", 1440, 900],
] as const;

test("S6 mobile 390 px et bureau 1440 px : captures, aucun débordement horizontal", async ({
  page,
}) => {
  test.setTimeout(480_000);
  const cibles: ReadonlyArray<readonly [string, string]> = [
    ["fiche-camille", `/fr/equipe/${slugDe("Camille")}`],
    ["hub-equipe", "/fr/equipe"],
    ["hub-type", "/fr/equipe/mise-en-relation"],
    ["williams", "/fr/equipe/williams"],
    ["rejoindre", "/fr/devenir-commercial-ia"],
    ["ma-page", `${liens["Camille"]}/ma-page`],
    ["apercu", `${liens["Camille"]}/ma-page/apercu`],
  ];
  for (const [l, w, h] of LARGEURS) {
    await page.setViewportSize({ width: w, height: h });
    for (const [nom, url] of cibles) {
      await page.goto(url, { waitUntil: "networkidle" });
      const debord = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect.soft(debord, `${nom} à ${w} px : débordement horizontal`).toBeLessThanOrEqual(0);
      await capturer(page, `s6-${nom}-${l}`);
    }
  }
});

test("S7 vocabulaire visible sur les pages publiques et l'espace Ma page", async ({ page }) => {
  test.setTimeout(480_000);
  const cibles: ReadonlyArray<readonly [string, string]> = [
    ...pagesPubliques().map(([n, u]) => [n, u] as const),
    ["Ma page (en ligne)", `${liens["Camille"]}/ma-page`],
    ["Ma page (aperçu)", `${liens["Camille"]}/ma-page/apercu`],
    ["Ma page (retrait)", `${liens["Camille"]}/ma-page/retirer`],
    ["Ma page (correction)", `${liens["Camille"]}/ma-page/corriger`],
    ["Ma page (à remplir)", `${liens["Alix"]}/ma-page`],
  ];
  const fautes: string[] = [];
  for (const [nom, url] of cibles) {
    await page.goto(url, { waitUntil: "networkidle" });
    // Le contenu propre à la page (`main`) : l'en-tête et le pied du site ne sont pas l'objet de cette passe.
    const texte = await page.locator("main").innerText();
    const mots = motsInterdits(texte);
    if (mots.length > 0) fautes.push(`${nom} (${url}) : ${mots.join(", ")}`);
  }
  expect.soft(fautes, `Mots interdits visibles :\n${fautes.join("\n")}`).toEqual([]);
});
