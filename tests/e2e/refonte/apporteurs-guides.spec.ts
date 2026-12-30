import { expect, test } from "@playwright/test";

import { activerApercu } from "./outils";

/**
 * Pages de recrutement d'apporteurs (tout éteint : vues en aperçu administrateur). Plan 13, F.2 et F.6 : aucun
 * débordement de 320 à 2560 px, bouton visible sans défiler à 1366 × 768, en-tête et pied du site.
 */
const ADRESSE = "/fr/devenir-commercial-ia/guide/combien-gagne-un-apporteur-d-affaires";

/** Exécutée DANS la page : ce qui sort de la fenêtre, de son cadre, ou touche le bord. */
function mesurer(): string[] {
  const d = window.document;
  const sorties: string[] = [];
  const nom = (e: Element) => `${e.tagName.toLowerCase()}.${e.getAttribute("class") ?? ""}`;
  for (const e of d.querySelectorAll(".aa *")) {
    if (e.closest("svg") && e.tagName !== "svg") continue;
    const r = e.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.left < -0.5 || r.right > d.documentElement.clientWidth + 0.5) {
      sorties.push(`${nom(e)} sort de la fenêtre`);
    }
    const h = e as HTMLElement;
    if (h.clientWidth > 0 && h.scrollWidth > h.clientWidth + 1) {
      sorties.push(`${nom(e)} déborde de son cadre`);
    }
  }
  // Décors : bornés dans leur cadre, avec 8 px de marge au moins.
  for (const e of d.querySelectorAll(".aa-rond, .aa-piece, .aa-recu")) {
    const r = e.getBoundingClientRect();
    const c = e.parentElement!.getBoundingClientRect();
    if (Math.min(r.left - c.left, r.top - c.top, c.right - r.right, c.bottom - r.bottom) < 7.5) {
      sorties.push(`${nom(e)} à moins de 8 px du bord de son cadre`);
    }
  }
  return sorties;
}

test.describe("guides apporteurs (aperçu)", () => {
  test.describe.configure({ timeout: 90_000 });
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu `Secure`");

  test("la mesure rougit sur un élément qui sort et sur un décor collé au bord", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 768 });
    await page.setContent(
      `<div class="aa"><p style="width:900px">trop large</p><div style="width:200px"><span class="aa-piece" style="display:block;width:20px;height:20px"></span></div></div>`,
    );
    const fautes = (await page.evaluate(mesurer)).join("\n");
    expect(fautes).toMatch(/sort de la fenêtre/);
    expect(fautes).toMatch(/à moins de 8 px/);
  });

  test("rien ne sort de 320 à 2560 px, bouton visible, en-tête et pied du site", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    expect((await page.goto(ADRESSE))?.status()).toBe(200);

    // En-tête avec menu et pied avec mentions légales : ceux de la mise en page, une seule fois.
    await expect(page.locator("main#main .aa")).toHaveCount(1);
    await expect(page.locator("body header nav").first()).toBeAttached();
    await expect(page.locator('body footer a[href$="/mentions-legales"]').first()).toBeAttached();
    await expect(page.locator("main footer")).toHaveCount(0);

    const bouton = await page.locator(".aa-hero .aa-btn").boundingBox();
    expect(bouton!.y + bouton!.height).toBeLessThanOrEqual(768);

    for (const width of [320, 380, 768, 1366, 2560]) {
      await page.setViewportSize({ width, height: 768 });
      await page.evaluate(() => document.fonts.ready);
      const dossier = process.env["AA_CAPTURES"];
      if (dossier) await page.screenshot({ path: `${dossier}/page-${width}.png`, fullPage: true });
      expect([...new Set(await page.evaluate(mesurer))], `à ${width} px`).toEqual([]);
    }
  });

  test("à 390 px, la barre de rendez-vous n'est là que pendant le corps de la page", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.setViewportSize({ width: 390, height: 780 });
    expect((await page.goto(ADRESSE))?.status()).toBe(200);
    await page.evaluate(() => document.fonts.ready);
    const barre = page.locator(".aa-fixe");

    await expect(barre).not.toBeInViewport();
    await page
      .locator(".aa-corps")
      .evaluate((e) =>
        window.scrollTo({ top: (e as HTMLElement).offsetTop + 900, behavior: "instant" }),
      );
    await expect(barre).toBeInViewport();
    await page
      .locator("[data-appel-final]")
      .evaluate((e) => e.scrollIntoView({ block: "start", behavior: "instant" }));
    // Le défilement s'arrête au pixel entier : une fraction de pixel de la barre n'est pas visible.
    await expect(barre).not.toBeInViewport({ ratio: 0.02 });

    for (const width of [360, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 780 });
      expect([...new Set(await page.evaluate(mesurer))], `à ${width} px`).toEqual([]);
    }
  });
});
