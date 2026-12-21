import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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

/**
 * La feuille v2027 `fragment` (ex. `"journee-ia.css"`, `"/appel.css"`) est présente ET non vide.
 * Depuis VITESSE (feuille-en-ligne.tsx) elle est écrite en `<style data-href="…">` : React peut regrouper plusieurs
 * `href` séparés par des espaces dans un seul `data-href`, d'où la comparaison par jeton. Le repli `<link rel="stylesheet">`
 * (lecture du fichier impossible côté serveur) reste accepté. Faux si rien ne correspond : l'assertion peut échouer.
 */
export async function feuilleAppliquee(page: Page, fragment: string): Promise<boolean> {
  return page.evaluate((f) => {
    const enLigne = [...document.querySelectorAll<HTMLStyleElement>("style[data-href]")].some(
      (s) =>
        (s.getAttribute("data-href") ?? "")
          .split(/\s+/)
          .some((h) => h !== "" && h.split("?")[0]!.includes(f)) &&
        (s.textContent ?? "").trim().length > 0 &&
        (s.sheet?.cssRules.length ?? 0) > 0,
    );
    if (enLigne) return true;
    return [...document.styleSheets].some((s) => {
      if (!(s.href ?? "").includes(f)) return false;
      try {
        return s.cssRules.length > 0;
      } catch {
        return true; // feuille d'une autre origine : illisible, mais bien présente
      }
    });
  }, fragment);
}

/**
 * ÉTAT DE L'INTERRUPTEUR d'une page (`src/lib/refonte/pages.ts`), lu dans le fichier : un test e2e n'importe pas `src/`.
 * Les tests « aperçu éteint » / « aperçu allumé » dépendent de cet état : une page à « nouvelle » est servie au public
 * (marqueur, feuille, `index, follow`), une page à « ancienne » ne l'est qu'en aperçu admin (`noindex, nofollow`).
 * Ils lisent donc l'état au lieu de le supposer : l'allumage d'une page ne demande plus de toucher aux tests.
 */
export type ChoixPage = "ancienne" | "nouvelle";

export function interrupteurPage(cle: string): ChoixPage {
  const src = readFileSync(resolve(process.cwd(), "src/lib/refonte/pages.ts"), "utf8");
  const sansCommentaires = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const m = new RegExp(
    `^\\s*"?${cle.replace(/[-]/g, "\\-")}"?:\\s*"(ancienne|nouvelle)"`,
    "m",
  ).exec(sansCommentaires);
  if (!m) throw new Error(`clé « ${cle} » absente de src/lib/refonte/pages.ts`);
  return m[1] as ChoixPage;
}

export const pageAllumee = (cle: string): boolean => interrupteurPage(cle) === "nouvelle";

/**
 * `<meta name="robots">` attendu sur la version v2027 : indexable si la page est allumée, `noindex` sinon (aperçu).
 * `dependDesDonnees` : listes dont la règle anti soft-404 (inchangée depuis l'ancienne version) pose `noindex, follow`
 * tant qu'aucun contenu n'est publié (base E2E semée sans brève, sans article ni rubrique garnie). Allumée, elles
 * acceptent donc `index, follow` (contenu publié) ou `noindex, follow` (liste vide) : jamais `nofollow`.
 */
export const robotsAttendu = (cle: string, opts: { dependDesDonnees?: boolean } = {}): RegExp =>
  pageAllumee(cle)
    ? opts.dependDesDonnees
      ? /^(?:no)?index, follow/
      : /^index, follow/
    : /noindex/;

/**
 * Attend que la page soit STABLE avant toute mesure de mise en page : (1) la feuille v2027 `feuille` appliquée
 * (si donnée), (2) les polices chargées (`document.fonts.ready`), (3) les images différées chargées : chaque `<img>`
 * passe en `loading="eager"`, la page est parcourue jusqu'en bas (le navigateur déclenche le chargement), puis on
 * attend `complete === true` et `naturalWidth > 0` pour chacune (15 s max), avant de revenir en haut.
 * Sans cela, une mesure faite à 768/1440 px part avant le chargement des images lazy ou de la feuille.
 */
export async function pageStable(page: Page, feuille?: string): Promise<void> {
  if (feuille) {
    await expect.poll(() => feuilleAppliquee(page, feuille), { timeout: 15_000 }).toBe(true);
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.querySelectorAll<HTMLImageElement>("img[loading='lazy']").forEach((i) => {
      i.loading = "eager";
    });
    const pas = Math.max(window.innerHeight / 2, 200);
    for (let y = 0; y < document.documentElement.scrollHeight; y += pas) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await page.waitForFunction(
    () =>
      [...document.images]
        .filter((i) => i.currentSrc !== "" && getComputedStyle(i).display !== "none")
        .every((i) => i.complete && i.naturalWidth > 0),
    undefined,
    { timeout: 15_000 },
  );
  await page.evaluate(async () => {
    window.scrollTo(0, 0);
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
  });
}
