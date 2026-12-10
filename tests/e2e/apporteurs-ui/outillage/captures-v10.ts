/**
 * Captures du nouveau design V10 (EXEC-DESIGN § 0 bis, point 10) : chaque écran et chaque état,
 * à 390 × 844 (téléphone) et 1280 × 800 (ordinateur), deviceScaleFactor 2. Vérifie qu'aucun
 * débordement horizontal n'existe (`scrollWidth <= clientWidth`) avant d'écrire
 * `test-results/captures-v10/<ecran>-<etat>-<largeur>.png`.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page } from "@playwright/test";

export const FORMATS_V10 = [
  { largeur: 390, hauteur: 844 },
  { largeur: 1280, hauteur: 800 },
] as const;

export const DOSSIER_CAPTURES_V10 = "test-results/captures-v10";

/** Nom de fichier : lettres, chiffres et tirets seulement. */
export function nomCapture(ecran: string, etat: string, largeur: number): string {
  const net = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
  return `${net(ecran)}-${net(etat)}-${largeur}.png`;
}

/**
 * Prend les deux captures de la page DÉJÀ ouverte sur l'écran voulu. Redimensionne la fenêtre,
 * attend la fin des chargements, refuse tout débordement horizontal. Retourne les chemins écrits.
 */
export async function capturerEcran(page: Page, ecran: string, etat: string): Promise<string[]> {
  mkdirSync(DOSSIER_CAPTURES_V10, { recursive: true });
  const ecrits: string[] = [];
  for (const { largeur, hauteur } of FORMATS_V10) {
    await page.setViewportSize({ width: largeur, height: hauteur });
    await page.waitForLoadState("networkidle");
    const debord = await page.evaluate(() => {
      const e = document.documentElement;
      return { sw: e.scrollWidth, cw: e.clientWidth };
    });
    if (debord.sw > debord.cw) {
      throw new Error(
        `Débordement horizontal à ${largeur} px sur « ${ecran} / ${etat} » : scrollWidth ${debord.sw} > clientWidth ${debord.cw}`,
      );
    }
    const chemin = join(DOSSIER_CAPTURES_V10, nomCapture(ecran, etat, largeur));
    await page.screenshot({ path: chemin, fullPage: true });
    ecrits.push(chemin);
  }
  return ecrits;
}

/** Contexte de navigateur à 2× : à utiliser à la création de la page avant `capturerEcran`. */
export async function ouvrirPageV10(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  return ctx.newPage();
}
