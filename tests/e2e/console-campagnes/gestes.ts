// Gestes partagés des essais de lancement.
import type { Locator, Page } from "@playwright/test";

import { bloc, expect, LISTE } from "./aides";

export async function ouvrirLancer(page: Page, id: string) {
  await page.goto(`${LISTE}?lancer=${id}#lancer`);
  await expect(bloc(page).getByRole("heading", { level: 2 })).toBeVisible();
}
export const confirmer = (page: Page) =>
  bloc(page).getByRole("button", { name: /Confirmer et (lancer|reprendre)/ });
export const caseDepense = (page: Page) => page.getByLabel("Je confirme cette dépense");
/**
 * Clique et attend la réponse de l'action serveur puis l'arrivée à `fait=` ou `erreur=`.
 * (L'adresse peut déjà porter `erreur=` avant le clic : elle seule ne prouve rien.)
 */
export async function envoyer(page: Page, bouton: Locator) {
  const reponse = page.waitForResponse(
    (r) => r.request().method() === "POST" && !!r.request().headers()["next-action"],
    { timeout: 180_000 },
  );
  await bouton.click();
  await reponse;
  await page.waitForURL(/[?&](fait|erreur)=/, { timeout: 180_000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
}
/** Attend le retour d'un envoi déjà déclenché depuis une adresse sans `fait=` ni `erreur=`. */
export const attendreRetour = (page: Page) =>
  page.waitForURL(/[?&](fait|erreur)=/, { timeout: 180_000 });
