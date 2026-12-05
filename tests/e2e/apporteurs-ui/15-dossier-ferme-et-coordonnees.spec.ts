// Parcours 15 — dossiers FERMÉS (refusé, résilié) et correction des coordonnées par la console.
//
// Règle de dépôt (Williams, 04/12/2026) : `refuse` → aucune pièce ; `resilie` → SEULE l'attestation de
// vigilance URSSAF (elle sert à payer les commissions encore dues). Vérifiée ici par l'EFFET : le nombre
// de pièces en base, jamais le seul message. Correction des coordonnées (lot L8) : super_admin seul,
// confirmation avant tout changement d'e-mail ou de téléphone, demande d'IBAN ouverte fermée, anciens
// liens coupés, apporteur prévenu sur l'ancienne ET la nouvelle adresse (file locale, jamais envoyé).
//
// La fiche est découpée en six onglets (`?onglet=`). Un geste ne se cherche que dans SON onglet
// (coordonnées et dépôt : « dossier » ; messages d'envoi : « contrat »), et une ABSENCE se vérifie sur
// TOUS les onglets. Défauts D1 (dépôt offert sur une fiche refusée) et D3 (« Corriger les coordonnées »
// offert sur une fiche refusée), tracés dans docs/audits/E2E-PARCOURS-MANQUANTS-2026-12-04.md : corrigés
// dans le produit, `test.fail` retiré.
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import {
  clePiiValide,
  emailsCaptures,
  fileEmailsDisponible,
  r2Disponible,
  refuserCookies,
} from "./outillage/aides";
import {
  apporteurMonde,
  capturer,
  changementIbanOuvert,
  changerStatut,
  commissionDue,
  etatApporteur,
  type ApporteurMonde,
} from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });

const FERME = "Ce dossier est fermé : on ne peut plus y ajouter de pièce.";
const PDF = {
  name: "piece-e2e.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n% piece e2e\n%%EOF\n"),
};
const ONGLETS = ["dossier", "contrat", "activite", "echanges", "reseau", "fin"] as const;
type Onglet = (typeof ONGLETS)[number];
const fiche = (a: ApporteurMonde, onglet: Onglet = "dossier"): string =>
  `/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=${onglet}`;

/**
 * Vérifie qu'un texte n'apparaît sur AUCUN des six onglets de la fiche. Chaque onglet est ouvert
 * explicitement et on laisse passer le temps d'un morceau chargé à la demande avant d'exiger l'absence.
 */
async function absentDeTousLesOnglets(
  page: Page,
  a: ApporteurMonde,
  texte: string | RegExp,
): Promise<void> {
  for (const onglet of ONGLETS) {
    await page.goto(fiche(a, onglet), { waitUntil: "domcontentloaded" });
    await expect(page.locator("main")).toBeVisible({ timeout: 120_000 });
    await page.waitForLoadState("load");
    await page.waitForTimeout(onglet === "dossier" ? 4_000 : 1_500);
    await expect(page.getByText(texte), `onglet ${onglet}`).toHaveCount(0);
  }
}

async function ouvrir(page: Page, a: ApporteurMonde): Promise<void> {
  await refuserCookies(page);
  await loginAsAdmin(page);
  await page.goto(fiche(a), { waitUntil: "domcontentloaded" });
  await expect(page.locator("main")).toContainText("Déposer ou remplacer une pièce", {
    timeout: 120_000,
  });
}

/** Le message d'erreur du formulaire de correction (la page porte d'autres alertes : nom, annonceur de route). */
const alerteCorrection = (page: Page) =>
  page.locator("details", { hasText: "Corriger les coordonnées" }).getByRole("alert");

const statutCorrection = (page: Page) =>
  page.locator("details", { hasText: "Corriger les coordonnées" }).getByRole("status");

/** Dépose un fichier par le champ « Choisir un fichier » de la fiche (type déjà choisi). */
async function deposer(page: Page): Promise<void> {
  await page
    .locator("label", { hasText: "Choisir un fichier" })
    .locator("input[type=file]")
    .setInputFiles(PDF);
}

test.describe("@apporteur parcours 15 — dossier refusé", () => {
  test("15.1 refusé : un dépôt tenté depuis un écran devenu périmé est refusé, aucune pièce n'est ajoutée", async ({
    page,
  }) => {
    // La fiche d'un dossier refusé n'offre plus le dépôt (15.3) : on ouvre donc l'écran quand le dossier
    // est encore ouvert, on le refuse en base, puis on dépose. C'est le SERVEUR qui doit refuser seul.
    const a = apporteurMonde("refuse", { statut: "signe" });
    await ouvrir(page, a);
    changerStatut(a.id, "refuse");
    await deposer(page);
    await expect(page.getByText(FERME)).toBeVisible();
    expect(etatApporteur(a.id).nbPieces).toBe(0);
    await capturer(page, "15-refuse-depot");
  });

  test("15.2 refusé : plus rien n'est envoyé depuis la fiche, et le lien de l'espace est mort", async ({
    page,
  }) => {
    const a = apporteurMonde("refuse2", { statut: "refuse" });
    await refuserCookies(page);
    await loginAsAdmin(page);
    // Le message d'envoi est porté par l'onglet « Contrat ».
    await page.goto(fiche(a, "contrat"), { waitUntil: "domcontentloaded" });
    await expect(page.locator("main")).toContainText(
      "Dossier refusé : plus rien ne peut être envoyé depuis cette fiche.",
      { timeout: 120_000 },
    );
    // Et le bouton d'envoi n'existe sur AUCUN onglet.
    await absentDeTousLesOnglets(page, a, /Envoyer le lien de son espace/);
    const r = await page.goto(a.lien, { waitUntil: "domcontentloaded" });
    expect(r?.status()).toBe(404);
    await expect(page.locator("body")).toContainText("Ce lien ne fonctionne plus");
  });

  // DÉFAUT 1 (docs/audits/E2E-PARCOURS-MANQUANTS-2026-12-04.md), corrigé : la fiche d'un dossier refusé
  // offrait le dépôt de pièce ; le serveur le refuse, l'écran promettait pourtant « La pièce déposée
  // reste à vérifier ».
  test("15.3 refusé : la fiche ne propose pas un dépôt que le serveur refuse", async ({ page }) => {
    const a = apporteurMonde("refuse3", { statut: "refuse" });
    const temoin = apporteurMonde("refuse3-temoin");
    await refuserCookies(page);
    await loginAsAdmin(page);
    // Témoin : sur un dossier ouvert, la zone de dépôt (chargée à la demande) finit par apparaître. Sans ce
    // témoin, « zéro zone de dépôt » serait vrai simplement parce qu'elle n'est pas encore chargée.
    await page.goto(fiche(temoin), { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Déposer ou remplacer une pièce")).toHaveCount(1, {
      timeout: 120_000,
    });
    await page.goto(fiche(a), { waitUntil: "domcontentloaded" });
    await expect(page.locator("main")).toContainText("Identité et activité", {
      timeout: 120_000,
    });
    // Pas d'attente réseau : le témoin a déjà chargé le morceau de la zone de dépôt (même session,
    // mis en cache), donc son absence ici ne tient pas à un chargement en cours. On attend l'élément
    // précis qui dit que la fiche est rendue (ci-dessus), pas « le réseau est calme ».
    // 🔑 Mais « rendue » n'est pas « hydratée » : la zone de dépôt est un morceau chargé à la demande
    // (`dynamic`) et apparaît APRÈS le texte de la fiche. Mesuré en CI (Gate B, 1re passe à froid) :
    // l'absence était vue avant son arrivée, et le test réussissait pour la mauvaise raison (« Expected
    // to fail, but passed »). On laisse donc passer le temps qu'elle mettrait, puis on exige son absence.
    await absentDeTousLesOnglets(page, a, "Déposer ou remplacer une pièce");
  });
});

test.describe("@apporteur parcours 15 — contrat résilié", () => {
  test("15.4 résilié : une pièce d'identité est refusée, rien n'est ajouté", async ({ page }) => {
    const a = apporteurMonde("resilie", { statut: "resilie" });
    await ouvrir(page, a);
    await deposer(page);
    await expect(page.getByText(FERME)).toBeVisible();
    expect(etatApporteur(a.id).nbPieces).toBe(0);
  });

  test("15.4b résilié : l'attestation de vigilance est acceptée", async ({ page }) => {
    test.skip(
      !r2Disponible(),
      "R2_* absent (Gate B n'a pas de stockage R2) : l'acceptation d'une pièce écrit dans R2",
    );
    const a = apporteurMonde("resilie-vigilance", { statut: "resilie" });
    await ouvrir(page, a);
    // Vigilance : la seule pièce encore admise — la date de délivrance est exigée.
    await page
      .getByLabel("Type de pièce")
      .selectOption({ label: "Attestation URSSAF de vigilance" });
    await page.getByLabel("Date de délivrance").fill(new Date().toISOString().slice(0, 10));
    await deposer(page);
    await expect
      .poll(() => etatApporteur(a.id).pieces, { timeout: 60_000 })
      .toEqual(["vigilance:deposee"]);
    await capturer(page, "15-resilie-vigilance");
  });

  test("15.5 résilié sans argent dû : l'espace de l'apporteur est fermé (lien mort)", async ({
    page,
  }) => {
    const a = apporteurMonde("resilie2", { statut: "resilie" });
    const r = await page.goto(a.lien, { waitUntil: "domcontentloaded" });
    expect(r?.status()).toBe(404);
    await expect(page.locator("body")).toContainText("Ce lien ne fonctionne plus");
  });

  test("15.6 résilié avec une commission due : l'espace s'ouvre en mode restreint, sans menu", async ({
    page,
  }) => {
    const a = apporteurMonde("resilie3", { statut: "resilie" });
    commissionDue(a.id);
    const r = await page.goto(a.lien, { waitUntil: "domcontentloaded" });
    expect(r?.status()).toBe(200);
    const corps = page.locator("body");
    await expect(corps).toContainText("Vos commissions restent dues");
    await expect(corps).toContainText("Attestation URSSAF de vigilance");
    // Pas de menu complet : la fiche n'est plus active dans le réseau.
    await expect(page.getByRole("navigation", { name: "Navigation de l'espace" })).toHaveCount(0);
    // Les autres onglets du dossier restent fermés.
    const entreprises = await page.goto(`${a.lien}/entreprises`, { waitUntil: "domcontentloaded" });
    expect(entreprises?.status()).toBe(404);
    await capturer(page, "15-resilie-espace-restreint");
  });

  // Ex-DÉFAUT 2, corrigé par #2976 : le mode restreint offre aussi le dépôt du justificatif d'immatriculation ; la règle
  // (`depotAutorise`) ne laisse passer que la vigilance — le serveur refuserait le Kbis.
  test("15.7 résilié avec argent dû : l'espace n'offre QUE le dépôt de la vigilance", async ({
    page,
  }) => {
    const a = apporteurMonde("resilie4", { statut: "resilie" });
    commissionDue(a.id);
    await page.goto(a.lien, { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText("Vos commissions restent dues");
    await expect(page.locator("body")).not.toContainText("Justificatif d'immatriculation");
    await expect(page.locator("input[type=file]")).toHaveCount(1);
  });
});

test.describe.serial("@apporteur parcours 15 — correction des coordonnées (super_admin)", () => {
  let a: ApporteurMonde;
  let autre: ApporteurMonde;

  test.beforeAll(() => {
    a = apporteurMonde("coord");
    autre = apporteurMonde("coord-autre");
  });

  async function ouvrirCorrection(page: Page, cible: ApporteurMonde = a): Promise<void> {
    await refuserCookies(page);
    await loginAsAdmin(page);
    await page.goto(fiche(cible), { waitUntil: "domcontentloaded" });
    await page.getByText("Corriger les coordonnées").click();
  }

  test("15.8 l'adresse seule : enregistrée sans confirmation, e-mail et lien inchangés, rien n'est envoyé", async ({
    page,
  }) => {
    const avant = etatApporteur(a.id);
    await ouvrirCorrection(page);
    await page.getByLabel("Adresse", { exact: true }).fill("8 avenue des Essais 69003 Lyon");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).first().click();
    await expect(statutCorrection(page)).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    const apres = etatApporteur(a.id);
    expect(apres.adresse).toBe("8 avenue des Essais 69003 Lyon");
    expect(apres.email).toBe(avant.email);
    expect(apres.versionLien).toBe(avant.versionLien);
  });

  test("15.9 un téléphone invalide est refusé, rien ne change", async ({ page }) => {
    const avant = etatApporteur(a.id);
    await ouvrirCorrection(page);
    await page.getByLabel("Téléphone", { exact: true }).fill("abc");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).first().click();
    // Un changement de téléphone demande confirmation ; le refus de format vient du serveur.
    await page.getByRole("button", { name: "Oui, corriger" }).click();
    await expect(alerteCorrection(page)).toContainText("Ce numéro de téléphone n'est pas valide");
    expect(etatApporteur(a.id).telephone).toBe(avant.telephone);
  });

  test("15.10 une adresse e-mail déjà prise par un autre apporteur est refusée", async ({
    page,
  }) => {
    const avant = etatApporteur(a.id);
    await ouvrirCorrection(page);
    await page.getByLabel("E-mail", { exact: true }).fill(autre.email);
    await page.getByRole("button", { name: "Enregistrer", exact: true }).first().click();
    await page.getByRole("button", { name: "Oui, corriger" }).click();
    await expect(alerteCorrection(page)).toContainText(
      "Cette adresse e-mail est déjà utilisée par un autre apporteur.",
    );
    expect(etatApporteur(a.id).email).toBe(avant.email);
    expect(etatApporteur(a.id).versionLien).toBe(avant.versionLien);
  });

  test("15.11 « Revenir » à la confirmation : rien n'est modifié", async ({ page }) => {
    const avant = etatApporteur(a.id);
    await ouvrirCorrection(page);
    await page.getByLabel("E-mail", { exact: true }).fill(`jamais.${Date.now()}@exemple.invalid`);
    await page.getByRole("button", { name: "Enregistrer", exact: true }).first().click();
    await expect(page.getByRole("alertdialog")).toContainText("Ce qui va se passer");
    await page.getByRole("button", { name: "Revenir" }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    expect(etatApporteur(a.id)).toEqual(avant);
  });

  test("15.12 e-mail changé : demande d'IBAN fermée, anciens liens coupés, ancienne ET nouvelle adresse prévenues", async ({
    page,
  }) => {
    test.skip(
      !clePiiValide(),
      "PII_ENCRYPTION_KEY factice en Gate B : l'IBAN fictif ne peut pas être chiffré",
    );
    test.skip(
      !fileEmailsDisponible(),
      "file BullMQ éteinte en Gate B (BULLMQ_DISABLED=true) : les deux avis ne peuvent pas être mis en file",
    );
    changementIbanOuvert(a.id);
    const avant = etatApporteur(a.id);
    expect(avant.nbChangementsIbanOuverts).toBe(1);
    const nouveau = `nouveau.${Date.now()}@exemple.invalid`;
    await ouvrirCorrection(page);
    await page.getByLabel("E-mail", { exact: true }).fill(nouveau);
    await page.getByRole("button", { name: "Enregistrer", exact: true }).first().click();
    await expect(page.getByRole("alertdialog")).toContainText("l'ancienne ET la nouvelle adresse");
    await capturer(page, "15-coordonnees-confirmation");
    await page.getByRole("button", { name: "Oui, corriger" }).click();
    await expect(statutCorrection(page)).toBeVisible({ timeout: 60_000 });
    const apres = etatApporteur(a.id);
    expect(apres.email).toBe(nouveau);
    expect(apres.versionLien).toBe(avant.versionLien + 1);
    expect(apres.nbChangementsIbanOuverts).toBe(0);
    // L'ancien lien d'accès à l'espace est mort.
    const r = await page.goto(a.lien, { waitUntil: "domcontentloaded" });
    expect(r?.status()).toBe(404);
    // Deux avis en file : un pour chaque adresse (jamais envoyés).
    await expect
      .poll(async () => (await emailsCaptures(avant.email!)).length, { timeout: 30_000 })
      .toBeGreaterThan(0);
    expect((await emailsCaptures(nouveau)).length).toBeGreaterThan(0);
  });

  // La fiche d'un dossier refusé ne se corrige plus : le serveur le dit (15.14 : l'écran ne l'offre plus).
  // On ouvre le formulaire quand le dossier est encore ouvert, on le refuse en base, puis on enregistre :
  // c'est le SERVEUR qui doit refuser seul.
  test("15.13 refusé : la correction est refusée par le serveur, rien ne change", async ({
    page,
  }) => {
    const r = apporteurMonde("coord-refuse");
    await ouvrirCorrection(page, r);
    changerStatut(r.id, "refuse");
    const avant = etatApporteur(r.id);
    await page.getByLabel("Adresse", { exact: true }).fill("1 rue Fermée 75001 Paris");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).first().click();
    await expect(alerteCorrection(page)).toContainText("ses coordonnées ne se corrigent plus");
    expect(etatApporteur(r.id)).toEqual(avant);
  });

  test("15.14 refusé : la fiche ne propose pas une correction que le serveur refuse", async ({
    page,
  }) => {
    const r = apporteurMonde("coord-refuse2", { statut: "refuse" });
    await refuserCookies(page);
    await loginAsAdmin(page);
    await page.goto(fiche(r), { waitUntil: "domcontentloaded" });
    await expect(page.locator("main")).toContainText("Identité et activité", { timeout: 120_000 });
    await absentDeTousLesOnglets(page, r, "Corriger les coordonnées");
  });
});
