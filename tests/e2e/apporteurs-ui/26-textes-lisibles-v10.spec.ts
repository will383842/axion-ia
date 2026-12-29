// Parcours 26 — recette par l'interface du nouvel espace : aucun texte écrasé dans une colonne trop étroite.
// Trouvé le 29/12/2026 : sur ordinateur, des noms d'entreprise s'écrivaient une lettre par ligne.
// Même prérequis que les parcours 25 et 26 (serveur avec le V10 allumé, E2E_ESPACE_V10=1). Bac à sable seulement.
//
// ⚠️ Les essais marqués `test.fail` portent un défaut CONNU : ils rougissent dès qu'il est corrigé. Retirer
// alors le `test.fail` : l'essai devient la garde.
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";

const PREFIXE_E2E = "[e2e-26-textes-lisibles-v10]";
const LARGEURS = [390, 768, 1024, 1440] as const;
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_ESPACE_V10"] !== "1",
  "serveur sans le V10 allumé pour l'apporteur semé",
);

let actif: ApporteurMonde;
let autre: ApporteurMonde;
let termine: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  actif = apporteurMonde("lisible-actif");
  autre = apporteurMonde("lisible-autre");
  termine = apporteurMonde("lisible-termine");
  for (const ap of [actif, termine])
    monde("commission-due", { apporteurId: ap.id, denomination: "Transports Fictifs et Fils" });
  monde("statut", { apporteurId: termine.id, statut: "resilie" });
});

/** Un texte sur 4 lignes ou plus qui porte moins de 7 caractères par ligne ; et la page qui dépasse. */
const ecrases = (page: Page) =>
  page.evaluate(() => {
    const vus: string[] = [];
    const textes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (textes.nextNode()) {
      const texte = textes.currentNode.textContent?.trim() ?? "";
      const parent = textes.currentNode.parentElement;
      if (texte.length < 8 || !parent || !parent.checkVisibility()) continue;
      if (parent.closest(".sr-only, svg, script, style, noscript")) continue;
      const plage = document.createRange();
      plage.selectNodeContents(textes.currentNode);
      const ligne = parseFloat(getComputedStyle(parent).lineHeight) || 27;
      const lignes = Math.round(plage.getBoundingClientRect().height / ligne);
      if (lignes >= 4 && texte.length / lignes < 7) vus.push(`${texte} (${lignes} lignes)`);
    }
    const depasse = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    return depasse > 0 ? [...vus, `la page dépasse de ${depasse} px`] : vus;
  });

async function lire(page: Page, adresse: string) {
  await refuserCookies(page);
  await page.goto(adresse, { waitUntil: "load" });
  await expect(page.getByText("Transports Fictifs et Fils").first()).toBeVisible();
  const defauts: string[] = [];
  for (const width of LARGEURS) {
    await page.setViewportSize({ width, height: 900 });
    for (const d of await ecrases(page)) defauts.push(`${width} px : ${d}`);
  }
  return defauts;
}

test("@apporteur 26.lisible.a « Mes entreprises » se lit à toutes les largeurs", async ({
  page,
}) => {
  test.fail(true, "défaut connu : nom écrasé à côté de « Voir le détail » (2 colonnes)");
  expect(await lire(page, `${actif.lien}/entreprises`)).toEqual([]);
});

test("@apporteur 26.lisible.b « Mes commissions », contrat en cours, se lit à toutes les largeurs", async ({
  page,
}) => {
  test.fail(true, "défaut connu : trois colonnes dans une page trop étroite");
  expect(await lire(page, `${actif.lien}/mes-commissions`)).toEqual([]);
});

test("@apporteur 26.lisible.c « Mes commissions », contrat terminé, se lit à toutes les largeurs", async ({
  page,
}) => {
  test.fail(true, "défaut connu : trois colonnes dans la page étroite du contrat terminé");
  expect(await lire(page, `${termine.lien}/mes-commissions`)).toEqual([]);
});

test("@apporteur 26.lisible.d deux apporteurs : l'un ne lit ni l'entreprise ni le montant de l'autre", async ({
  page,
}) => {
  await refuserCookies(page);
  for (const suite of ["", "/entreprises", "/mes-commissions", "/stats", "/factures"]) {
    const reponse = await page.goto(`${autre.lien}${suite}`, { waitUntil: "load" });
    expect(reponse?.status(), suite).toBe(200);
    await expect(page.locator("body")).not.toContainText("Transports Fictifs et Fils");
    await expect(page.locator("body")).not.toContainText(/500,00\s€/);
  }
  // Le jeton de l'un avec l'identifiant de l'autre : rien ne s'ouvre.
  const jeton = autre.lien.split("/").at(-1);
  const croise = await page.goto(`/apporteur/dossier/${actif.id}/${jeton}/mes-commissions`);
  expect(croise?.status()).toBe(404);
});
