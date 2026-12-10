// Parcours 26 — « Ma photo » (DS-18, écran E-20) à 390 et 1280 px. Demande un serveur lancé avec
// APPORTEUR_ESPACE_V10_ENABLED=true et E2E_PHOTO_V10=1 ; sinon la spec se saute. Bac à sable seulement, données fictives.
//
// Ce que le parcours prouve : écran sans photo ; panne de l'examen (la vision est ÉTEINTE dans le bac à sable : pas de
// service d'IA) = refus poli, photo gardée ; photo en place visible dans le cadre (barre latérale, barre du bas « Moi »)
// et sur la page publique ; limite de 3 par jour ; retrait par la personne ; photo masquée par la console = nulle part ;
// isolation (jeton de A, id de B) ; les 9 états et leurs captures (390 et 1280).
// Ce qu'il NE prouve PAS : le refus et la réussite de l'examen PAR LE MODÈLE de vision (service externe payant), ni
// les images du kit réseaux (couverts par les tests unitaires du circuit et du kit).
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

import { refuserCookies } from "./outillage/aides";
import {
  CAPTURES_CAMPAGNE,
  apporteurMonde,
  monde_photo,
  type ApporteurMonde,
} from "./outillage/campagne";
import { sauterSansBacASable } from "./outillage/bac-a-sable";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(process.env["E2E_PHOTO_V10"] !== "1", "serveur sans le V10 allumé pour l'apporteur semé");

const T = {
  choisir: "Choisir une photo",
  changer: "Changer de photo",
  enregistrer: "Enregistrer",
};

/** Un aplat : le contrôle de netteté du circuit le refuse (« floue ») sans appeler aucun modèle. */
async function jpegFlou(): Promise<Buffer> {
  return sharp({ create: { width: 640, height: 640, channels: 3, background: "#7a6a55" } })
    .jpeg()
    .toBuffer();
}

/** Du bruit : passe le contrôle de netteté ; l'examen par le modèle (éteint ici) est alors la seule étape restante. */
async function jpegNet(): Promise<Buffer> {
  return sharp({
    create: {
      width: 800,
      height: 800,
      channels: 3,
      background: "#7a6a55",
      noise: { type: "gaussian", mean: 128, sigma: 60 },
    },
  })
    .jpeg({ quality: 92 })
    .toBuffer();
}

async function sansDebordement(page: Page) {
  const d = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(d, "défilement horizontal").toBeLessThanOrEqual(0);
}

async function capturer(page: Page, etat: string, largeur: number) {
  mkdirSync(CAPTURES_CAMPAGNE, { recursive: true });
  await sansDebordement(page);
  await page.screenshot({
    path: join(CAPTURES_CAMPAGNE, `ds18-photo-${etat}-${largeur}.png`),
    fullPage: true,
  });
}

async function envoyer(page: Page, aPhoto: boolean, net = true) {
  await page.getByRole("button", { name: aPhoto ? T.changer : T.choisir, exact: true }).click();
  const fichier = {
    name: "p.jpg",
    mimeType: "image/jpeg",
    buffer: net ? await jpegNet() : await jpegFlou(),
  };
  // L'écran est interactif après l'hydratation : un choix fait avant elle est perdu. On le refait jusqu'à voir l'aperçu.
  await expect(async () => {
    await page.locator("input[type=file][name=photo]").setInputFiles(fichier);
    await expect(page.getByAltText("Aperçu de la photo choisie")).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 90_000 });
  await page.getByRole("button", { name: T.enregistrer, exact: true }).click();
}

for (const largeur of [390, 1280] as const) {
  test.describe(`@apporteur parcours 26 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });
    let ap: ApporteurMonde;
    let autre: ApporteurMonde;
    const base = () => ap.lien.replace(/\/$/, "");
    const photoUrl = (suite = "") => `${base()}/photo${suite}`;

    test.beforeAll(() => {
      monde_photo("circuit", { actif: true });
    });
    test.beforeEach(() => {
      // Un apporteur NEUF par test : états indépendants.
      ap = apporteurMonde(`photo-${largeur}`, { pagePubliee: true });
    });

    test(`26.${largeur}.a sans photo : écran, initiales dans le cadre, vignette 404`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(photoUrl(), { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Ma photo", level: 1 })).toBeVisible({
        timeout: 120_000,
      });
      await expect(page.locator('[data-etat="sans_photo"]')).toContainText("Pas encore de photo");
      expect((await page.request.get(`${base()}/photo/vignette`)).status()).toBe(404);
      await page.getByRole("button", { name: T.choisir, exact: true }).click();
      // Deux gestes : galerie et appareil photo avant (capture="user"), aperçu en cercle après le choix.
      await expect(page.locator("input[type=file][capture=user]")).toHaveCount(1);
      await capturer(page, "sans-photo", largeur);
    });

    test(`26.${largeur}.b examen en panne : refus poli, rien de publié`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(photoUrl(), { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Ma photo", level: 1 })).toBeVisible({
        timeout: 120_000,
      });
      await envoyer(page, false);
      await expect(page.locator('[data-etat="verification_indisponible"]')).toBeVisible({
        timeout: 120_000,
      });
      await expect(page.getByText(/Réessayez dans quelques minutes/)).toBeVisible();
      await expect(page.getByText(/3 fois aujourd'hui/)).toHaveCount(0);
      expect((await page.request.get(`${base()}/photo/vignette`)).status()).toBe(404);
      await capturer(page, "verification-indisponible", largeur);
    });

    test(`26.${largeur}.b2 photo floue : refus local, « Photo à refaire », photo gardée`, async ({
      page,
    }) => {
      monde_photo("poser", { apporteurId: ap.id });
      await refuserCookies(page);
      await page.goto(photoUrl(), { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Ma photo", level: 1 })).toBeVisible({
        timeout: 120_000,
      });
      await envoyer(page, true, false);
      await expect(page.locator('[data-etat="a_refaire"]')).toBeVisible({ timeout: 120_000 });
      await expect(page.getByText(/Votre photo actuelle reste en place/)).toBeVisible();
      // La photo en place n'a pas bougé.
      expect((await page.request.get(`${base()}/photo/vignette`)).status()).toBe(200);
      await capturer(page, "a-refaire-reel", largeur);
    });

    test(`26.${largeur}.c photo en place : cadre, barre du bas, page publique ; masquée : nulle part`, async ({
      page,
    }) => {
      const p = monde_photo<{ jeton: string; slug: string }>("poser", {
        apporteurId: ap.id,
        precedente: true,
      });
      await refuserCookies(page);
      await page.goto(photoUrl(), { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-etat="photo_en_place"]')).toContainText("Photo en place", {
        timeout: 120_000,
      });
      const v = await page.request.get(`${base()}/photo/vignette`);
      expect(v.status()).toBe(200);
      expect(v.headers()["content-type"]).toBe("image/webp");
      expect(v.headers()["cache-control"]).toBe("private, no-store");
      // La vignette est demandée par la carte de l'écran ET par le cadre (barre latérale, en-tête ou barre du bas selon
      // la largeur) : au moins deux emplacements visibles, et le navigateur reçoit bien l'image (200, WebP).
      const reponses: Array<{ statut: number; type: string }> = [];
      page.on("response", (r) => {
        if (r.url().endsWith("/photo/vignette"))
          reponses.push({ statut: r.status(), type: r.headers()["content-type"] ?? "" });
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-etat="photo_en_place"]')).toBeVisible({ timeout: 120_000 });
      await expect
        .poll(() =>
          page
            .locator("[data-photo-cadre]")
            .evaluateAll(
              (els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).length,
            ),
        )
        .toBeGreaterThanOrEqual(2);
      await expect.poll(() => reponses.length).toBeGreaterThan(0);
      expect(reponses.every((r) => r.statut === 200 && r.type === "image/webp")).toBe(true);
      await expect(
        page.getByRole("button", { name: "Revenir à ma photo précédente" }),
      ).toBeVisible();
      // Page publique : la photo y est (adresse à jeton).
      const publique = await page.request.get(`/fr/equipe/${p.slug}`);
      expect(publique.status()).toBe(200);
      // Les adresses publiques portent les 8 premiers caractères du jeton.
      expect(await publique.text()).toContain(p.jeton.slice(0, 8));
      await capturer(page, "photo-en-place", largeur);

      // La console masque la photo (ancien geste : état « aucune », adresse gardée) : plus nulle part.
      monde_photo("masquer", { apporteurId: ap.id });
      expect((await page.request.get(`${base()}/photo/vignette`)).status()).toBe(404);
      await page.goto(photoUrl(), { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-etat="sans_photo"]')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByText("Photo en place", { exact: true })).toHaveCount(0);
    });

    test(`26.${largeur}.d limite de 3 par jour : message juste`, async ({ page }) => {
      monde_photo("poser", { apporteurId: ap.id });
      monde_photo("changements", { apporteurId: ap.id, n: 3 });
      await refuserCookies(page);
      await page.goto(photoUrl(), { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Ma photo", level: 1 })).toBeVisible({
        timeout: 120_000,
      });
      await envoyer(page, true);
      await expect(page.locator('[data-etat="limite_du_jour"]')).toBeVisible({ timeout: 120_000 });
      await expect(page.getByText(/déjà changé votre photo 3 fois/)).toBeVisible();
      await capturer(page, "limite-du-jour", largeur);
    });

    test(`26.${largeur}.e retrait par la personne : initiales, vignette 404`, async ({ page }) => {
      monde_photo("poser", { apporteurId: ap.id });
      await refuserCookies(page);
      await page.goto(photoUrl(), { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-etat="photo_en_place"]')).toBeVisible({ timeout: 120_000 });
      await page.getByText("Retirer ma photo", { exact: true }).click();
      await page.getByRole("button", { name: "Oui, retirer ma photo" }).click();
      await expect(page.locator('[data-etat="retiree_par_moi"]')).toBeVisible({ timeout: 120_000 });
      expect((await page.request.get(`${base()}/photo/vignette`)).status()).toBe(404);
      await capturer(page, "retiree-par-moi", largeur);
    });

    test(`26.${largeur}.f retirée par Axion-IA.com, vérification en cours, résultats de l'examen`, async ({
      page,
    }) => {
      monde_photo("retiree_console", { apporteurId: ap.id });
      await refuserCookies(page);
      await page.goto(photoUrl(), { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-etat="retiree_par_axion"]')).toContainText(
        "Photo retirée par Axion-IA.com",
        { timeout: 120_000 },
      );
      await capturer(page, "retiree-par-axion", largeur);
      // Les deux résultats de l'examen par le modèle ne se jouent pas ici (pas de service d'IA) : on vérifie
      // l'affichage de leur adresse de résultat, en listes fermées.
      await page.goto(photoUrl("?r=a_refaire&m=floue"), { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-etat="a_refaire"]')).toBeVisible();
      await expect(page.getByText(/Votre photo actuelle reste en place/)).toBeVisible();
      await capturer(page, "a-refaire", largeur);
      await page.goto(photoUrl("?r=mise_a_jour_partout"), { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-etat="mise_a_jour_partout"]')).toContainText(
        "Photo mise à jour partout",
      );
      await capturer(page, "mise-a-jour-partout", largeur);
    });

    test(`26.${largeur}.g vérification en cours`, async ({ page }) => {
      monde_photo("en_examen", { apporteurId: ap.id });
      await refuserCookies(page);
      await page.goto(photoUrl(), { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-etat="verification_en_cours"]')).toBeVisible({
        timeout: 120_000,
      });
      await capturer(page, "verification-en-cours", largeur);
    });

    test(`26.${largeur}.h isolation : le jeton de A n'ouvre rien de B`, async ({ page }) => {
      autre = apporteurMonde(`photo-b-${largeur}`, { pagePubliee: true });
      monde_photo("poser", { apporteurId: autre.id });
      const jetonA = ap.lien.replace(/\/$/, "").split("/").pop()!;
      const baseCroisee = `/apporteur/dossier/${autre.id}/${jetonA}`;
      expect((await page.request.get(`${baseCroisee}/photo/vignette`)).status()).toBe(404);
      const r = await page.request.get(`${baseCroisee}/photo`, { maxRedirects: 0 });
      expect([404, 307, 308, 302]).toContain(r.status());
      const corps = r.status() === 404 ? await r.text() : "";
      expect(corps).not.toContain("Photo en place");
      // La photo de B, elle, reste servie à B.
      expect(
        (await page.request.get(`${autre.lien.replace(/\/$/, "")}/photo/vignette`)).status(),
      ).toBe(200);
    });
  });
}
