// E-MAILS DE LA DÉCLARATION AUX COMMISSIONS, PAR L'ÉCRAN : réservation (accusé à l'apporteur, alerte interne),
// rendez-vous tenu (validation), commission qualifiée → autofacture jointe, « Virement fait », suspension
// de commission contestée. Worker local → puits SMTP ; l'horloge est simulée par `monde.ts`.
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { aujourdhuiParis, refuserCookies, siretDe } from "../apporteurs-ui/outillage/aides";
import {
  apporteurMonde,
  localParis,
  monde,
  sirenFictif,
} from "../apporteurs-ui/outillage/campagne";
import {
  aucunMail,
  attendreMail,
  capturerMail,
  CAPTURES_EMAILS,
  mailsDe,
  verifierMail,
  viderLimiteurs,
} from "./outillage/puits";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });
test.describe.configure({ timeout: 600_000 });
test.beforeEach(async () => {
  await viderLimiteurs();
});

const MS_JOUR = 86_400_000;

async function declarer(page: Page, lien: string, siren: string, nom: string): Promise<void> {
  await page.goto(`${lien}/entreprises`, { waitUntil: "domcontentloaded" });
  await refuserCookies(page);
  await page
    .getByLabel("Numéro SIRET de l'établissement", { exact: false })
    .first()
    .fill(siretDe(siren));
  await page.getByLabel("Nom de l'entreprise", { exact: false }).first().fill(nom);
  await page.locator('input[name="personneNom"]').fill("Dupont Fictif");
  await page.locator('input[name="personneFonction"]').fill("Directrice");
  await page.locator('input[name="personneEmail"]').fill("contact.fictif@exemple.invalid");
  await page.locator('input[name="personneTelephone"]').fill("0639980001");
  await page.locator('input[name="dateContact"]').fill(aujourdhuiParis());
  // Un clic avant l'hydratation est perdu : on le rejoue tant que l'écran n'a pas répondu.
  await expect(async () => {
    await page.getByRole("button", { name: "Déclarer cette entreprise" }).click();
    await expect(page.getByText("Déclaration reçue")).toBeVisible({ timeout: 8000 });
  }).toPass({ timeout: 90_000 });
}

test("3.1 déclaration : alerte INTERNE « entreprise déclarée » ; rien d'automatique vers l'apporteur", async ({
  page,
  browser,
}) => {
  const ap = apporteurMonde("decl");
  const nom = `Boulangerie Courrier ${Date.now()}`;
  await declarer(page, ap.lien, sirenFictif(), nom);
  const interne = await attendreMail("contact@axion-ia.com", /Entreprise déclarée/i, 60_000);
  await verifierMail(interne, { interne: true, contient: [nom.split(" ")[0]!] });
  await capturerMail(browser, interne, "31-declaration-alerte-interne");
  await aucunMail(ap.email, /./, 6000);
});

const REPONSES: { label: string; cle: string; objet: RegExp }[] = [
  { label: "✅ Bien reçu", cle: "bien-recu", objet: /./ },
  { label: "🔁 Déjà connue", cle: "deja-connue", objet: /./ },
  { label: "⛔ Pas disponible", cle: "pas-disponible", objet: /./ },
  { label: "🚫 Hors champ", cle: "hors-champ", objet: /./ },
];
for (const r of REPONSES) {
  test(`3.1b console « ${r.label} » : e-mail(s) à l'apporteur (et à l'entreprise) avec habillage commun`, async ({
    page,
    browser,
  }) => {
    const ap = apporteurMonde("rep");
    const nom = `Entreprise ${r.cle} ${Date.now()}`;
    await declarer(page, ap.lien, sirenFictif(), nom);
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/entreprises`, {
      waitUntil: "domcontentloaded",
    });
    const carte = page.locator("article, li").filter({ hasText: nom }).first();
    await expect(carte).toBeVisible({ timeout: 60_000 });
    await expect(async () => {
      await carte.getByRole("button", { name: r.label }).click();
      await expect(carte.getByRole("button", { name: "Voir les e-mails avant envoi" })).toBeVisible(
        { timeout: 4000 },
      );
    }).toPass({ timeout: 60_000 });
    await carte.getByRole("button", { name: "Voir les e-mails avant envoi" }).click();
    await page.screenshot({
      path: `${CAPTURES_EMAILS}/31b-${r.cle}-apercu-console.png`,
      fullPage: true,
    });
    await carte.getByRole("button", { name: /^Envoyer( les \d+ e-mails)?$/ }).click();
    const m = await attendreMail(ap.email, r.objet, 90_000);
    await verifierMail(m, { habillage: true });
    test.info().annotations.push({
      type: `objet ${r.cle}`,
      description: `${m.objet} — pièces jointes : ${m.pj.map((p) => p.nom).join(", ") || "aucune"}`,
    });
    await capturerMail(browser, m, `31b-${r.cle}-apporteur`);
    const c = await mailsDe("contact.fictif@exemple.invalid");
    test.info().annotations.push({
      type: `e-mail à l'entreprise (${r.cle})`,
      description: c.length ? c.at(-1)!.objet : "aucun",
    });
  });
}

test("3.2 rendez-vous tenu saisi à la main : e-mail de validation / attribution à l'apporteur", async ({
  page,
  browser,
}) => {
  const ap = apporteurMonde("rdv");
  const nom = `Entreprise Tenue ${Date.now()}`;
  await declarer(page, ap.lien, sirenFictif(), nom);
  const avant = (await mailsDe(ap.email)).at(-1)?.n ?? -1;
  const p = monde<{ id: string }>("presentation-de", { apporteurId: ap.id });
  monde("reculer-reservation", { presentationId: p.id, jours: 2 });
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/entreprises`, { waitUntil: "domcontentloaded" });
  await page.getByText("Saisir un rendez-vous à la main").click();
  const valeur = await page
    .locator('select[name="presentationId"] option', { hasText: nom })
    .first()
    .getAttribute("value");
  await page.locator('select[name="presentationId"]').selectOption(valeur!);
  await page.getByLabel("Type").selectOption("telephone");
  await page.locator('form input[name="tenuLe"]').last().fill(localParis(-3_600_000));
  await page.locator('form input[name="prisLe"]').last().fill(localParis(-MS_JOUR));
  await page.locator('form input[name="motif"]').last().fill("appel noté (test)");
  await expect(async () => {
    await page.getByRole("button", { name: "Enregistrer : il a eu lieu" }).click();
    await expect(page.getByRole("button", { name: "Oui, enregistrer : il a eu lieu" })).toBeVisible(
      { timeout: 6000 },
    );
  }).toPass({ timeout: 90_000 });
  await page.getByRole("button", { name: "Oui, enregistrer : il a eu lieu" }).click();
  await expect(page.locator("main"))
    .toContainText("Entreprise validée", { timeout: 60_000 })
    .catch(async (e) => {
      await page.screenshot({ path: `${CAPTURES_EMAILS}/32-echec-validation.png`, fullPage: true });
      const retours = await page.locator('[role="alert"], [role="status"]').allInnerTexts();
      throw new Error(
        `validation sans message « Entreprise validée » ; retours affichés : ${retours.join(" | ")}\n${e}`,
      );
    });
  const m = await attendreMail(ap.email, /./, 90_000, avant);
  await verifierMail(m, { habillage: true, sansPj: true });
  test.info().annotations.push({ type: "objet", description: m.objet });
  await capturerMail(browser, m, "32-rendez-vous-valide");
});

test("3.3 commission qualifiée → AUTOFACTURE jointe (PDF non vide) ; « Virement fait » → e-mail de virement", async ({
  page,
  browser,
}) => {
  const ap = apporteurMonde("comm");
  monde("identite-of");
  const c = monde<{ denomination: string }>("commande", {
    apporteurId: ap.id,
    activite: "formation",
    montantHtCents: 150_000,
  });
  monde("passage-horaire");
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/commissions?statut=a_qualifier`, {
    waitUntil: "domcontentloaded",
  });
  const carte = page.locator("article", { hasText: c.denomination }).first();
  await expect(carte).toBeVisible({ timeout: 30_000 });
  await carte.getByLabel("Palier de formation").selectOption({ index: 1 });
  await carte.getByRole("button", { name: "Qualifier" }).click();
  await expect
    .poll(() => monde<{ statut: string }[]>("commissions", { apporteurId: ap.id })[0]!.statut, {
      timeout: 60_000,
    })
    .toBe("due");
  monde("passage-horaire");
  const auto = await attendreMail(ap.email, /facture|commission/i, 90_000);
  await verifierMail(auto, { habillage: true, pj: [/AXI-APP|facture|autofacture/i] });
  await capturerMail(browser, auto, "33-commission-autofacture");
  const numero = monde<{ autofactureNumero: string }[]>("commissions", { apporteurId: ap.id })[0]!
    .autofactureNumero;
  const avant = (await mailsDe(ap.email)).at(-1)!.n;
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/commissions?statut=due`, {
    waitUntil: "domcontentloaded",
  });
  const ligne = page.locator("li", { hasText: numero }).first();
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/34-console-virement-a-faire.png`,
    fullPage: true,
  });
  await expect(async () => {
    await ligne.getByLabel(/Quatre derniers caractères de l'IBAN/).fill("0189");
    await ligne.getByLabel(/Virement de .* fait/).check();
    await ligne.getByRole("button", { name: "Virement fait" }).click();
    await expect
      .poll(() => monde<{ statut: string }[]>("commissions", { apporteurId: ap.id })[0]!.statut, {
        timeout: 10_000,
      })
      .toBe("versee");
  })
    .toPass({ timeout: 90_000 })
    .catch(async (e) => {
      await page.screenshot({ path: `${CAPTURES_EMAILS}/34-echec-virement.png`, fullPage: true });
      throw new Error(
        `« Virement fait » sans effet. Texte de la ligne : ${(await ligne.innerText()).slice(0, 600)}\n${e}`,
      );
    });
  const v = await attendreMail(ap.email, /vir(ée|ement)/i, 90_000, avant);
  await verifierMail(v, { habillage: true });
  await capturerMail(browser, v, "34-virement-fait");
});

test("3.4 commission contestée par le client : « Suspendre » → e-mail de suspension", async ({
  page,
  browser,
}) => {
  const ap = apporteurMonde("susp");
  monde("identite-of");
  const c = monde<{ denomination: string }>("commande", {
    apporteurId: ap.id,
    activite: "formation",
    montantHtCents: 150_000,
  });
  monde("passage-horaire");
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/commissions?statut=a_qualifier`, {
    waitUntil: "domcontentloaded",
  });
  const carte = page.locator("article", { hasText: c.denomination }).first();
  await expect(carte).toBeVisible({ timeout: 30_000 });
  await carte.getByText(/Le client conteste par écrit : suspendre/).click();
  await carte.getByLabel("Contestation du client").fill("Courrier du client du 3 décembre (test)");
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/35-suspension-formulaire.png`,
    fullPage: true,
  });
  await carte.getByRole("button", { name: "Suspendre la commission" }).click();
  const m = await attendreMail(ap.email, /suspen/i, 90_000);
  await verifierMail(m, { habillage: true });
  await capturerMail(browser, m, "35-commission-suspendue");
});
