// Recette S3 par l'interface (bac à sable local seulement) : parcours collaborateur, console, pages publiques.
// Lancer : voir playwright.bac-a-sable.config.ts. Données fictives, aucun e-mail, aucune production.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";

import {
  amorcerApporteur,
  capturer,
  photoFictive,
  semerVillesEssai,
  sql,
} from "./bout-en-bout-outils";
import { remplirPasAPas } from "./recette-s3-outils";

const obs = (cle: string, valeur: string): void =>
  console.log(`OBS|${cle}|${valeur.replace(/\s+/g, " ").trim().slice(0, 1600)}`);

const FICHIER_MARQUE = join(tmpdir(), "recette-s3.marque");
const MARQUE = (() => {
  if (existsSync(FICHIER_MARQUE)) return readFileSync(FICHIER_MARQUE, "utf8").trim();
  const m = String(Date.now()).slice(-5);
  writeFileSync(FICHIER_MARQUE, m);
  return m;
})();

const LARGEURS = [
  ["390", 390, 844],
  ["1280", 1280, 900],
] as const;

const liens: Record<string, string> = {};
let photo = "";

const slugDe = (prenom: string): string =>
  sql(`select slug from team_members where first_name='${prenom}'`)[0] ?? "";

test.beforeAll(async () => {
  photo = await photoFictive(join(tmpdir(), "portrait-essai.jpg"));
  semerVillesEssai();
  for (const p of ["Camille", "Paul"]) liens[p] = amorcerApporteur(`${p}${MARQUE}`).chemin;
});

async function deborde(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function parcours(
  page: Page,
  prenom: string,
  genre: "collaboratrice" | "collaborateur",
  lieu: string,
  afficherVille: boolean,
  largeur: number,
): Promise<void> {
  await page.setViewportSize({ width: largeur, height: 900 });
  await page.goto(`${liens[prenom]}/ma-page`, { waitUntil: "networkidle" });
  await remplirPasAPas(
    page,
    { prenom, genre, lieu, afficherVille, secteurs: ["Bâtiment et travaux", "Santé : cabinets"] },
    photo,
  );
  expect
    .soft(await deborde(page), `${prenom} à ${largeur} px : débordement`)
    .toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Préparer ma page" }).click();
  await expect(page.locator("main")).toContainText("Votre page est prête", { timeout: 30_000 });
  await capturer(page, `r-prete-${prenom.toLowerCase()}-${largeur}`);
  await page.getByRole("button", { name: /C'est bon pour moi/ }).click();
  await expect(page.locator("main")).toContainText("Axion-IA.com", { timeout: 20_000 });
  obs(`envoi-${prenom}-${largeur}`, await page.locator("main").innerText());
  await capturer(page, `r-envoyee-${prenom.toLowerCase()}-${largeur}`);
}

test("P1 collaboratrice (1280 px) : remplir, préparer, envoyer", async ({ page }) => {
  test.setTimeout(300_000);
  await parcours(page, "Camille", "collaboratrice", "Lyon", true, 1280);
  obs("statut-camille", sql("select status from team_members where first_name='Camille'")[0] ?? "");
});

test("P2 collaborateur (390 px) : remplir, préparer, envoyer", async ({ page }) => {
  test.setTimeout(300_000);
  await parcours(page, "Paul", "collaborateur", "Bordeaux", false, 390);
  obs("statut-paul", sql("select status from team_members where first_name='Paul'")[0] ?? "");
});

const carte = (page: Page, prenom: string) =>
  page.locator("article").filter({ hasText: `${prenom} ·` });

for (const [l, w, h] of LARGEURS) {
  test(`S3 console (${l} px) : fiches à valider, examen IA, mise en ligne`, async ({ page }) => {
    test.setTimeout(300_000);
    const prenom = w === 390 ? "Paul" : "Camille";
    await page.setViewportSize({ width: w, height: h });
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/collaborateurs/a-valider`, { waitUntil: "networkidle" });
    const c = carte(page, prenom);
    await expect(c).toBeVisible();
    obs(
      `console-carte-${prenom}-${l}`,
      (await c.innerText()).replace(/J'ai travaillé[^.]*\./g, "…"),
    );
    await capturer(page, `r-console-${prenom.toLowerCase()}-${l}`);
    const texteCarte = await c.innerText();
    obs(`console-carte-fin-${prenom}-${l}`, texteCarte.slice(-1500));
    const photoValidee = c.getByRole("button", { name: "Photo validée" });
    if ((await photoValidee.count()) && (await photoValidee.isEnabled())) {
      await photoValidee.click();
      await page.waitForLoadState("networkidle", { timeout: 30_000 });
      obs(
        `console-photo-validee-${prenom}-${l}`,
        (await page.locator('[role="alert"],[role="status"]').allInnerTexts()).join(" | "),
      );
    }
    await carte(page, prenom).getByRole("button", { name: "Valider et mettre en ligne" }).click();
    await page.waitForTimeout(6000);
    obs(
      `console-1er-clic-${prenom}-${l}`,
      (await page.locator('[role="alert"],[role="status"]').allInnerTexts()).join(" | ") +
        ` || statut=${sql(`select status from team_members where first_name='${prenom}'`)[0] ?? ""}`,
    );
    await page.goto(`/fr/${ADMIN_PREFIX}/collaborateurs/a-valider`, { waitUntil: "networkidle" });
    await carte(page, prenom).getByRole("button", { name: "Valider et mettre en ligne" }).click();
    await page.waitForTimeout(8000);
    obs(
      `console-apres-clic-carte-${prenom}-${l}`,
      await carte(page, prenom)
        .innerText()
        .catch(() => "(carte disparue)"),
    );
    obs(
      `console-apres-clic-alertes-${prenom}-${l}`,
      (await page.locator('[role="alert"],[role="status"]').allInnerTexts()).join(" | "),
    );
    await capturer(page, `r-console-apres-clic-${prenom.toLowerCase()}-${l}`);
    obs(
      `statut-${prenom}-${l}`,
      sql(`select status from team_members where first_name='${prenom}'`)[0] ?? "",
    );
  });
}

const PUBLIQUES = [
  ["fiche Camille", "/fr/equipe/camille-lyon"],
  ["fiche Paul", "/fr/equipe/paul-gironde"],
  ["liste (hub équipe)", "/fr/equipe"],
  ["hub par type", "/fr/equipe/mise-en-relation"],
  ["région", "/fr/implantations/auvergne-rhone-alpes"],
  ["département", "/fr/implantations/auvergne-rhone-alpes/departement/69"],
  ["ville", "/fr/implantations/auvergne-rhone-alpes/lyon"],
  ["carte de France", "/fr/implantations"],
] as const;

for (const [l, w, h] of LARGEURS) {
  test(`S1 pages publiques (${l} px)`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: w, height: h });
    for (const [nom, url] of PUBLIQUES) {
      const rep = await page.goto(url, { waitUntil: "networkidle" });
      const statut = rep?.status() ?? 0;
      const h1 = await page
        .locator("h1")
        .first()
        .innerText()
        .catch(() => "(pas de h1)");
      const diff = await deborde(page);
      const corps = await page
        .locator("main")
        .innerText()
        .catch(() => "");
      obs(
        `pub-${l}-${nom}`,
        `${url} → ${statut} · h1=${h1} · débordement=${diff} · Camille=${corps.includes("Camille")} Paul=${corps.includes("Paul")} Lyon=${corps.includes("Lyon")} Bordeaux=${corps.includes("Bordeaux")} · 404=${/404|introuvable/i.test(corps.slice(0, 200))}`,
      );
      await capturer(page, `r-pub-${l}-${nom.replace(/[^a-z]/gi, "")}`);
    }
  });
}

for (const [l, w, h] of LARGEURS) {
  test(`S2 formulaire « Écrire à » (${l} px)`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: w, height: h });
    const rep = await page.goto("/fr/equipe/camille-lyon/contact", { waitUntil: "networkidle" });
    obs(`ecrire-${l}-statut`, `${rep?.status()} ${await page.locator("h1").first().innerText()}`);
    const refus = page.getByRole("button", { name: /^refuser$/i });
    if (await refus.count())
      await refus
        .first()
        .click()
        .catch(() => undefined);
    await page.waitForTimeout(1500);
    const form = page.locator('form[aria-label^="Écrire à"]');
    await form.locator("#ecrire-nom").fill(`Essai Recette${l}`);
    await form.locator("#ecrire-entreprise").fill(`Entreprise Fictive ${l}`);
    await form.locator("#ecrire-email").fill(`recette${l}.s3@exemple.invalid`);
    await form
      .locator("#ecrire-message")
      .fill(`Message de recette ${l} px : bonjour, ceci est un essai.`);
    const case_ = form.locator("#ecrire-consent");
    await case_.scrollIntoViewIfNeeded();
    const etat = async () => await case_.isChecked();
    // 1) clic souris réel sur la case
    const b = (await case_.boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(400);
    obs(
      `ecrire-${l}-case-clic-case`,
      `coche=${await etat()} (taille ${Math.round(b.width)}x${Math.round(b.height)})`,
    );
    // 2) décocher puis clic sur le libellé
    if (await etat()) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(300);
    const avant = await etat();
    await form.locator("#ecrire-consent-texte").click({ position: { x: 30, y: 8 } });
    await page.waitForTimeout(400);
    obs(`ecrire-${l}-case-clic-libelle`, `avant=${avant} après=${await etat()}`);
    if (!(await etat())) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await capturer(page, `r-ecrire-rempli-${l}`);
    expect(await etat(), "case cochée avant envoi").toBe(true);
    await form.getByRole("button", { name: /Envoyer à Axion-IA\.com/ }).click();
    await page.waitForTimeout(8000);
    obs(`ecrire-${l}-apres-envoi`, await page.locator("main").innerText());
    await capturer(page, `r-ecrire-envoye-${l}`);
    const rows = sql(
      `select id, status, coalesce(type::text,'') from submissions where message like 'Message de recette ${l} px%' order by created_at desc limit 3`,
    );
    obs(`ecrire-${l}-base`, rows.join(" ; ") || "AUCUNE LIGNE");
    obs(`ecrire-${l}-demande-equipe`, sql("select count(*) from team_member_demandes")[0] ?? "?");
  });
}

test("S4 retrait de la page par la personne (Paul, 390 px)", async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${liens["Paul"]}/ma-page`, { waitUntil: "networkidle" });
  obs("retrait-en-ligne", await page.locator("main").innerText());
  await capturer(page, "r-retrait-1-en-ligne");
  await page.getByRole("link", { name: /Retirer ma page/ }).click();
  await page.waitForLoadState("networkidle");
  obs("retrait-confirmation", await page.locator("main").innerText());
  expect.soft(await deborde(page), "débordement confirmation").toBeLessThanOrEqual(0);
  await capturer(page, "r-retrait-2-confirmation");
  await page.getByRole("button", { name: /Oui, retirer ma page/ }).click();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2000);
  obs("retrait-apres", await page.locator("main").innerText());
  await capturer(page, "r-retrait-3-retiree");
  obs("retrait-statut", sql("select status from team_members where first_name='Paul'")[0] ?? "");
  for (const w of [390, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    const rep = await page.goto("/fr/equipe/paul-gironde", { waitUntil: "networkidle" });
    obs(`retrait-fiche-${w}`, `statut HTTP ${rep?.status()}`);
    await page.goto("/fr/equipe", { waitUntil: "networkidle" });
    obs(
      `retrait-liste-${w}`,
      `Paul présent=${(await page.locator("main").innerText()).includes("Paul")}`,
    );
    await page.goto("/fr/implantations/nouvelle-aquitaine/departement/33", {
      waitUntil: "networkidle",
    });
    obs(
      `retrait-dep33-${w}`,
      `Paul présent=${(await page.locator("main").innerText()).includes("Paul ")}`,
    );
  }
});

for (const [l, w, h] of LARGEURS) {
  test(`S5 imprimés : espace apporteur et console (${l} px)`, async ({ page }) => {
    test.setTimeout(400_000);
    await page.setViewportSize({ width: w, height: h });
    const cibles: Array<[string, string]> = [
      ["supports", `${liens["Camille"]}/supports`],
      ["kit-reseaux", `${liens["Camille"]}/supports/kit-reseaux`],
      ["outils", `${liens["Camille"]}/outils`],
    ];
    for (const [nom, url] of cibles) {
      const rep = await page.goto(url, { waitUntil: "networkidle" });
      const diff = await deborde(page);
      const hrefs = await page.locator("main a[href]").evaluateAll((as) =>
        as
          .map((a) => (a as HTMLAnchorElement).getAttribute("href") ?? "")
          .filter((x) => /pdf|svg|png|affiche|telecharg|imprim|qr/i.test(x))
          .slice(0, 8),
      );
      obs(
        `imp-apporteur-${l}-${nom}`,
        `${rep?.status()} · débordement=${diff} · liens=${hrefs.join(", ")} · ${await page.locator("main").innerText()}`,
      );
      await capturer(page, `r-imp-${nom}-${l}`);
    }
    await loginAsAdmin(page);
    for (const [nom, url] of [
      ["imprimes", `/fr/${ADMIN_PREFIX}/imprimes`],
      ["trame-apporteur", `/fr/${ADMIN_PREFIX}/imprimes/trame-apporteur`],
      ["catalogue-imprime", `/fr/${ADMIN_PREFIX}/catalogue-imprime`],
      ["commandes", `/fr/${ADMIN_PREFIX}/commandes`],
    ] as const) {
      const rep = await page.goto(url, { waitUntil: "networkidle" });
      const brut = await page.locator("main").innerText();
      const titre = await page
        .locator("main h1")
        .first()
        .innerText()
        .catch(() => "");
      const corps = titre ? brut.slice(Math.max(0, brut.lastIndexOf(titre))) : brut;
      const erreur = /Un souci est survenu|Application error/i.test(brut);
      obs(
        `imp-console-${l}-${nom}`,
        `${rep?.status()} · débordement=${await deborde(page)} · erreur=${erreur} · ${corps}`,
      );
      await capturer(page, `r-imp-console-${nom}-${l}`);
    }
  });
}

export { slugDe };
