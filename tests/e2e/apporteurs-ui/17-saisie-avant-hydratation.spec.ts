// Parcours 17 — ce qui est saisi à l'étape 1 AVANT l'hydratation de la page ne doit pas être perdu.
//
// Défaut constaté (04/12/2026) : des dossiers signés avaient un téléphone « — » en console. Le champ est
// contrôlé par React (`value={telephone}` initialisé à ""), donc l'hydratation réécrivait le champ vide
// par-dessus ce que la personne avait déjà tapé (réseau mobile lent : le HTML s'affiche, le JS arrive après).
// Le test retient TOUS les scripts de la page, tape, puis les relâche : c'est exactement ce cas, sans hasard.
import { expect, test, type Route } from "@playwright/test";
import { refuserCookies, semer } from "./outillage/aides";
import { etatApporteur } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);

test("le téléphone tapé avant l'hydratation est gardé, affiché et enregistré", async ({ page }) => {
  const a = semer("hydrat", "dossier_en_cours");
  await refuserCookies(page);

  // Les scripts de Next sont retenus jusqu'à `liberer()` : la page est lisible, mais pas encore vivante.
  let liberer!: () => void;
  const feu = new Promise<void>((ok) => (liberer = ok));
  await page.route(/\/_next\/static\/.*\.js(\?.*)?$/, async (route: Route) => {
    await feu;
    await route.continue().catch(() => undefined);
  });

  await page.goto(a.lien, { waitUntil: "commit" });
  const tel = page.getByLabel("Téléphone");
  await tel.waitFor({ state: "visible", timeout: 120_000 });
  await tel.fill("0612345678");
  liberer();

  // Hydratation faite : le bouton répond. On attend qu'elle soit finie en rejouant un clic inoffensif.
  await expect(async () => {
    await page.waitForLoadState("load");
    await expect(page.getByRole("button", { name: "Continuer" })).toBeEnabled();
  }).toPass({ timeout: 120_000 });
  await page.waitForTimeout(3000);
  await expect(tel).toHaveValue("0612345678");

  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("heading", { name: "Votre activité" })).toBeVisible({
    timeout: 60_000,
  });
  expect(etatApporteur(a.id).telephone).toBe("0612345678");
});
