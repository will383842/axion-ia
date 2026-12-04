// E-MAILS DE FIN DE VIE, PAR L'ÉCRAN : résiliation (envoyée / non partie), manquement, adresse en erreur,
// opposition, effacement (rien ne part, et la console le DIT). Worker local → puits SMTP.
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { aujourdhuiParis, semer } from "../apporteurs-ui/outillage/aides";
import {
  monde as mondeUi,
  apporteurMonde,
  capturer,
  sirenFictif,
} from "../apporteurs-ui/outillage/campagne";
import {
  aucunMail,
  attendreMail,
  capturerMail,
  CAPTURES_EMAILS,
  mailsDe,
  mondeEmails,
  viderLimiteurs,
  verifierMail,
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

async function notifierResiliation(
  page: import("@playwright/test").Page,
  id: string,
): Promise<void> {
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${id}`, { waitUntil: "domcontentloaded" });
  await page.getByText("Résilier le contrat").first().click();
  await page.getByLabel("Date de la notification écrite").fill(aujourdhuiParis());
  await page.getByLabel("Je confirme la résiliation de ce contrat.").check();
  await page.getByRole("button", { name: "Notifier la résiliation" }).click();
  await expect(page.locator("main")).toContainText("Résiliation notifiée", { timeout: 60_000 });
}

test("2.1 résiliation notifiée : e-mail « résiliation notifiée » (habillage commun, date d'effet)", async ({
  page,
  browser,
}) => {
  const a = semer("resil-ok");
  await notifierResiliation(page, a.id);
  const m = await attendreMail(a.email, /résili/i);
  await verifierMail(m, { habillage: true, contient: [/30 jours|juillet|janvier|\d{4}/] });
  test.info().annotations.push({
    type: "pièces jointes",
    description: m.pj.map((p) => `${p.nom} (${p.taille} o)`).join(", ") || "aucune",
  });
  await capturerMail(browser, m, "21-resiliation-notifiee");
});

test("2.2 résiliation, adresse EN ERREUR : rien ne part, la fiche dit « l'e-mail n'est pas parti » et propose le renvoi", async ({
  page,
}) => {
  const a = semer("resil-rebond");
  mondeEmails("rebond-dur", a.email);
  await notifierResiliation(page, a.id);
  await expect(page.locator("main")).toContainText("L'e-mail de notification n'est pas parti", {
    timeout: 30_000,
  });
  await expect(page.getByRole("button", { name: "Renvoyer l'e-mail maintenant" })).toBeVisible();
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/22-resiliation-non-partie-fiche.png`,
    fullPage: true,
  });
  await aucunMail(a.email, /./);
});

test("2.3 résiliation, personne qui s'est OPPOSÉE (désinscription) : l'avis CONTRACTUEL part quand même (l'opposition ne vise que la sollicitation)", async ({
  page,
  browser,
}) => {
  const a = semer("resil-oppose");
  mondeEmails("opposition", a.email);
  await notifierResiliation(page, a.id);
  const m = await attendreMail(a.email, /résili/i);
  await verifierMail(m, { habillage: true });
  await capturerMail(browser, m, "23-resiliation-malgre-opposition");
  test.info().annotations.push({
    type: "à confirmer par Will",
    description:
      "un avis de résiliation (obligation contractuelle) part malgré l'opposition ; la règle de `verdict-envoi.ts` ne bloque que les sollicitations. Comportement jugé voulu, non modifié.",
  });
});

test("2.4 résiliation, demande d'EFFACEMENT : rien ne part", async ({ page }) => {
  const a = semer("resil-efface");
  mondeEmails("effacement", a.email);
  await notifierResiliation(page, a.id);
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/24-resiliation-effacement-fiche.png`,
    fullPage: true,
  });
  const corps = await page.locator("main").innerText();
  test.info().annotations.push({
    type: "fiche après effacement",
    description: /pas parti|écart|effacement|n'est pas/i.test(corps)
      ? "la fiche signale l'absence d'envoi"
      : "la fiche NE signale PAS l'absence d'envoi",
  });
  await aucunMail(a.email, /./);
});

test("2.5 manquement constaté (art. 4.5 bis) : e-mail « manquement » avec les faits", async ({
  page,
  browser,
}) => {
  const ap = apporteurMonde("manq");
  const c = mondeUi<{ presentationId: string; denomination: string }>("commande", {
    apporteurId: ap.id,
    activite: "formation",
    montantHtCents: 150_000,
    payee: false,
  });
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/entreprises?onglet=toutes`, {
    waitUntil: "domcontentloaded",
  });
  const carte = page.locator("article, li").filter({ hasText: c.denomination }).first();
  await expect(carte).toBeVisible({ timeout: 60_000 });
  await carte
    .locator("summary", { hasText: /^Actions$/ })
    .first()
    .click();
  await carte
    .getByText(/Manquement ou fraude/)
    .first()
    .click();
  await carte.getByLabel(/Les faits/).fill("Le contact a été présenté sous un faux nom (test).");
  await carte.getByLabel(/Je confirme : rien n'est supprimé/).check();
  await page.screenshot({
    path: `${CAPTURES_EMAILS}/25-manquement-formulaire.png`,
    fullPage: true,
  });
  await carte.getByRole("button", { name: "Constater le manquement" }).click();
  const m = await attendreMail(ap.email, /manquement/i);
  await verifierMail(m, { habillage: true, contient: [/faux nom/] });
  await capturerMail(browser, m, "25-manquement");
  void c;
  void capturer;
  void sirenFictif;
  void mailsDe;
});
