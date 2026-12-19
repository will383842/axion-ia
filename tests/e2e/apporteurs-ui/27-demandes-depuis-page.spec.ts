// Parcours 27 — « Demandes reçues » depuis la page d'un collaborateur, PAR L'INTERFACE (bac à sable local).
// Le client écrit depuis `/fr/equipe/<slug>/contact` ; l'apporteur lit sa demande dans son espace ; la console
// l'affiche. Données fictives, aucun envoi réel (les e-mails restent dans la file BullMQ du Redis local,
// sans worker). Serveur lancé SANS aucun interrupteur d'environnement particulier : les interrupteurs
// `equipe.*` se posent en base locale (`monde-demandes.ts`), l'espace est celui de `main` (V10 éteint).
import { expect, test } from "@playwright/test";

import { sauterSansBacASable } from "./outillage/bac-a-sable";
import {
  PARCOURS_ALLUME,
  attendreDemandes,
  creerCollab,
  demandeNeuve,
  demandesDe,
  mondeDemandes,
  poserInterrupteurs,
  remplirFormulaireEcrire,
  siretFictif,
  viderLimites,
  ENVOI,
  type Collab,
} from "./outillage/aides-demandes";
import { capture } from "./outillage/aides";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

test.describe.serial("@apporteur parcours 27 — demandes depuis la page d'un collaborateur", () => {
  let c: Collab;

  test.beforeAll(async () => {
    await viderLimites();
    c = creerCollab({ court: "demandes-a" });
    await poserInterrupteurs(PARCOURS_ALLUME);
  });

  test("(a) formulaire envoyé : écran de succès juste, une seule demande même en double clic", async ({
    page,
  }) => {
    const d = demandeNeuve({ siret: siretFictif().siret });
    await page.goto(`/fr/equipe/${c.slug}/contact`, { waitUntil: "networkidle" });
    await remplirFormulaireEcrire(page, d);
    // Double clic : le deuxième doit tomber sur un bouton déjà occupé.
    await page.getByRole("button", { name: ENVOI }).dblclick();
    await expect(page.getByText("C'est envoyé, merci.")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("status")).toContainText(/vous rappelle .+ entre \d+ h et \d+ h/);
    await expect(page.getByRole("link", { name: /Réserver un appel/ })).toBeVisible();
    await capture(page, "27a-succes");

    const l = await attendreDemandes(c.id, 1);
    // Laisser une éventuelle seconde écriture arriver avant de compter.
    await page.waitForTimeout(3000);
    expect(demandesDe(c.id)).toHaveLength(1);
    expect(mondeDemandes<{ n: number }>("soumissions", { email: d.email }).n).toBe(1);
    expect(l[0]!.informe).toBe("avec_coordonnees");
  });
});
