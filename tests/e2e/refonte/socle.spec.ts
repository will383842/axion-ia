import { test, expect } from "@playwright/test";

import { pageAllumee } from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * Socle des pages v2027 : aucune page n'est encore câblée sur `pageNouvelle` (PR 1 = mécanisme seul).
 * Garde-fou : le public ne reçoit AUCUNE trace de la refonte des pages, aperçu éteint.
 * Les tests d'aperçu allumé (noindex, marqueur `data-refonte`) sont ajoutés par la première PR de famille.
 */
const ALLUMEE = pageAllumee("a-propos");

test(
  ALLUMEE
    ? "aperçu éteint : le public reçoit la nouvelle page (marqueur et feuille du socle présents)"
    : "aperçu éteint : aucune feuille ni aucun marqueur du socle dans une page publique restée ancienne",
  async ({ page }) => {
    const r = await page.goto("/fr/a-propos");
    expect(r?.ok()).toBe(true);
    const html = await page.content();
    if (ALLUMEE) {
      expect(html).toContain('data-refonte="2027"');
      expect(html).toContain('data-page="a-propos"');
      expect(html).toContain("/refonte/pages/a-propos.css");
      return;
    }
    // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
    expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
    expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
    expect(html).not.toContain("/refonte/socle-2027.js");
    expect(html).not.toContain('data-refonte="2027"');
  },
);
