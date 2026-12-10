// Parcours 27 — retrait a posteriori d'une photo d'apporteur depuis la console (DS-25, écran C-08 et fiche C-04),
// à 390 et 1280 px. Bac à sable seulement, données fictives, aucune photo réelle (aplats fabriqués).
//
// Ce que le parcours prouve : l'écran « Photos récentes » liste la photo en place ; « Retirer cette photo » demande un
// motif ; la photo précédente est REMISE à sa place (page publique à jour) ; le même retrait depuis la fiche passe par
// le même circuit (plus d'adresse de photo gardée) ; sans photo précédente, initiales.
// La vérification dans l'ESPACE de l'apporteur (vignette, « Ma photo ») vient avec DS-18 (#3542) : elle ne se joue
// que si E2E_PHOTO_ESPACE=1 (serveur avec le V10 allumé et DS-18 présente).
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { CAPTURES_CAMPAGNE, apporteurMonde, type ApporteurMonde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

interface Etat {
  slug: string;
  photoKind: string;
  photoEtat: string;
  photoUrl256: string | null;
  lignes: Array<{
    id: string;
    etat: string;
    retraitOrigine: string | null;
    retraitMotif: string | null;
    jeton: string | null;
  }>;
}
function photo<T = Record<string, unknown>>(commande: string, args: Record<string, unknown>): T {
  const sortie = execFileSync(
    "npx",
    ["tsx", "tests/e2e/apporteurs-ui/outillage/photo-console.ts", commande, JSON.stringify(args)],
    { encoding: "utf8", timeout: 240_000 },
  );
  return JSON.parse(sortie.trim().split("\n").pop()!) as T;
}
const jetonDe = (url: string | null): string => /([a-f0-9]{32})/.exec(url ?? "")?.[1] ?? "";

async function capturer(page: Page, nom: string, largeur: number) {
  mkdirSync(CAPTURES_CAMPAGNE, { recursive: true });
  const d = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(d, "défilement horizontal").toBeLessThanOrEqual(0);
  await page.screenshot({
    path: join(CAPTURES_CAMPAGNE, `ds25-${nom}-${largeur}.png`),
    fullPage: true,
  });
}

for (const largeur of [390, 1280] as const) {
  test.describe(`@apporteur parcours 27 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });
    let ap: ApporteurMonde;
    test.beforeEach(() => {
      ap = apporteurMonde(`retrait-${largeur}`, { pagePubliee: true });
    });
    const base = () => ap.lien.replace(/\/$/, "");

    test(`27.${largeur}.a « Photos récentes » : retrait avec motif, photo précédente remise partout`, async ({
      page,
    }) => {
      const p = photo<{ jeton: string; slug: string }>("poser", {
        apporteurId: ap.id,
        precedente: true,
      });
      const avant = photo<Etat>("etat", { apporteurId: ap.id });
      const enPlace = avant.lignes.find((l) => l.etat === "publiee")!;
      const precedente = avant.lignes.find((l) => l.etat === "precedente")!;

      await refuserCookies(page);
      await loginAsAdmin(page);
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/photos`, {
        waitUntil: "domcontentloaded",
        timeout: 180_000,
      });
      await expect(page.getByRole("heading", { name: "Photos récentes", level: 1 })).toBeVisible({
        timeout: 120_000,
      });
      const carte = page.locator(`[data-photo-id="${enPlace.id}"]`);
      await expect(carte).toContainText("En place");
      await capturer(page, "liste", largeur);

      await carte.getByText("Retirer cette photo", { exact: true }).click();
      // Motif obligatoire : sans motif, le navigateur refuse l'envoi (liste fermée).
      await carte.getByRole("combobox").selectOption("contenu_inapproprie");
      await carte.getByRole("button", { name: "Oui, retirer cette photo" }).click();
      await expect(page.getByRole("status")).toContainText(
        "photo précédente est de nouveau en place",
        {
          timeout: 120_000,
        },
      );
      await capturer(page, "apres-retrait", largeur);

      const apres = photo<Etat>("etat", { apporteurId: ap.id });
      expect(apres.photoKind).toBe("reelle");
      expect(apres.photoEtat).toBe("validee");
      // Les variantes de la précédente sont régénérées depuis son original, sous un jeton NEUF : ni la retirée, ni rien d'ancien.
      const jetonRemis = jetonDe(apres.photoUrl256);
      expect(jetonRemis).not.toBe("");
      expect(jetonRemis).not.toBe(p.jeton);
      expect(apres.lignes.find((l) => l.id === enPlace.id)).toMatchObject({
        etat: "retiree",
        retraitOrigine: "console",
        retraitMotif: "contenu_inapproprie",
      });
      expect(apres.lignes.find((l) => l.id === precedente.id)!.etat).toBe("publiee");

      // Page publique : la précédente, plus la retirée.
      const publique = await page.request.get(`/fr/equipe/${p.slug}`, { timeout: 120_000 });
      expect(publique.status()).toBe(200);
      const html = await publique.text();
      // Les adresses publiques portent les 8 premiers caractères du jeton.
      expect(html).toContain(jetonRemis.slice(0, 8));
      expect(html).not.toContain(p.jeton.slice(0, 8));

      if (process.env["E2E_PHOTO_ESPACE"] === "1") {
        // Espace de l'apporteur (DS-18) : la vignette sert la précédente (200) et l'écran le dit.
        expect((await page.request.get(`${base()}/photo/vignette`)).status()).toBe(200);
        await page.goto(`${base()}/photo`, { waitUntil: "domcontentloaded" });
        await expect(page.getByText(/a retiré votre dernière photo/)).toBeVisible();
        await capturer(page, "espace-apres-retrait", largeur);
      }
    });

    test(`27.${largeur}.b fiche C-04 : « Retirer cette photo » passe par le même circuit, sans précédente : initiales`, async ({
      page,
    }) => {
      const p = photo<{ jeton: string; slug: string }>("poser", { apporteurId: ap.id });
      const avant = photo<Etat>("etat", { apporteurId: ap.id });
      await refuserCookies(page);
      await loginAsAdmin(page);
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${ap.id}?onglet=activite`, {
        waitUntil: "domcontentloaded",
        timeout: 180_000,
      });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 120_000 });
      const oui = page.getByRole("button", { name: "Oui, retirer cette photo" });
      // La fiche est interactive après l'hydratation : un clic fait avant elle est perdu. On le refait jusqu'à voir la confirmation.
      await expect(async () => {
        await page
          .getByRole("button", { name: "Retirer cette photo", exact: true })
          .click({ timeout: 4_000 });
        await expect(oui).toBeVisible({ timeout: 4_000 });
      }).toPass({ timeout: 120_000 });
      await expect(oui).toBeDisabled(); // pas de motif, pas de retrait
      await page.getByRole("combobox").last().selectOption("pas_la_personne");
      await capturer(page, "fiche-motif", largeur);
      await oui.click();
      await expect
        .poll(() => photo<Etat>("etat", { apporteurId: ap.id }).photoUrl256, { timeout: 120_000 })
        .toBeNull();
      const apres = photo<Etat>("etat", { apporteurId: ap.id });
      expect(apres.photoEtat).toBe("aucune");
      // Le même acte que l'écran : ligne « retirée par la console », motif gardé, fiche et personne intactes.
      expect(apres.lignes.find((l) => l.id === avant.lignes[0]!.id)).toMatchObject({
        etat: "retiree",
        retraitOrigine: "console",
        retraitMotif: "pas_la_personne",
      });
      const publique = await page.request.get(`/fr/equipe/${p.slug}`, { timeout: 120_000 });
      expect(publique.status()).toBe(200);
      expect(await publique.text()).not.toContain(p.jeton.slice(0, 8));
    });
  });
}
