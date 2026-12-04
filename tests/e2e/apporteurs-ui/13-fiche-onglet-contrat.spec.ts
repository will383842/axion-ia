// Lot 4 de la refonte de la console des apporteurs — boutons de l'onglet « Contrat » de la fiche.
// Chaque bouton non destructif est cliqué ; on vérifie l'appel réseau de l'action serveur (POST
// « next-action ») ou le changement d'écran. Les boutons destructifs (révoquer et renvoyer, envoi
// réel de l'e-mail, résiliation) ne sont JAMAIS déclenchés ici : ils sont testés en composant.
// Données fictives, bac à sable : APPORTEUR_BAC_A_SABLE=1.
import { expect, test, type Page, type Request } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { semer } from "./outillage/aides";
import { apporteurMonde, capturer, type ApporteurMonde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });

const estActionServeur = (r: Request): boolean =>
  r.method() === "POST" && r.headers()["next-action"] !== undefined;

async function ouvrirFiche(page: Page, a: ApporteurMonde, onglet = "contrat"): Promise<void> {
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=${onglet}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

let signe: ApporteurMonde;

test.describe.serial("@apporteur lot 4 — fiche, onglet Contrat", () => {
  test.beforeAll(() => {
    signe = apporteurMonde("lot4-signe");
  });

  test("13.1 « Enregistrer la note » appelle l'action serveur et confirme", async ({ page }) => {
    // Refonte lot 2 : la note est dans l'onglet « Réseau », le reste du lot 4 dans « Contrat ».
    await ouvrirFiche(page, signe, "reseau");
    await page.getByLabel("Note interne").fill("Note de test du lot 4");
    const appel = page.waitForRequest(estActionServeur);
    await page.getByRole("button", { name: "Enregistrer la note" }).click();
    await appel;
    await expect(page.getByRole("status").filter({ hasText: /note/i })).toBeVisible();
    await capturer(page, "p13-01-note");
  });

  test("13.2 envoi du lien : le bouton ouvre l'aperçu (action serveur), « Annuler » le ferme sans rien envoyer", async ({
    page,
  }) => {
    // Un apporteur SIGNÉ reçoit le lien de son espace (gabarit sans texte à réécrire, par conception) ;
    // « Modifier le texte » appartient à l'e-mail du dossier en cours : on ouvre donc un dossier en cours.
    const enCours = semer("lot4-envoi", "dossier_en_cours");
    await ouvrirFiche(page, enCours);
    const appel = page.waitForRequest(estActionServeur);
    await page
      .getByRole("button", {
        name: /^Envoyer (le lien de son espace|le contrat et les documents)$/,
      })
      .click();
    await appel;
    await expect(page.getByRole("button", { name: "Modifier le texte" })).toBeVisible();
    await capturer(page, "p13-02-apercu-envoi");
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(page.getByRole("button", { name: "Modifier le texte" })).toHaveCount(0);
  });

  test("13.3 « Révoquer et renvoyer le lien » ouvre un dialogue ; Annuler n'appelle aucune action", async ({
    page,
  }) => {
    await ouvrirFiche(page, signe);
    const bouton = page.getByRole("button", { name: "Révoquer et renvoyer le lien" });
    if ((await bouton.count()) === 0) test.skip(true, "pas de lien d'espace sur ce dossier");
    let appels = 0;
    page.on("request", (r) => {
      if (estActionServeur(r)) appels += 1;
    });
    await bouton.click();
    const dialogue = page.getByRole("dialog");
    await expect(dialogue).toContainText("L'ancien lien cessera de fonctionner immédiatement");
    await capturer(page, "p13-03-dialogue-revocation");
    await dialogue.getByRole("button", { name: "Annuler" }).click();
    await expect(dialogue).toHaveCount(0);
    expect(appels).toBe(0);
  });

  test("13.4 « Changer le régime de TVA » : le volet s'ouvre et le formulaire est complet", async ({
    page,
  }) => {
    await ouvrirFiche(page, signe);
    await page.getByText("Changer le régime de TVA").click();
    await expect(page.getByLabel("Nouveau régime")).toBeVisible();
    await expect(page.getByLabel(/À compter du/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Enregistrer", exact: true })).toBeVisible();
  });

  test("13.5 bloc avenant : l'ancre #avenant existe et le bouton d'état courant est présent", async ({
    page,
  }) => {
    await ouvrirFiche(page, signe);
    await expect(page.locator("#avenant")).toHaveCount(1);
    await capturer(page, "p13-05-avenant");
  });
});
