import { test, expect } from "@playwright/test";

import { axeSansErreur, exigerForme, feuilleAppliquee, pageAllumee, pageStable } from "./outils";

/**
 * Allumage du lot 12 : la page d'un QR code inactif ou inconnu, telle que le PUBLIC la reçoit (aucun cookie d'aperçu,
 * aucune session). Réponse 404 (jamais 200 ni 500), un seul `<h1>`, un seul `<main>`, feuilles appliquées, jamais
 * indexée, lien vers l'accueil, rien qui déborde à 390 et 1440 px. Le QR inactif et la redirection d'un QR actif
 * demandent une ligne en base : ils sont contrôlés par `src/app/qr/[slug]/route.spec.ts`.
 */
test.describe.configure({ timeout: 90_000 });

const ADRESSE = "/qr/qr-inconnu-lot-12";

for (const largeur of [390, 1440]) {
  test(`QR inconnu : page 2027 servie au public en 404 à ${largeur} px`, async ({ page }) => {
    expect(pageAllumee("landing-qr")).toBe(true);
    await page.setViewportSize({ width: largeur, height: 900 });
    const erreurs: string[] = [];
    page.on("pageerror", (e) => erreurs.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
        erreurs.push(m.text());
    });
    const r = await page.goto(ADRESSE);
    expect(r?.status()).toBe(404);
    expect(r?.headers()["cache-control"]).toContain("no-store");
    expect(new URL(page.url()).pathname).toBe(ADRESSE);
    await expect(page.locator('[data-refonte="2027"][data-page="landing-qr"]')).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText("Ce QR code n’est plus actif");
    await expect(page.locator("main")).toHaveCount(1);
    expect((await page.title()).match(/Axion-IA/g)).toHaveLength(1);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('main a[href="/fr"]')).toBeVisible();
    for (const feuille of ["landing-qr.css", "socle-2027.css", "landings-portes.css"])
      expect(await feuilleAppliquee(page, feuille), feuille).toBe(true);
    await page.waitForLoadState("load");
    expect(erreurs).toEqual([]);
    await pageStable(page, "landings-portes.css");
    await exigerForme(page);
    await axeSansErreur(page);
  });
}
