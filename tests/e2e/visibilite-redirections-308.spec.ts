// Les trois anciens écrans de la console répondent par un VRAI 308, pas par un 200 portant
// `<meta http-equiv="refresh">`. Les fichiers `loading.tsx` de `[adminPrefix]/` et de
// `content-gen/` posent une frontière Suspense au-dessus de ces pages : si le shell partait
// avant la page, Next ne pourrait plus émettre le statut. Un test unitaire qui mocke
// `permanentRedirect` ne le voit pas ; on lit donc la réponse brute, sans suivre la redirection.
//
// Pré-requis : serveur sur une base SEMÉE, `E2E_BASE_URL` posé (comme `console-publication`).
import { expect, test } from "@playwright/test";

import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";

const CIBLES = [
  {
    depuis: `/fr/${ADMIN_PREFIX}/analytics`,
    vers: `/fr/${ADMIN_PREFIX}/content-gen/pilotage?onglet=prospects`,
  },
  {
    depuis: `/fr/${ADMIN_PREFIX}/content-gen/keyword-tracking`,
    vers: `/fr/${ADMIN_PREFIX}/content-gen/pilotage?onglet=google`,
  },
  {
    depuis: `/fr/${ADMIN_PREFIX}/content-gen/keyword-strategy`,
    vers: `/fr/${ADMIN_PREFIX}/content-gen/pilotage?onglet=google`,
  },
] as const;

// Budget déclaré : `loginAsAdmin` peut attendre jusqu'à 180 s hors base semée.
test.describe.configure({ timeout: 300_000 });

test.describe("Visibilité : anciens écrans → 308", () => {
  for (const c of CIBLES) {
    test(`${c.depuis} répond 308 vers ${c.vers}`, async ({ page }) => {
      try {
        await loginAsAdmin(page);
      } catch (e) {
        if (baseSemeeAttendue()) throw e;
        test.skip(true, "Base non semée : connexion admin impossible.");
      }
      const reponse = await page.request.get(c.depuis, { maxRedirects: 0 });
      expect(reponse.status()).toBe(308);
      expect(reponse.headers()["location"]).toContain(c.vers);
    });
  }
});
