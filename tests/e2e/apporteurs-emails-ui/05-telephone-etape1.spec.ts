// B — Téléphone saisi à l'étape 1 mais affiché « — » en console : reproduction par l'écran.
// Deux variantes : saisie IMMÉDIATE (avant hydratation de React, comme les specs 01 à 04) et saisie APRÈS hydratation.
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { CAPTURES_EMAILS, mondeEmails, viderLimiteurs } from "./outillage/puits";
import { cookies, creerDossier, remplir } from "./outillage/parcours";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });
test.describe.configure({ timeout: 600_000 });

const lire = (email: string): string | null =>
  (
    JSON.parse(mondeEmails("lire-telephone", email).trim().split("\n").pop()!) as {
      telephone: string | null;
    }
  ).telephone;

async function etape1(page: Page, lien: string, attendreHydratation: boolean): Promise<string> {
  await viderLimiteurs();
  await page.context().clearCookies();
  await page.goto(lien, { waitUntil: "domcontentloaded" });
  await cookies(page);
  if (attendreHydratation) await page.waitForLoadState("networkidle");
  await page.getByLabel("Téléphone").fill("0612345678");
  const valeurAvantClic = await page.getByLabel("Téléphone").inputValue();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("heading", { name: "Votre activité" })).toBeVisible({
    timeout: 60_000,
  });
  return valeurAvantClic;
}

for (const [nom, hydrate] of [
  ["B1 saisie IMMÉDIATE (avant hydratation)", false],
  ["B2 saisie APRÈS hydratation", true],
] as const) {
  test(nom, async ({ page }) => {
    const d = await creerDossier(page, hydrate ? "TelApres" : "TelAvant");
    const vu = await etape1(page, d.lien, hydrate);
    const enBase = lire(d.email);
    test.info().annotations.push({
      type: nom,
      description: `valeur du champ avant « Continuer » = « ${vu} » ; enregistré en base = ${JSON.stringify(enBase)}`,
    });
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${d.id}`, { waitUntil: "domcontentloaded" });
    const ligne = page.locator("div", { hasText: /^Téléphone/ }).last();
    const texte = (await ligne.innerText()).replace(/\s+/g, " ");
    test.info().annotations.push({ type: "fiche console", description: texte });
    await page.screenshot({
      path: `${CAPTURES_EMAILS}/b-telephone-${hydrate ? "apres" : "avant"}.png`,
      fullPage: true,
    });
    console.warn(
      `RESULTAT ${nom} :: champ="${vu}" base=${JSON.stringify(enBase)} fiche="${texte}"`,
    );
    expect(vu).toBe("0612345678");
  });
}

test("B3 parcours complet jusqu'à la signature, puis fiche console", async ({ page }) => {
  const d = await creerDossier(page, "TelSigne");
  await remplir(page, d, true);
  const enBase = lire(d.email);
  await page.waitForTimeout(20_000);
  const enBaseApres20s = lire(d.email);
  console.warn(`RESULTAT B3 base+20s=${JSON.stringify(enBaseApres20s)}`);
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${d.id}`, { waitUntil: "domcontentloaded" });
  const texte = (
    await page
      .locator("div", { hasText: /^Téléphone/ })
      .last()
      .innerText()
  ).replace(/\s+/g, " ");
  await page.screenshot({ path: `${CAPTURES_EMAILS}/b-telephone-signe.png`, fullPage: true });
  console.warn(`RESULTAT B3 :: base=${JSON.stringify(enBase)} fiche="${texte}"`);
});

test("B4 téléphone relevé en base à chaque étape (étape 2 enregistrée, pièces, signature)", async ({
  page,
}) => {
  const d = await creerDossier(page, "TelEtapes");
  await remplir(page, d, false); // jusqu'aux pièces (étape 2 enregistrée)
  const apresActivite = lire(d.email);
  await page.getByRole("button", { name: "Continuer" }).click();
  const cases = page.locator('input[type="checkbox"]');
  for (let i = 0; i < (await cases.count()); i++) await cases.nth(i).check();
  const avantSignature = lire(d.email);
  await page.getByRole("button", { name: "Signer mon contrat" }).click();
  await expect(page.getByRole("heading", { name: /c'est signé|Dossier reçu/ })).toBeVisible({
    timeout: 120_000,
  });
  const apresSignature = lire(d.email);
  console.warn(
    `RESULTAT B4 :: apresActivite=${JSON.stringify(apresActivite)} avantSignature=${JSON.stringify(avantSignature)} apresSignature=${JSON.stringify(apresSignature)}`,
  );
});

test("B5 saisie pendant que le JavaScript n'est pas encore chargé (réseau lent) : la valeur est-elle perdue ?", async ({
  page,
}) => {
  const d = await creerDossier(page, "TelLent");
  await viderLimiteurs();
  await page.context().clearCookies();
  let liberer: () => void = () => undefined;
  const barriere = new Promise<void>((r) => (liberer = r));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await barriere;
    await route.continue();
  });
  await page.goto(d.lien, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Téléphone").fill("0612345678");
  const avant = await page.getByLabel("Téléphone").inputValue();
  liberer();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(3000);
  const apres = await page.getByLabel("Téléphone").inputValue();
  await page.screenshot({ path: `${CAPTURES_EMAILS}/b-telephone-hydratation.png`, fullPage: true });
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("heading", { name: "Votre activité" })).toBeVisible({
    timeout: 60_000,
  });
  console.warn(
    `RESULTAT B5 :: champ avant JS=${JSON.stringify(avant)} après hydratation=${JSON.stringify(apres)} base=${JSON.stringify(lire(d.email))}`,
  );
});
