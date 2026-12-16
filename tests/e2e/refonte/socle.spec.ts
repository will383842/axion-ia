import { test, expect } from "@playwright/test";

/**
 * Socle des pages v2027 : aucune page n'est encore câblée sur `pageNouvelle` (PR 1 = mécanisme seul).
 * Garde-fou : le public ne reçoit AUCUNE trace de la refonte des pages, aperçu éteint.
 * Les tests d'aperçu allumé (noindex, marqueur `data-refonte`) sont ajoutés par la première PR de famille.
 */
test("aperçu éteint : aucune feuille ni aucun marqueur du socle dans une page publique", async ({
  page,
}) => {
  const r = await page.goto("/fr");
  expect(r?.ok()).toBe(true);
  const html = await page.content();
  expect(html).not.toContain("/refonte/socle-2027.css");
  expect(html).not.toContain("/refonte/socle-2027.js");
  expect(html).not.toContain('data-refonte="2027"');
});
