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
 * Textes sous la taille minimale. Charte (§ « Tailles minimales ») : corps 16 px au moins, légende 15 px, mention 14 px.
 * Les maquettes de la Journée IA et des Tarifs (référence, décision de Will du 19/12) composent leurs appuis à ces
 * paliers : fil d'Ariane, cadran, légendes de la rue, mentions sous un prix, date de mise à jour, signature de la FAQ.
 * Ces appuis ne peuvent donc descendre que jusqu'à 14 px ; tout le reste du texte reste à 16 px au moins.
 * Retourne les 5 premiers fautifs (« balise.classe taille »).
 */
const APPUIS = ".fil, .cadran, .rue-l, .src, .tc-p, .micro, .lb, .mo, .maj";
export async function textesTropPetits(page: Page): Promise<string[]> {
  return page.evaluate((appuis) => {
    const trop: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      ".p27 :is(p,li,a,span,b,summary,small)",
    )) {
      if (!el.childNodes.length || !el.offsetParent) continue;
      const aTexte = [...el.childNodes].some(
        (n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 0,
      );
      if (!aTexte) continue;
      const px = parseFloat(getComputedStyle(el).fontSize);
      const plancher = el.closest(appuis) ? 14 : 16;
      if (px < plancher) trop.push(`${el.tagName}.${el.className} ${px}px`);
    }
    return trop.slice(0, 5);
  }, APPUIS);
}

/**
 * Images déformées : ratio affiché différent du ratio naturel (à 2 % près). Exclus : « cover » (recadrée par la hauteur
 * fixe) et les SVG, que le navigateur ajuste sans jamais les étirer (`preserveAspectRatio` par défaut = « meet »). La
 * maquette des Tarifs fixe d'ailleurs `aspect-ratio: 390 / 180` sur la scène de nuit dont le ratio naturel est 390 / 200.
 */
export async function imagesDeformees(page: Page): Promise<(string | null)[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLImageElement>(".p27 img")]
      .filter((i) => i.naturalWidth > 0 && getComputedStyle(i).objectFit !== "cover")
      .filter((i) => !/\.svg(\?|$)/i.test(i.getAttribute("src") ?? ""))
      .filter((i) => {
        const r = i.getBoundingClientRect();
        if (r.width === 0) return false;
        return Math.abs(r.width / r.height - i.naturalWidth / i.naturalHeight) > 0.02;
      })
      .map((i) => i.getAttribute("src")),
  );
}
