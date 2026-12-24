import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";

import {
  semerGalerie,
  slugsPublies,
  viderLimiteTelechargements,
} from "../fixtures/galerie-donnees";
import { baseLocaleDeTest } from "../fixtures/visibilite-donnees";
import { motifDeSautHorsCi } from "../fixtures/saut-ou-echec";

/**
 * TOUS les parcours de la galerie, au téléphone et à l'ordinateur : galerie, filtres, pagination, retour arrière, fiche,
 * voir en grand, téléchargement JPG et WebP, images voisines, fil d'Ariane, FAQ, cookies, menu, 404, image cachée.
 *
 * Base : semée par le vrai semeur du dépôt (`fixtures/semer-galerie.mjs`), base locale de test seulement.
 * Réseau : rien ne sort. Les adresses `https://axion-ia.com/images/…` (celles du JSON-LD, donc du bouton « Voir en
 * grand ») sont servies par le serveur testé ; tout autre hôte est coupé.
 */
test.describe.configure({ timeout: 90_000 });

const LIBRE = "axion-ia-audit-ia-gains-productivite-rentabilite";
const FONDATEUR = "axion-ia-williams-jullin-reunion-dirigeant";
const LOGO = "axion-ia-logo-horizontal-fond-blanc";
const RESERVEE = "e2e-galerie-photo-reservee";
const JAMAIS_PUBLIEE = "e2e-galerie-jamais-publiee";
const MASQUEE = "axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre";
const RETIREE = "axion-ia-williams-jullin-portrait-salle-de-reunion";

const CLE_COOKIES = "axion-cookie-consent-v2";
const PAR_PAGE = 24;

/** Slugs cachés (`images-masquees.ts`), lus dans le fichier : un test e2e n'importe pas `src/`. */
const MASQUEES: ReadonlySet<string> = new Set(
  [
    ...readFileSync(resolve("src/content/galerie/images-masquees.ts"), "utf8").matchAll(
      /slug: `\$\{A\}([^`]+)`/g,
    ),
  ].map((m) => `axion-ia-${m[1]}`),
);

const sansBase = !baseLocaleDeTest();

test.beforeAll(() => {
  if (sansBase) return;
  expect(MASQUEES.has(MASQUEE), "liste des images cachées lue").toBe(true);
  semerGalerie();
});

test.beforeEach(async ({ page, baseURL }) => {
  test.skip(sansBase, sansBase ? motifDeSautHorsCi("DATABASE_URL locale de test absente") : "");
  const local = new URL(baseURL!);
  await page.route(
    (u) => /^https?:$/.test(u.protocol) && u.host !== local.host,
    async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== "axion-ia.com" || !u.pathname.startsWith("/images/")) return route.abort();
      const r = await route.fetch({ url: `${local.origin}${u.pathname}${u.search}` });
      await route.fulfill({ response: r });
    },
  );
});

/** Choix de cookies déjà fait : le bandeau ne couvre pas la page (il a ses propres parcours plus bas). */
async function sansBandeau(page: Page, baseURL: string | undefined): Promise<void> {
  await page.context().addCookies([
    {
      name: CLE_COOKIES,
      value: encodeURIComponent(`declined|${Date.now()}`),
      url: baseURL!,
    },
  ]);
}

/**
 * Attend que React ait pris la main sur un élément écrit par le serveur. Un clic parti avant suit le comportement sans
 * JavaScript (voulu pour le lien « Cookies », qui mène alors à `/fr/cookies`).
 */
async function attendreReact(element: Locator): Promise<void> {
  await expect
    .poll(() => element.evaluate((e) => Object.keys(e).some((c) => c.startsWith("__reactFiber"))), {
      message: "React a pris la main sur l'élément",
      timeout: 15_000,
    })
    .toBe(true);
}

const fiche = (slug: string) => `/fr/galerie/${slug}`;
const slugDe = (href: string) => href.split("/").pop()!;

/** Fiches montrées dans la grille principale, dans l'ordre. */
async function slugsDeLaGrille(page: Page): Promise<string[]> {
  const hrefs = await page
    .locator("#images .gg-gal a.gg-img")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  for (const h of hrefs) expect(h).toMatch(/^\/fr\/galerie\/[a-z0-9-]+$/);
  return hrefs.map(slugDe);
}

/** Ce que la base dit d'une rubrique, images cachées retirées. */
const attendus = (module: string) =>
  slugsPublies(module)
    .filter((s) => !MASQUEES.has(s))
    .sort();

async function imageChargee(img: Locator): Promise<void> {
  await img.scrollIntoViewIfNeeded();
  await expect
    .poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0), {
      message: "image réellement affichée",
      timeout: 15_000,
    })
    .toBe(true);
}

async function rienNeDeborde(page: Page): Promise<void> {
  const trop = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(trop, "débordement horizontal en px").toBeLessThanOrEqual(0);
}

/** Tous les nœuds JSON-LD d'un type, quels que soient le script et le graphe qui les portent. */
async function noeuds(page: Page, type: string): Promise<Record<string, unknown>[]> {
  const textes = await page.locator('script[type="application/ld+json"]').allTextContents();
  return textes
    .flatMap((t) => {
      const j = JSON.parse(t) as Record<string, unknown>;
      return (j["@graph"] as Record<string, unknown>[] | undefined) ?? [j];
    })
    .filter((n) => n["@type"] === type);
}

/** Espaces et apostrophes unifiés : la typographie de l'écran n'est pas celle du JSON-LD, les mots si. */
const mots = (t: string) =>
  t
    .replace(/[\s\u00a0\u202f]+/g, " ")
    .replace(/’/g, "'")
    .trim();

const { defaultBrowserType: _t, ...TELEPHONE } = devices["Pixel 7"];
const { defaultBrowserType: _o, ...ORDINATEUR } = devices["Desktop Chrome"];

for (const appareil of [
  { nom: "téléphone", mobile: true, options: TELEPHONE },
  {
    nom: "ordinateur",
    mobile: false,
    options: { ...ORDINATEUR, viewport: { width: 1440, height: 900 } },
  },
]) {
  test.describe(`galerie, ${appareil.nom}`, () => {
    test.use(appareil.options);

    /** Au téléphone le bloc est replié et s'ouvre au doigt ; à l'ordinateur il est déjà ouvert, sans clic. */
    async function deplier(bloc: Locator, contenu: Locator): Promise<void> {
      if (appareil.mobile) {
        await expect(contenu).toBeHidden();
        await bloc.locator("summary").first().click();
      }
      await expect(contenu).toBeVisible();
    }

    test("galerie : images affichées, chaque vignette mène à une fiche qui existe", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      const erreurs: string[] = [];
      page.on("pageerror", (e) => erreurs.push(e.message));
      const r = await page.goto("/fr/galerie");
      expect(r?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toContainText("Banque d’images");

      const slugs = await slugsDeLaGrille(page);
      expect(slugs.length).toBeGreaterThan(20);
      expect(new Set(slugs).size, "aucune image en double").toBe(slugs.length);
      await imageChargee(page.locator("#images .gg-gal img").first());
      await imageChargee(page.locator("#images .gg-gal img").last());

      const statuts = await Promise.all(
        slugs.map(async (s) => [s, (await page.request.get(fiche(s))).status()] as const),
      );
      expect(statuts.filter(([, s]) => s !== 200)).toEqual([]);
      await rienNeDeborde(page);
      expect(erreurs).toEqual([]);
    });

    test("filtres : chaque rubrique montre ses images, et seulement les siennes", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      await page.goto("/fr/galerie");
      const filtres = page.getByRole("navigation", { name: "Filtrer par rubrique" });
      await expect(filtres.getByRole("link", { name: "Toutes" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      const liens = await filtres
        .locator('a[href*="module="]')
        .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
      expect(liens).toHaveLength(7);

      for (const href of liens) {
        const rubrique = new URL(href, baseURL).searchParams.get("module")!;
        await filtres.locator(`a[href="${href}"]`).click();
        await page.waitForURL(`**${href}`);
        await expect(filtres.locator("[aria-current]")).toHaveAttribute("href", href);
        const base = attendus(rubrique);
        const vus = await slugsDeLaGrille(page);
        expect(vus.length, rubrique).toBe(Math.min(PAR_PAGE, base.length));
        expect(
          vus.filter((s) => !base.includes(s)),
          `${rubrique} : images d'une autre rubrique, ou cachées`,
        ).toEqual([]);
        if (rubrique !== "logo") {
          await expect(page.locator("#images .ac-chapo")).toContainText(`${base.length} image`);
        }
      }

      await filtres.getByRole("link", { name: "Toutes" }).click();
      await page.waitForURL("**/fr/galerie");
      await expect(page.locator("#themes")).toBeVisible();
    });

    test("filtres : chaque thème et chaque région ouvre sa propre vue", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      for (const [liens, cle, rubrique] of [
        ["#themes .gg-chip", "theme", "implementations"],
        ["#villes h3 a", "region", "ville"],
      ] as const) {
        const base = attendus(rubrique);
        const vues: string[][] = [];
        for (const i of [0, 1]) {
          await page.goto("/fr/galerie");
          const lien = page.locator(liens).nth(i);
          const nom = (await lien.innerText()).trim();
          await lien.click();
          await page.waitForURL((u) => u.searchParams.has(cle));
          expect(new URL(page.url()).searchParams.get("module")).toBe(rubrique);
          await expect(page.getByRole("navigation", { name: "Fil d'Ariane" })).toContainText(nom);
          const vus = await slugsDeLaGrille(page);
          expect(vus.length, nom).toBeGreaterThan(0);
          expect(vus.filter((s) => !base.includes(s))).toEqual([]);
          vues.push(vus);
        }
        expect
          .soft(
            vues[0]!.filter((s) => vues[1]!.includes(s)),
            `${cle} : deux vues différentes ne montrent pas la même image`,
          )
          .toEqual([]);
      }
    });

    test("pagination : « Suivant » parcourt toute la rubrique, sans trou ni doublon", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      const base = attendus("implementations");
      const derniere = Math.ceil(base.length / PAR_PAGE);
      expect(derniere, "il faut au moins 3 pages pour un vrai parcours").toBeGreaterThanOrEqual(3);

      await page.goto("/fr/galerie?module=implementations");
      const pages = page.getByRole("navigation", { name: "Pagination" });
      await expect(pages.getByRole("link", { name: "Précédent" })).toHaveCount(0);
      const vus: string[] = [];
      for (let n = 1; n <= derniere; n++) {
        await expect(pages.locator("[aria-current]")).toHaveText(String(n));
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          new RegExp(`module=implementations${n > 1 ? `&page=${n}` : ""}$`),
        );
        vus.push(...(await slugsDeLaGrille(page)));
        const suivant = pages.getByRole("link", { name: "Suivant" });
        if (n === derniere) {
          await expect(suivant).toHaveCount(0);
          break;
        }
        await suivant.click();
        await page.waitForURL((u) => u.searchParams.get("page") === String(n + 1));
      }
      expect([...vus].sort()).toEqual(base);

      await pages.getByRole("link", { name: "Précédent" }).click();
      await page.waitForURL((u) => u.searchParams.get("page") === String(derniere - 1));
      await pages.getByRole("link", { name: "1", exact: true }).click();
      await page.waitForURL((u) => !u.searchParams.has("page"));
      await expect(pages.locator("[aria-current]")).toHaveText("1");
    });

    test("retour arrière : fiche, page 2, rubrique, galerie, chacune comme on l'a laissée", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      await page.goto("/fr/galerie");
      await page.locator('#images a[href="/fr/galerie?module=implementations"]').click();
      await page.waitForURL("**/fr/galerie?module=implementations");
      const page1 = await slugsDeLaGrille(page);
      await page
        .getByRole("navigation", { name: "Pagination" })
        .getByRole("link", { name: "2", exact: true })
        .click();
      await page.waitForURL((u) => u.searchParams.get("page") === "2");
      const page2 = await slugsDeLaGrille(page);
      expect(page2).not.toEqual(page1);

      const vignette = page.locator("#images a.gg-img").nth(9);
      const href = (await vignette.getAttribute("href"))!;
      await vignette.click();
      await page.waitForURL(`**${href}`);
      await expect(page.locator(".gf-fig")).toBeVisible();

      await page.goBack();
      await page.waitForURL((u) => u.searchParams.get("page") === "2");
      await expect(page.locator("#images a.gg-img").first()).toBeVisible();
      expect(await slugsDeLaGrille(page)).toEqual(page2);
      // On retrouve l'image d'où l'on est parti, pas le haut de la page.
      await expect(page.locator(`#images a.gg-img[href="${href}"]`)).toBeInViewport();

      await page.goBack();
      await page.waitForURL((u) => !u.searchParams.has("page"));
      await expect(page.locator(`#images a.gg-img[href="${fiche(page1[0]!)}"]`)).toBeVisible();
      expect(await slugsDeLaGrille(page)).toEqual(page1);
      await page.goBack();
      await page.waitForURL("**/fr/galerie");
      await expect(page.locator("#themes")).toBeVisible();
    });

    test("fiche : image entière, titre, phrase, bouton, puis les blocs", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      const erreurs: string[] = [];
      page.on("pageerror", (e) => erreurs.push(e.message));
      await page.goto("/fr/galerie?module=audits");
      const vignette = page.locator(`#images figcaption a[href="${fiche(LIBRE)}"]`);
      const titre = mots(await vignette.innerText());
      // Défaut connu de Next 16.5.2 / React 19.2.8, sur tout le site : quitter une page avant que React ait repris ses
      // métadonnées laisse les anciennes (titre, robots, canonique) dans le `head`, à côté des nouvelles, durablement.
      // Rien n'est propre à la galerie : ce parcours part donc d'une page prête, et exige toujours UNE seule balise.
      await attendreReact(page.locator('meta[name="robots"]'));
      await vignette.click();
      await page.waitForURL(`**${fiche(LIBRE)}`);
      await expect(page.locator("h1")).toHaveCount(1);
      expect(mots(await page.locator("h1").innerText())).toBe(titre);
      await expect(page.locator(".gf-bref")).not.toBeEmpty();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index/);

      const img = page.locator(".gf-vitrine img");
      await imageChargee(img);
      await expect(img).toHaveAttribute("alt", /\S{3,}/);
      const g = await img.evaluate((e: HTMLImageElement) => {
        const i = e.getBoundingClientRect();
        const c = e.closest(".gf-cadre")!.getBoundingClientRect();
        return {
          affiche: i.width / i.height,
          reel: e.naturalWidth / e.naturalHeight,
          entiere:
            i.left >= c.left - 1 &&
            i.right <= c.right + 1 &&
            i.top >= c.top - 1 &&
            i.bottom <= c.bottom + 1,
        };
      });
      expect(Math.abs(g.affiche / g.reel - 1), "proportions respectées").toBeLessThan(0.02);
      expect(g.entiere, "image entière dans son cadre").toBe(true);

      await expect(page.getByRole("link", { name: "Télécharger JPG" })).toBeVisible();
      for (const id of ["description", "cles", "licence"]) {
        const bloc = page.locator(`#${id}`);
        await deplier(bloc, bloc.locator(".gf-dedans"));
      }
      await expect(page.locator("#licence")).toContainText("CC BY 4.0");
      await rienNeDeborde(page);
      expect(erreurs).toEqual([]);
    });

    test("voir en grand : l'image et le bouton ouvrent la vue agrandie, retour à la fiche", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      // Au téléphone, une image libre s'ouvre en la touchant ; le bouton « Voir en grand » n'y est visible que pour les
      // logos et les photos réservées.
      const cibles = [
        [LIBRE, ".gf-zoom.gf-ouvrir"],
        [appareil.mobile ? LOGO : LIBRE, ".gf-actions .gf-ouvrir"],
      ] as const;
      for (const [slug, cible] of cibles) {
        await page.goto(fiche(slug));
        const { width: largeur } = await sharp(resolve(`public/images/${slug}.webp`)).metadata();
        await page.locator(cible).click();
        const vue = page.locator(".gf-vue img");
        await expect(vue).toBeVisible();
        await expect
          .poll(() => vue.evaluate((e: HTMLImageElement) => e.naturalWidth), "pleine taille")
          .toBe(largeur);
        await page.locator(".gf-fermer").click();
        await expect(vue).toBeHidden();
        expect(new URL(page.url()).pathname, "on reste sur la fiche").toBe(fiche(slug));
      }
    });

    test("télécharger : JPG et WebP, vrais fichiers, à la bonne taille", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      await page.goto(fiche(LIBRE));
      const largeur = Number(await page.locator(".gf-vitrine img").getAttribute("width"));

      await viderLimiteTelechargements();
      const enregistrer = async (lien: Locator) => {
        const [t] = await Promise.all([page.waitForEvent("download"), lien.click()]);
        expect(await t.failure()).toBeNull();
        return { nom: t.suggestedFilename(), meta: await sharp((await t.path())!).metadata() };
      };

      const jpg = await enregistrer(page.getByRole("link", { name: "Télécharger JPG" }));
      expect(jpg.nom).toMatch(new RegExp(`^${LIBRE}.*\\.jpg$`));
      expect(jpg.meta.format).toBe("jpeg");
      expect(jpg.meta.width).toBe(largeur);
      expect(jpg.meta.xmp?.toString("utf8") ?? "", "licence dans le fichier").toContain(
        "creativecommons.org/licenses/by/4.0",
      );

      if (appareil.mobile) await page.locator("#cles summary").first().click();
      const webpLien = page.getByRole("link", { name: "Télécharger WebP" });
      await expect(webpLien).toBeHidden();
      await page.locator(".gf-fichier > summary").click();
      const webp = await enregistrer(webpLien);
      expect(webp.nom).toMatch(new RegExp(`^${LIBRE}.*\\.webp$`));
      expect(webp.meta.format).toBe("webp");
      expect(webp.meta.width).toBe(largeur);
      expect(new URL(page.url()).pathname, "on reste sur la fiche").toBe(fiche(LIBRE));
    });

    test("télécharger : ni photo réservée ni logo en tête, « Droits de l’image » s'ouvre", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      for (const slug of [RESERVEE, LOGO]) {
        await page.goto(fiche(slug));
        await expect(page.locator(".gf-actions .gf-btn.gf-ouvrir")).toBeVisible();
        await expect(page.locator(".gf-actions a[download]")).toHaveCount(0);
        await expect(page.locator("a[download]")).toHaveCount(slug === RESERVEE ? 0 : 2);
        // Au téléphone, le lien « Droits de l'image » est caché : on ouvre le bloc lui-même.
        if (appareil.mobile) await deplier(page.locator("#licence"), page.locator("#droits"));
        else await page.getByRole("link", { name: "Droits de l’image" }).click();
        await expect(page.locator("#droits")).toBeVisible();
        if (!appareil.mobile) await expect(page.locator("#droits")).toBeInViewport();
        await expect(page.locator("#droits")).toContainText(/droits réservés/i);
        await expect(page.locator("#licence")).not.toContainText("CC BY");
      }
    });

    test("images voisines : distinctes, affichées, et chacune mène à sa fiche", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      await page.goto(fiche(LIBRE));
      const bloc = page.locator("#voisines");
      await deplier(bloc, bloc.locator(".gf-voisines"));
      const liens = bloc.locator(".gf-voisines a");
      const slugs = (
        await liens.evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""))
      ).map(slugDe);
      expect(slugs.length).toBeGreaterThanOrEqual(4);
      expect(new Set(slugs).size).toBe(slugs.length);
      expect(slugs).not.toContain(LIBRE);
      expect(slugs.filter((s) => MASQUEES.has(s))).toEqual([]);
      for (const img of await liens.locator("img").all()) await imageChargee(img);

      const titre = mots(await liens.first().locator(".gf-voisine-t").innerText());
      await liens.first().click();
      await page.waitForURL(`**${fiche(slugs[0]!)}`);
      expect(mots(await page.locator("h1").innerText())).toBe(titre);

      await deplier(bloc, bloc.locator(".gf-voisines"));
      await page.getByRole("link", { name: "Voir toute la banque d’images" }).click();
      await page.waitForURL("**/fr/galerie");
    });

    test("images voisines du fondateur : seulement des images de lui", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      await page.goto(fiche(FONDATEUR));
      const bloc = page.locator("#voisines");
      await deplier(bloc, bloc.locator(".gf-voisines"));
      const slugs = (
        await bloc
          .locator(".gf-voisines a")
          .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""))
      ).map(slugDe);
      expect(slugs.length).toBeGreaterThan(0);
      for (const s of slugs) expect(s).toMatch(/^axion-ia-williams-jullin-/);
      expect(slugs).not.toContain(RETIREE);
      await expect(page.locator("#loin"), "aucune offre sur ces pages").toHaveCount(0);
    });

    test("fil d'Ariane : chaque niveau répond et le JSON-LD dit la même chose", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      await page.goto(fiche(LIBRE));
      const fil = page.getByRole("navigation", { name: "Fil d'Ariane" });
      await deplier(page.locator(".gf-situer"), fil);
      const etapes = (await fil.locator("li").allInnerTexts()).map(mots);
      expect(etapes.slice(0, 3)).toEqual(["Accueil", "Ressources", "Banque d'images"]);
      expect(etapes).toHaveLength(5);
      await expect(fil.locator('[aria-current="page"]')).toHaveCount(1);
      await expect(fil.locator("li").last()).toHaveAttribute("aria-current", "page");
      await expect(fil.locator("li").last().locator("a")).toHaveCount(0);

      const listes = await noeuds(page, "BreadcrumbList");
      expect(listes).toHaveLength(1);
      const jsonLd = listes[0]!["itemListElement"] as { name: string }[];
      expect(jsonLd.map((e) => mots(e.name))).toEqual(etapes);

      const hrefs = await fil
        .locator("a")
        .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
      for (const h of hrefs)
        expect((await page.request.get(h, { maxRedirects: 0 })).status(), h).toBe(200);

      await fil.locator("a").last().click();
      await page.waitForURL("**/fr/galerie?module=audits");
      expect(await slugsDeLaGrille(page)).toContain(LIBRE);
    });

    test("FAQ : une réponse ouverte à la fois, identique au FAQPage", async ({ page, baseURL }) => {
      await sansBandeau(page, baseURL);
      for (const [url, bloc] of [
        ["/fr/galerie", "#faq-galerie"],
        [fiche(LIBRE), "#faq-image"],
      ] as const) {
        await page.goto(url);
        const faq = page.locator(bloc);
        if (url !== "/fr/galerie") await deplier(page.locator("#faq"), faq);
        const lignes = faq.locator("details");
        const nb = await lignes.count();
        expect(nb).toBeGreaterThanOrEqual(2);

        for (let i = 0; i < nb; i++) {
          await expect(lignes.nth(i).locator("[data-faq-a]")).toBeHidden();
          await lignes.nth(i).locator("summary").click();
          await expect(lignes.nth(i).locator("[data-faq-a]")).toBeVisible();
          await expect(faq.locator("details[open]")).toHaveCount(1);
        }

        const visible = await lignes.evaluateAll((ds) =>
          ds.map((d) => [
            d.querySelector("[data-faq-q]")?.textContent ?? "",
            d.querySelector("[data-faq-a]")?.textContent ?? "",
          ]),
        );
        const pagesFaq = await noeuds(page, "FAQPage");
        expect(pagesFaq).toHaveLength(1);
        const jsonLd = pagesFaq[0]!["mainEntity"] as {
          name: string;
          acceptedAnswer: { text: string };
        }[];
        expect(jsonLd.map((q) => [mots(q.name), mots(q.acceptedAnswer.text)])).toEqual(
          visible.map((v) => v.map(mots)),
        );
      }
    });

    for (const [bouton, valeur] of [
      ["Accepter", "accepted"],
      ["Refuser", "declined"],
    ] as const) {
      test(`cookies, « ${bouton} » : le bandeau part, le choix tient, on peut en changer`, async ({
        page,
      }) => {
        const bandeau = page.getByRole("dialog", { name: /cookies/i });
        await page.goto(fiche(LIBRE));
        await expect(bandeau).toBeVisible();
        const cookiesAvant = (await page.context().cookies()).map((c) => c.name);
        expect(cookiesAvant, "rien avant le choix").not.toContain(CLE_COOKIES);

        await bandeau.getByRole("button", { name: bouton }).click();
        await expect(bandeau).toBeHidden();
        const cookie = (await page.context().cookies()).find((c) => c.name === CLE_COOKIES);
        expect(decodeURIComponent(cookie?.value ?? "")).toMatch(new RegExp(`^${valeur}\\|\\d+$`));

        // Le bandeau parti, le bouton de téléchargement reçoit bien le clic (essai à blanc, sans télécharger).
        await page.getByRole("link", { name: "Télécharger JPG" }).click({ trial: true });

        await page.reload();
        await expect(page.locator("h1")).toBeVisible();
        await expect(bandeau).toBeHidden();
        await page.goto("/fr/galerie");
        await expect(page.locator("h1")).toBeVisible();
        await expect(bandeau).toBeHidden();

        const rouvrir = page.locator('footer [data-cookies="rouvrir"]');
        await attendreReact(rouvrir);
        await rouvrir.click();
        await expect(bandeau).toBeVisible();
      });
    }

    test("menu : s'ouvre, se ferme, et mène ailleurs", async ({ page, baseURL }) => {
      await sansBandeau(page, baseURL);
      await page.goto(fiche(LIBRE));
      if (appareil.mobile) {
        const ouvrir = page.getByRole("button", { name: "Ouvrir le menu" });
        const menu = page.getByRole("dialog", { name: "Menu" });
        await expect(menu).toHaveCount(0);
        await ouvrir.click();
        await expect(menu).toBeVisible();
        await menu.getByRole("button", { name: "Fermer le menu" }).click();
        await expect(menu).toBeHidden();
        await expect(ouvrir, "le focus revient au bouton").toBeFocused();
        await ouvrir.click();
        await page.keyboard.press("Escape");
        await expect(menu).toBeHidden();
        await ouvrir.click();
        await menu.locator('a[href="/fr/tarifs"]').first().click();
        await page.waitForURL("**/fr/tarifs");
        await expect(menu).toBeHidden();
      } else {
        const entete = page.locator('[data-chrome="entete-public"]');
        const bouton = entete.getByRole("button", { name: /Ressources/ });
        await expect(bouton).toHaveAttribute("aria-expanded", "false");
        // Clavier : la souris ouvre aussi au survol, un clic refermerait alors le panneau.
        await bouton.focus();
        await page.keyboard.press("Enter");
        await expect(bouton).toHaveAttribute("aria-expanded", "true");
        const panneau = page.locator(`[id="${await bouton.getAttribute("aria-controls")}"]`);
        await expect(panneau.locator("a").first()).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(bouton).toHaveAttribute("aria-expanded", "false");
        await entete.locator('a[href="/fr/tarifs"]').first().click();
        await page.waitForURL("**/fr/tarifs");
      }
      await expect(page.locator("h1").first()).toBeVisible();
    });

    test("404 : adresse inconnue, filtre inconnu, page trop loin", async ({ page, baseURL }) => {
      await sansBandeau(page, baseURL);
      for (const url of [
        fiche("image-qui-n-existe-pas"),
        "/fr/galerie?module=rubrique-inconnue",
        "/fr/galerie?module=implementations&theme=theme-inconnu",
        "/fr/galerie?module=implementations&page=99",
        "/fr/galerie?module=implementations&page=0",
        fiche(JAMAIS_PUBLIEE),
      ]) {
        const r = await page.goto(url);
        expect(r?.status(), url).toBe(404);
        // Lu dans la réponse du serveur, ce que reçoit un moteur.
        const robots = [...(await r!.text()).matchAll(/<meta name="robots" content="([^"]*)"/g)];
        expect(robots.length, url).toBeGreaterThan(0);
        for (const m of robots) expect(m[1], url).toMatch(/noindex/);
        await expect(page.locator(".gf-fig, #images")).toHaveCount(0);
      }
      // Limite partagée avec les parcours de téléchargement joués en même temps : elle répondrait 429 avant le 404.
      await viderLimiteTelechargements();
      const t = await page.request.get(`${fiche("image-qui-n-existe-pas")}/telecharger`);
      expect(t.status()).toBe(404);
      await expect(page.locator("h1")).toBeVisible();
      await page.locator('main a[href="/fr"]').first().click();
      await page.waitForURL("**/fr");
    });

    test("image cachée : sa page répond en noindex, aucune autre page ne la montre", async ({
      page,
      baseURL,
    }) => {
      await sansBandeau(page, baseURL);
      const r = await page.goto(fiche(MASQUEE));
      expect(r?.status()).toBe(200);
      await expect.soft(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^noindex/);
      await imageChargee(page.locator(".gf-vitrine img"));

      // Présente et publiée en base : son absence ci-dessous vient bien de la règle.
      expect(slugsPublies("audits")).toContain(MASQUEE);
      for (const url of ["/fr/galerie", "/fr/galerie?module=audits", fiche(LIBRE)]) {
        const html = await (await page.request.get(url)).text();
        expect([...html.matchAll(/href="\/fr\/galerie\/[a-z]/g)].length, url).toBeGreaterThan(3);
        const montrees = [...MASQUEES].filter((s) => html.includes(`/galerie/${s}`));
        expect.soft(montrees, url).toEqual([]);
      }
    });

    test("image retirée : son ancienne adresse ramène à la galerie", async ({ page, baseURL }) => {
      await sansBandeau(page, baseURL);
      const r = await page.request.get(fiche(RETIREE), { maxRedirects: 0 });
      expect(r.status()).toBe(301);
      await page.goto(fiche(RETIREE));
      expect(new URL(page.url()).pathname).toBe("/fr/galerie");
      await expect(page.locator("#themes")).toBeVisible();
    });
  });
}
