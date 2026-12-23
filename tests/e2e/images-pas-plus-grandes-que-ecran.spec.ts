import { expect, test } from "@playwright/test";

/**
 * P-images-4 : aucune `<img>` visible n'est affichée plus large que la fenêtre (décision du 03/12).
 * Une page par gabarit d'image ; deux fenêtres (mobile 390×844, bureau 1366×768). Aucun JS ajouté au site.
 */
const PAGES = ["/fr", "/fr/services", "/fr/blog", "/fr/galerie", "/fr/a-propos"];
const FENETRES = [
  { nom: "mobile", width: 390, height: 844 },
  { nom: "bureau", width: 1366, height: 768 },
];

for (const f of FENETRES) {
  for (const chemin of PAGES) {
    test(`images ≤ écran · ${f.nom} · ${chemin}`, async ({ page }) => {
      await page.setViewportSize({ width: f.width, height: f.height });
      const r = await page.goto(chemin, { waitUntil: "domcontentloaded" });
      test.skip(!r || r.status() !== 200, "page absente de cet environnement");
      const trop = await page.evaluate((largeur) => {
        return [...document.images]
          .filter((i) => i.getBoundingClientRect().width > 0)
          .filter((i) => i.getBoundingClientRect().width > largeur + 1)
          .map((i) => i.currentSrc || i.src);
      }, f.width);
      expect(trop, `images plus larges que ${f.width}px`).toEqual([]);
    });
  }
}
