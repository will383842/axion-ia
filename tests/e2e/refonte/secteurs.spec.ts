/**
 * Secteurs v2027 en aperçu admin (clés « ancienne » : version nouvelle visible seulement avec l'aperçu) : 390, 768 et
 * 1440 px plus iPhone SE et Galaxy S : rien ne déborde, texte ≥ 16 px, images non déformées, un seul H1, robots (noindex tant que la clé est « ancienne », index,follow une fois « nouvelle »).
 * Jamais lancé par la CI sans base ; voir tests/e2e/refonte/outils.ts.
 */
import { expect, test } from "@playwright/test";

import { activerApercu, robotsAttendu, exigerForme } from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

const VUES = [
  { nom: "390", width: 390, height: 844 },
  { nom: "768", width: 768, height: 1024 },
  { nom: "1440", width: 1440, height: 900 },
  { nom: "iphone-se", width: 375, height: 667 },
  { nom: "galaxy-s", width: 360, height: 740 },
];
const PAGES = [
  { chemin: "/fr/secteurs", cle: "secteurs" },
  { chemin: "/fr/secteurs/btp_immobilier", cle: "secteur" },
  { chemin: "/fr/secteurs/sante_medecine", cle: "secteur" },
] as const;

for (const vue of VUES) {
  test.describe(`secteurs v2027 · ${vue.nom}`, () => {
    test.use({ viewport: { width: vue.width, height: vue.height } });
    for (const { chemin, cle } of PAGES) {
      test(`${chemin}`, async ({ page }) => {
        await activerApercu(page);
        await page.goto(chemin);
        await expect(page.locator('.p27[data-refonte="2027"]')).toHaveCount(1);
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          robotsAttendu(cle),
        );
        await exigerForme(page, { exclure: ".nv-hd, .pd-pied" });
      });
    }
  });
}
