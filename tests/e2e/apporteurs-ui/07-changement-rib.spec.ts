// Parcours 7 (campagne) — changement de RIB et masquage de l'IBAN.
//
// Les lots 5 (espace : « Mon compte bancaire ») et 6 (console : « Changements de compte bancaire ») sont
// livrés. Cette spec joue :
//   · l'IBAN masqué partout (console, espace, file d'e-mails, base), le cloisonnement entre apporteurs et
//     l'accès sans session (7.1, 7.2) ;
//   · les DEUX états d'entrée de la section de l'espace (7.3) : avec téléphone (« Mon compte bancaire »,
//     fin du compte seule, bouton « Changer de compte ») et sans téléphone (titre « Changer de compte »,
//     rappel impossible, aucun formulaire), puis l'écran de la console, refusé sans session.
// Le parcours complet (demande → e-mail → validation → refus) est joué par
// `tests/e2e/apporteur-changement-rib.spec.ts`.
// IBAN d'exemple public, clé de contrôle valide ; aucune donnée réelle.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { emailsCaptures, refuserCookies } from "./outillage/aides";
import { apporteurMonde, capturer, monde, type ApporteurMonde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["IBAN_EMPREINTE_SECRET"] === undefined ||
    process.env["APPORTEUR_CHANGEMENT_IBAN_ENABLED"] !== "true",
  "IBAN_EMPREINTE_SECRET et APPORTEUR_CHANGEMENT_IBAN_ENABLED=true absents (posés en CI par l'étape « Secrets éphémères des parcours apporteurs ») : changement de RIB refusé par le serveur",
);
test.use({ viewport: { width: 1280, height: 900 } });

const IBAN = "FR7630006000011234567890189";
const IBAN_AUTRE = "FR7630004000031234567890143";
const NU = (i: string): string => i.replace(/\s/g, "");
const AVEC_ESPACES = (i: string): string => i.replace(/(.{4})/g, "$1 ").trim();

let a: ApporteurMonde;
let b: ApporteurMonde;

test.describe.serial("@apporteur parcours 7 — RIB et masquage de l'IBAN", () => {
  test.beforeAll(() => {
    // Téléphone fictif : sans lui la section se présente en « Changer de compte » (état « sans-telephone »).
    a = apporteurMonde("rib-a", { iban: IBAN, telephone: "06 00 00 00 00" });
    b = apporteurMonde("rib-b", { iban: IBAN_AUTRE });
  });

  test("7.1 l'IBAN n'est jamais en clair : chiffré en base, masqué dans la console, absent de l'espace et des e-mails", async ({
    page,
  }) => {
    const brut = monde<{ brut: string | null }>("iban-brut", { apporteurId: a.id }).brut ?? "";
    expect(brut, "colonne IBAN renseignée").not.toBe("");
    expect(brut, "la colonne est chiffrée").not.toContain(IBAN.slice(4, 16));
    await loginAsAdmin(page);
    // La fiche s'ouvre par onglets : l'IBAN masqué est dans l'onglet « Contrat » (OngletContrat), pas dans « Dossier et pièces ».
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=contrat`, {
      waitUntil: "domcontentloaded",
    });
    const main = page.locator("main");
    await expect(main).toContainText("IBAN");
    const texte = await main.innerText();
    expect(texte).not.toContain(NU(IBAN));
    expect(texte).not.toContain(AVEC_ESPACES(IBAN));
    expect(texte).not.toContain(IBAN.slice(4)); // ni la partie numérotée entière
    expect(texte, "ni le RIB d'un autre apporteur").not.toContain(IBAN_AUTRE.slice(4));
    expect(texte, "un masque est affiché").toMatch(/•|\*|X{2,}|\d{4}\s*$/m);
    await capturer(page, "p7-01-console-iban-masque");
    // Espace : aucune page ne montre l'IBAN.
    for (const chemin of ["", "/mes-commissions", "/documents", "/aide"]) {
      await page.goto(`${a.lien}${chemin}`, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      const corps = await page.locator("body").innerText();
      expect(corps, `espace${chemin}`).not.toContain(IBAN.slice(4, 20));
    }
    await capturer(page, "p7-02-espace-sans-iban");
    // File BullMQ du Redis local : aucun e-mail ne porte l'IBAN entier.
    expect((await emailsCaptures(IBAN.slice(4, 20))).length).toBe(0);
    expect((await emailsCaptures(IBAN_AUTRE.slice(4, 20))).length).toBe(0);
  });

  test("7.2 cloisonnement (IDOR) : le lien d'un apporteur n'ouvre pas le dossier d'un autre ; la console sans session renvoie à la connexion", async ({
    page,
    browser,
  }) => {
    const jetonB = b.lien.split("/").pop()!;
    const r = await page.goto(`/apporteur/dossier/${a.id}/${jetonB}`, {
      waitUntil: "domcontentloaded",
    });
    expect(r?.status()).toBe(404);
    await expect(page.locator("body")).not.toContainText(IBAN_AUTRE.slice(4, 20));
    await capturer(page, "p7-03-idor-jeton-d-un-autre");
    const anonyme = await browser.newContext();
    const p = await anonyme.newPage();
    await p.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}`, { waitUntil: "domcontentloaded" });
    expect(p.url()).toMatch(/login/);
    await expect(p.locator("body")).not.toContainText(IBAN.slice(4, 20));
    await capturer(p, "p7-04-console-sans-session");
    await anonyme.close();
  });

  test("7.3 l'espace présente « Mon compte bancaire » (fin du compte seule) ou, sans téléphone, « Changer de compte » sans formulaire ; la console a son écran, refusé sans session", async ({
    page,
    browser,
  }) => {
    // Avec téléphone (a) : état « normal ». Seuls les 4 derniers caractères, jamais l'IBAN.
    await page.goto(a.lien, { waitUntil: "domcontentloaded" });
    await refuserCookies(page);
    const compteA = page.getByRole("region", { name: "Mon compte bancaire", exact: true });
    await expect(compteA).toBeVisible();
    await expect(compteA).toContainText(
      `Nous versons vos commissions sur le compte qui se termine par ${IBAN.slice(-4)}.`,
    );
    await expect(compteA.getByRole("button", { name: "Changer de compte" })).toBeVisible();
    const texteA = await page.locator("body").innerText();
    expect(texteA).not.toContain(NU(IBAN));
    expect(texteA).not.toContain(AVEC_ESPACES(IBAN));
    expect(texteA).not.toContain(IBAN.slice(4, 20));
    expect(texteA, "ni le RIB d'un autre apporteur").not.toContain(IBAN_AUTRE.slice(4, 20));
    await capturer(page, "p7-05-espace-mon-compte-bancaire");

    // Sans téléphone (b) : on ne peut pas le rappeler, donc aucun formulaire de changement.
    await page.goto(b.lien, { waitUntil: "domcontentloaded" });
    await refuserCookies(page);
    const compteB = page.getByRole("region", { name: "Changer de compte", exact: true });
    await expect(compteB).toBeVisible();
    await expect(compteB).toContainText("nous n'avons pas de numéro de téléphone pour vous");
    await expect(compteB.getByRole("button")).toHaveCount(0);
    await expect(page.getByLabel("Votre nouvel IBAN")).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Mon compte bancaire", exact: true }),
    ).toHaveCount(0);
    expect(await page.locator("body").innerText()).not.toContain(IBAN_AUTRE.slice(4, 20));
    await capturer(page, "p7-06-espace-sans-telephone");

    // Console : l'écran des changements de compte, et le même écran refusé sans session.
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte`, {
      waitUntil: "domcontentloaded",
    });
    const main = page.locator("main");
    await expect(
      main.getByRole("heading", { name: "Changements de compte bancaire" }),
    ).toBeVisible();
    await expect(main).not.toContainText(/erreur serveur|introuvable/i);
    // Interrupteur et secret posés en CI : aucune alerte « service éteint » / « secret absent ».
    await expect(main).not.toContainText(
      /Le service est éteint|Le secret d'empreinte n'est pas posé/,
    );
    const texteConsole = await main.innerText();
    expect(texteConsole).not.toContain(IBAN.slice(4, 20));
    expect(texteConsole).not.toContain(IBAN_AUTRE.slice(4, 20));
    await capturer(page, "p7-07-console-changements-de-compte");
    const anonyme = await browser.newContext();
    const p = await anonyme.newPage();
    await p.goto(`/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte`, {
      waitUntil: "domcontentloaded",
    });
    expect(p.url()).toMatch(/login/);
    await expect(p.locator("body")).not.toContainText("Changements de compte bancaire");
    await anonyme.close();
  });
});
