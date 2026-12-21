// Parcours — « Déclarer une entreprise » : prénom ET nom (séparés), SIRET, ADRESSE, poste et e-mail sont
// OBLIGATOIRES (décision de Will, 09/12/2026) ; le téléphone est FACULTATIF (décision de Will, 10/12/2026). Personnage fictif : Camille Fictif.
// Données 100 % fictives, bac à sable local. Le pré-remplissage de l'adresse lit le registre public : si le
// registre est injoignable depuis la machine de test, ce seul scénario se saute avec sa raison écrite.
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import {
  aujourdhuiParis,
  capture,
  refuserCookies,
  remplirPersonneEtAdresse,
  semer,
  siretDe,
  type ApporteurSeme,
} from "./outillage/aides";
import { monde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });

sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

/** SIRET réel de la Société (siège) : le registre public le connaît, il sert au pré-remplissage. */
const SIRET_SOCIETE = "10801863100011";
const CAMILLE = { prenom: "Camille", nom: "Fictif" };
const GRAINE = Date.now() % 1_000_000;
const SIREN_FICTIF = `36${String(GRAINE).padStart(6, "0")}7`;
const SIRET_FICTIF = siretDe(SIREN_FICTIF);

let a: ApporteurSeme;

async function ouvrir(page: Page) {
  await page.goto(`${a.lien}/entreprises`, { waitUntil: "domcontentloaded" });
  await refuserCookies(page);
}

async function remplirReste(page: Page, extra: { tel?: string } = {}) {
  await page.locator('input[name="personneFonction"]').fill("Gérante");
  await page.locator('input[name="personneEmail"]').fill("camille.fictif@exemple.invalid");
  await page.locator('input[name="personneTelephone"]').fill(extra.tel ?? "06 39 98 12 34");
  await page.locator('input[name="dateContact"]').fill(aujourdhuiParis());
  await page.locator('input[name="prevenue"]').check(); // lot 4 : case obligatoire
}

test.describe.serial("@apporteur déclaration — champs obligatoires", () => {
  test.beforeAll(() => {
    a = semer("decl-obligatoire");
  });

  test("le SIRET de la Société pré-remplit l'adresse du registre (modifiable) ; la déclaration part avec l'origine « registre »", async ({
    page,
  }) => {
    const NOM = `Societe Registre ${Date.now()}`;
    await ouvrir(page);
    const siret = page.locator('input[name="siret"]');
    await siret.fill(SIRET_SOCIETE);
    await siret.blur();
    const rue = page.locator('input[name="adresseRue"]');
    const rempli = await expect
      .poll(async () => (await rue.inputValue()).length, { timeout: 20_000 })
      .toBeGreaterThan(0)
      .then(
        () => true,
        () => false,
      );
    test.skip(
      !rempli,
      "registre public injoignable depuis cette machine : pré-remplissage non vérifiable",
    );
    await expect(page.locator('input[name="adresseCodePostal"]')).toHaveValue(/^\d{5}$/);
    await expect(page.locator('input[name="adresseVille"]')).not.toHaveValue("");
    // Modifiable : on peut la corriger.
    await rue.fill(`${await rue.inputValue()} bis`);
    await rue.fill((await rue.inputValue()).replace(/ bis$/, ""));
    await page.locator('input[name="denomination"]').fill(NOM);
    await page.locator('input[name="personnePrenom"]').fill(CAMILLE.prenom);
    await page.locator('input[name="personneNomFamille"]').fill(CAMILLE.nom);
    await remplirReste(page);
    await capture(page, "p20-01-adresse-prerempli");
    await page.getByRole("button", { name: "Déclarer cette entreprise" }).click();
    await expect(page.getByText("Déclaration reçue")).toBeVisible({ timeout: 60_000 });
    const r = monde<{ coordonnees: { origine: string } | null }>("coordonnees-de", {
      apporteurId: a.id,
      denomination: NOM,
    });
    expect(r.coordonnees?.origine).toBe("registre");
  });

  test("un champ manquant est refusé : prénom, nom, poste, adresse, e-mail ; le téléphone est facultatif", async ({
    page,
  }) => {
    await ouvrir(page);
    for (const nom of [
      "personnePrenom",
      "personneNomFamille",
      "personneFonction",
      "adresseRue",
      "adresseCodePostal",
      "adresseVille",
      "personneEmail",
    ]) {
      await page.locator('input[name="siret"]').fill(SIRET_FICTIF);
      await page.locator('input[name="denomination"]').fill("Entreprise Refusée Fictive");
      await remplirPersonneEtAdresse(page, CAMILLE);
      await remplirReste(page);
      await page.locator(`input[name="${nom}"]`).fill("");
      await page.getByRole("button", { name: "Déclarer cette entreprise" }).click();
      // Le navigateur bloque l'envoi d'un champ obligatoire vide : rien n'est déclaré.
      expect(
        await page
          .locator(`input[name="${nom}"]`)
          .evaluate((e: HTMLInputElement) => e.validity.valueMissing),
        nom,
      ).toBe(true);
      await expect(page.getByText("Déclaration reçue")).toHaveCount(0);
    }
    // Le téléphone est facultatif : le champ n'est pas obligatoire et porte son libellé.
    const tel = page.locator('input[name="personneTelephone"]');
    await expect(tel).not.toHaveAttribute("required", /.*/);
    await expect(page.getByText("Téléphone (facultatif)")).toBeVisible();
    await capture(page, "p20-02-champ-manquant");
  });

  test("un téléphone mal tapé est refusé, avec un message en français simple", async ({ page }) => {
    await ouvrir(page);
    await page.locator('input[name="siret"]').fill(SIRET_FICTIF);
    await page.locator('input[name="denomination"]').fill("Entreprise Téléphone Fictive");
    await remplirPersonneEtAdresse(page, CAMILLE);
    await remplirReste(page, { tel: "06 39" });
    await page.getByRole("button", { name: "Déclarer cette entreprise" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("Ce numéro n'est pas valide", {
      timeout: 30_000,
    });
    await expect(page.getByText("Déclaration reçue")).toHaveCount(0);
    await capture(page, "p20-03-telephone-refuse");
  });

  test("déclaration complète : acceptée, coordonnées séparées et chiffrées, visibles en console", async ({
    page,
  }) => {
    const NOM = `Menuiserie Camille ${Date.now()}`;
    await ouvrir(page);
    await page.locator('input[name="siret"]').fill(SIRET_FICTIF);
    await page.locator('input[name="denomination"]').fill(NOM);
    await remplirPersonneEtAdresse(page, CAMILLE);
    await remplirReste(page);
    await page.getByRole("button", { name: "Déclarer cette entreprise" }).click();
    await expect(page.getByText("Déclaration reçue")).toBeVisible({ timeout: 60_000 });
    const r = monde<{
      personneNom: string;
      coordonnees: {
        prenom: string;
        nomFamille: string;
        adresse: string;
        origine: string;
        adresseBrute: string;
      };
    }>("coordonnees-de", { apporteurId: a.id, denomination: NOM });
    // L'ancien champ garde « Prénom Nom » ; le détail est séparé et chiffré.
    expect(r.personneNom).toBe("Camille Fictif");
    expect(r.coordonnees).toMatchObject({
      prenom: "Camille",
      nomFamille: "Fictif",
      adresse: "12 rue des Lilas, 69003 Lyon",
      origine: "saisie",
    });
    expect(r.coordonnees.adresseBrute).not.toContain("Lilas");
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/entreprises?onglet=a-traiter`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByText(NOM).first()).toBeVisible();
    await expect(page.getByText("12 rue des Lilas, 69003 Lyon").first()).toBeVisible();
    await expect(page.getByText("Gérante").first()).toBeVisible();
    await capture(page, "p20-04-console-coordonnees");
  });

  test("une ancienne déclaration reste intacte : son nom d'origine, jamais découpé, aucune adresse inventée", async ({
    page,
  }) => {
    const NOM = `Ancienne Declaration ${Date.now()}`;
    monde("declaration-ancienne", {
      apporteurId: a.id,
      denomination: NOM,
      personneNom: "Jean Pierre Dupont",
    });
    const r = monde<{ personneNom: string; coordonnees: unknown }>("coordonnees-de", {
      apporteurId: a.id,
      denomination: NOM,
    });
    expect(r.personneNom).toBe("Jean Pierre Dupont");
    expect(r.coordonnees).toBeNull();
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/entreprises?onglet=a-traiter`, {
      waitUntil: "domcontentloaded",
    });
    const fiche = page.locator("article, section, li").filter({ hasText: NOM }).last();
    await expect(fiche).toContainText("Jean Pierre Dupont");
    await expect(fiche).not.toContainText("Adresse");
    await capture(page, "p20-05-ancienne-intacte");
  });
});
