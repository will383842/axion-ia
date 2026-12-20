import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { loginAsAdmin } from "../fixtures/admin-auth";

/** Outils des tests e2e des pages v2027 (aperçu admin). Projet `chromium` seulement (cookie d'aperçu `Secure`). */

/** Connexion admin (base semée), puis cookie d'aperçu : `GET /api/refonte/apercu?on=1`. */
export async function activerApercu(page: Page): Promise<void> {
  await loginAsAdmin(page);
  const r = await page.goto("/api/refonte/apercu?on=1");
  expect(r?.ok()).toBe(true);
}

export async function eteindreApercu(page: Page): Promise<void> {
  await page.goto("/api/refonte/apercu?on=0");
}

/** `href` internes distincts de `<main>` (sans ancre, sans mailto/tel). */
export async function liensDuMain(page: Page): Promise<string[]> {
  const hrefs = await page
    .locator("main a[href]")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  return [
    ...new Set(
      hrefs
        .filter((h) => h.startsWith("/") && !h.startsWith("//"))
        .map((h) => h.split("#")[0] ?? ""),
    ),
  ];
}

/**
 * Chaque lien interne de `<main>` répond (statut < 400, redirections suivies). Les URL sont dédoublonnées
 * (`liensDuMain`) et demandées en parallèle par paquets de 6 : une par une, la boucle dépassait les 30 s
 * d'un test sur un runner chargé. Les liens ne dépendent pas de la largeur d'écran : à appeler à une seule largeur.
 * `garder` filtre les liens à vérifier (échantillonnage). Retourne le nombre de requêtes émises.
 */
export async function verifierLiensDuMain(
  page: Page,
  garder: (href: string) => boolean = () => true,
): Promise<number> {
  const hrefs = (await liensDuMain(page)).filter(garder);
  for (let i = 0; i < hrefs.length; i += 6) {
    const lot = hrefs.slice(i, i + 6);
    const statuts = await Promise.all(
      lot.map(async (h) => (await page.request.get(h, { maxRedirects: 5 })).status()),
    );
    statuts.forEach((statut, k) => expect(statut, lot[k]).toBeLessThan(400));
  }
  return hrefs.length;
}

/** axe : aucune violation grave ni critique. */
export async function axeSansErreur(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const graves = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => v.id)).toEqual([]);
}
