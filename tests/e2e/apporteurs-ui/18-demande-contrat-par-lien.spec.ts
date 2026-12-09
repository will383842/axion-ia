// Parcours 18 — le bouton de l'e-mail « après notre échange » : « Recevoir votre contrat ».
//
// La page publique est ouverte par un lien signé (GET : n'écrit rien), le clic envoie une action
// serveur (POST). Garde-fou : la page ne doit JAMAIS poser `referrer: "no-referrer"` — le POST
// partirait en `Origin: null` et Next refuserait l'action (« Invalid Server Actions request ») :
// la personne verrait « Ce lien n'est plus valable » et rien ne serait enregistré. Vérifié ici par
// l'EFFET : le texte de remerciement ET la demande écrite en base.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { monde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

test("le clic sur le bouton enregistre la demande et affiche « Merci, c'est noté »", async ({
  page,
}) => {
  const c = monde<{ id: string; lien: string | null }>("candidat-demande-contrat");
  expect(c.lien).toBeTruthy();
  await refuserCookies(page);

  await page.goto(c.lien as string, { waitUntil: "domcontentloaded" });
  // Afficher la page n'écrit rien.
  expect(monde<{ demandee: boolean }>("demande-contrat-enregistree", { id: c.id }).demandee).toBe(
    false,
  );

  const bouton = page.getByRole("button", { name: /recevoir mon contrat/i });
  // En cas d'échec, on voit ce que la page affiche (lien non valable, 404, autre hôte…).
  await bouton.waitFor({ state: "visible", timeout: 120_000 }).catch(async (e) => {
    throw new Error(
      `bouton absent sur ${page.url()} — page : ${(await page.locator("body").innerText()).slice(0, 400)}\n${String(e)}`,
    );
  });
  // Hydratation faite avant le clic : on rejoue le clic tant que la page n'a pas répondu.
  await expect(async () => {
    await page.waitForLoadState("load");
    await bouton.click();
    await expect(page.getByText(/Merci, c'est noté/)).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 120_000 });

  await expect
    .poll(() => monde<{ demandee: boolean }>("demande-contrat-enregistree", { id: c.id }).demandee)
    .toBe(true);
});
