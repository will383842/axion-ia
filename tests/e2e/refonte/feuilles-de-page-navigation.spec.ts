import { test, expect, type Page } from "@playwright/test";
import { activerApercu, pageAllumee } from "./outils";

/**
 * Navigation CÔTÉ CLIENT, aller-retour, entre l'accueil et quatre pages : aucune feuille de page ne suit le visiteur.
 *
 * Suite de `feuille-de-page-sans-fuite.spec.ts` (un seul parcours, une seule largeur, un seul élément regardé). Ici, pour
 * chaque page et dans les deux sens, à 1440 et 390 px, sur CHAQUE page traversée :
 *   1. les feuilles de page du document (`[data-feuille]`) sont exactement celles de la page affichée : aucune d'une
 *      autre page, aucune en double, aucune dans `<head>` (une feuille remontée dans `<head>` n'en sort jamais) ;
 *   2. le titre (h1) et le premier paragraphe du premier écran sont lisibles : contraste mesuré entre la couleur du
 *      texte et le fond qui est réellement dessous (jamais de texte clair sur fond clair) ;
 *   3. au retour sur la page de départ, ces couleurs sont celles du premier chargement.
 *
 * Le fond est lu dans les styles calculés : première couleur opaque en remontant les parents, et toutes les couleurs
 * des dégradés traversés (chacune doit laisser le texte lisible). Limite connue : un fond porté par une image ou par
 * un pseudo-élément n'est pas vu.
 */

// Connexion admin (aperçu) pour la page encore éteinte : même budget que les autres specs de ce dossier.
test.describe.configure({ timeout: 90_000 });

// Comme les autres tests de ce dossier : projet `chromium` seulement (cookie d'aperçu `Secure`, parcours vérifié là).
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "parcours vérifié sur chromium seulement",
);

interface PageV2027 {
  nom: string;
  url: string;
  /** Clé de l'interrupteur (`src/lib/refonte/pages.ts`) : éteinte, la page n'est servie qu'en aperçu admin. */
  cle: string;
  /** Valeur de `data-page` sur `.p27`. */
  marqueur: string;
  /** Feuilles de page attendues (`public/refonte/pages/<nom>.css`), toutes et seulement elles. */
  feuilles: string[];
}

const ACCUEIL: PageV2027 = {
  nom: "accueil",
  url: "/fr",
  cle: "accueil",
  marqueur: "accueil",
  feuilles: ["accueil"],
};

const PAGES: PageV2027[] = [
  { nom: "tarifs", url: "/fr/tarifs", cle: "tarifs", marqueur: "tarifs", feuilles: ["tarifs"] },
  {
    nom: "journee-ia",
    url: "/fr/journee-ia",
    cle: "journee-ia",
    marqueur: "journee-ia",
    feuilles: ["journee-ia"],
  },
  {
    nom: "implementation",
    url: "/fr/implementation",
    cle: "mise-en-place",
    marqueur: "mise-en-place",
    // `maillage` : liens « par ville » de l'offre (`VillesOffre2027`).
    feuilles: ["maillage", "mise-en-place"],
  },
  {
    nom: "cas d'usage (trier les e-mails)",
    url: "/fr/ce-que-l-ia-fait/trier-les-e-mails",
    cle: "cas-usage",
    marqueur: "cas-usage",
    feuilles: ["cas-usage-emails"],
  },
];

const LARGEURS = [
  { largeur: 1440, hauteur: 900 },
  { largeur: 390, hauteur: 844 },
] as const;

/** Contraste minimal (WCAG AA) : 3 pour un grand titre, 4,5 pour le texte courant. */
const CONTRASTE_TITRE = 3;
const CONTRASTE_TEXTE = 4.5;
/** Délai de chaque attente de ce fichier (navigation, hydratation) : sous le budget du test. */
const DELAI = 20_000;

interface Texte {
  /** Élément mesuré (balise et classe). */
  ou: string;
  couleur: string;
  /** Fonds réellement sous le texte : la couleur opaque et, s'il y en a, chaque couleur des dégradés traversés. */
  fonds: string[];
  /** Plus petit contraste entre `couleur` et chacun des `fonds`. */
  contraste: number;
}

interface Releve {
  marqueur: string | null;
  /** Clés des feuilles de page du document, triées (une entrée par balise : un doublon apparaît deux fois). */
  feuilles: string[];
  /** Feuilles de page trouvées dans `<head>` (aucune attendue). */
  dansHead: string[];
  h1: Texte[];
  paragraphe: Texte[];
}

/** Feuilles de page et lisibilité du premier écran, mesurées dans le navigateur. */
async function relever(page: Page): Promise<Releve> {
  return page.evaluate(() => {
    type Rvb = [number, number, number, number];
    const lireCouleurs = (valeur: string): Rvb[] => {
      const out: Rvb[] = [];
      for (const m of valeur.matchAll(/rgba?\(([^)]+)\)/g)) {
        const n = (m[1] ?? "")
          .split(/[\s,/]+/)
          .filter(Boolean)
          .map(Number);
        out.push([n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 1]);
      }
      for (const m of valeur.matchAll(/color\(srgb ([^)]+)\)/g)) {
        const n = (m[1] ?? "")
          .split(/[\s/]+/)
          .filter(Boolean)
          .map(Number);
        out.push([(n[0] ?? 0) * 255, (n[1] ?? 0) * 255, (n[2] ?? 0) * 255, n[3] ?? 1]);
      }
      return out;
    };
    const sur = (c: Rvb, f: Rvb): Rvb => [
      c[0] * c[3] + f[0] * (1 - c[3]),
      c[1] * c[3] + f[1] * (1 - c[3]),
      c[2] * c[3] + f[2] * (1 - c[3]),
      1,
    ];
    const luminance = (c: Rvb): number => {
      const l = (v: number) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * l(c[0]) + 0.7152 * l(c[1]) + 0.0722 * l(c[2]);
    };
    const contraste = (a: Rvb, b: Rvb): number => {
      const [haut, bas] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
      return (haut + 0.05) / (bas + 0.05);
    };
    const ecrire = (c: Rvb): string => `rgb(${c.slice(0, 3).map(Math.round).join(", ")})`;
    const visible = (e: Element): boolean => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none";
    };

    /** Fonds sous un élément : couches translucides et dégradés d'abord, jusqu'à la première couleur opaque. */
    const fondsSous = (e: Element): Rvb[] => {
      const couches: Rvb[] = [];
      let base: Rvb = [255, 255, 255, 1];
      for (let a: Element | null = e; a; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.backgroundImage !== "none") couches.push(...lireCouleurs(s.backgroundImage));
        const c = lireCouleurs(s.backgroundColor)[0];
        if (c && c[3] >= 0.99) {
          base = c;
          break;
        }
        if (c && c[3] > 0) couches.push(c);
      }
      return [base, ...couches.map((c) => sur(c, base))];
    };

    /** Chaque élément qui porte directement du texte visible, sous `racine` (elle comprise). */
    const mesurer = (racine: Element): Texte[] => {
      const out: Texte[] = [];
      for (const e of [racine, ...racine.querySelectorAll("*")]) {
        if (e.closest("svg, [aria-hidden='true']") || !visible(e)) continue;
        const aDuTexte = [...e.childNodes].some(
          (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== "",
        );
        if (!aDuTexte) continue;
        const couleur = sur(
          lireCouleurs(getComputedStyle(e).color)[0] ?? [0, 0, 0, 1],
          [255, 255, 255, 1],
        );
        const fonds = fondsSous(e);
        out.push({
          ou: `${e.tagName.toLowerCase()}.${String(e.className)}`.slice(0, 60),
          couleur: ecrire(couleur),
          fonds: fonds.map(ecrire),
          contraste: Math.round(Math.min(...fonds.map((f) => contraste(couleur, f))) * 100) / 100,
        });
      }
      return out;
    };

    const racine = document.querySelector(".p27");
    const h1 = racine?.querySelector("h1") ?? null;
    const heros = h1?.closest("section, header") ?? h1?.parentElement ?? null;
    const paragraphe =
      [...(heros?.querySelectorAll("p") ?? [])].find(
        (p) => visible(p) && (p.textContent ?? "").trim() !== "",
      ) ?? null;
    const cle = (e: Element): string =>
      (e.getAttribute("data-feuille") ?? "")
        .replace(/^\/refonte\/pages\//, "")
        .replace(/\.css$/, "");
    return {
      marqueur: racine?.getAttribute("data-page") ?? null,
      feuilles: [...document.querySelectorAll("[data-feuille]")].map(cle).sort(),
      dansHead: [
        ...document.head.querySelectorAll(
          "[data-feuille], style[data-href], link[rel='stylesheet']",
        ),
      ]
        .map(
          (e) =>
            e.getAttribute("data-feuille") ??
            e.getAttribute("data-href") ??
            e.getAttribute("href") ??
            "",
        )
        .filter((h) => h.includes("/refonte/pages/")),
      h1: h1 ? mesurer(h1) : [],
      paragraphe: paragraphe ? mesurer(paragraphe) : [],
    };
  });
}

/** Ce qui doit rester identique entre le premier chargement et le retour : couleurs de texte et fonds. */
const couleurs = (r: Releve): string[] =>
  [...r.h1, ...r.paragraphe].map((t) => `${t.ou} ${t.couleur} sur ${t.fonds.join(" / ")}`);

/** La page affichée est bien `attendue`, avec ses seules feuilles, et son premier écran est lisible. */
async function exigerPageSaine(page: Page, attendue: PageV2027, etape: string): Promise<Releve> {
  await expect(page.locator(`.p27[data-page="${attendue.marqueur}"]`), etape).toHaveCount(1, {
    timeout: DELAI,
  });
  // La page quittée est démontée (une seule racine v2027), et ses feuilles avec elle.
  await expect(page.locator(".p27"), etape).toHaveCount(1, { timeout: DELAI });
  await expect
    .poll(async () => (await relever(page)).feuilles, { message: etape, timeout: DELAI })
    .toEqual([...attendue.feuilles].sort());
  const r = await relever(page);
  expect(r.dansHead, `${etape} : feuille de page remontée dans <head>`).toEqual([]);
  expect(r.h1.length, `${etape} : h1 introuvable ou vide`).toBeGreaterThan(0);
  expect(r.paragraphe.length, `${etape} : aucun paragraphe dans le premier écran`).toBeGreaterThan(
    0,
  );
  expect(
    r.h1.filter((t) => t.contraste < CONTRASTE_TITRE),
    `${etape} : titre illisible (contraste sous ${CONTRASTE_TITRE})`,
  ).toEqual([]);
  expect(
    r.paragraphe.filter((t) => t.contraste < CONTRASTE_TEXTE),
    `${etape} : premier paragraphe illisible (contraste sous ${CONTRASTE_TEXTE})`,
  ).toEqual([]);
  return r;
}

/**
 * Va à `url` SANS recharger le document : clic sur un lien interne visible de la page s'il y en a un (la page éteinte
 * n'est liée depuis aucune autre), sinon le routeur de Next (`window.next.router`, celui que les liens appellent).
 */
async function allerSansRecharger(page: Page, url: string): Promise<"lien" | "routeur"> {
  const liens = page.locator(`main a[href="${url}"], footer a[href="${url}"]`);
  let moyen: "lien" | "routeur" = "routeur";
  for (let i = 0; i < (await liens.count()); i += 1) {
    if (!(await liens.nth(i).isVisible())) continue;
    // Clic porté par le DOM : le bandeau des cookies peut recouvrir le pied de page à 390 px.
    await liens.nth(i).evaluate((a: HTMLElement) => a.click());
    moyen = "lien";
    break;
  }
  if (moyen === "routeur") {
    await page.evaluate((u) => {
      (window as unknown as { next: { router: { push: (u: string) => void } } }).next.router.push(
        u,
      );
    }, url);
  }
  await expect(page).toHaveURL(new RegExp(`${url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/?$`), {
    timeout: DELAI,
  });
  return moyen;
}

async function allerRetour(page: Page, depart: PageV2027, visitee: PageV2027): Promise<void> {
  if (!pageAllumee(depart.cle) || !pageAllumee(visitee.cle)) await activerApercu(page);

  // 1. Chargement direct de la page de départ : c'est la référence.
  const r = await page.goto(depart.url, { timeout: DELAI });
  expect(r?.ok(), `${depart.url} ne répond pas`).toBe(true);
  const reference = await exigerPageSaine(page, depart, `chargement de ${depart.url}`);
  // Hydratation finie : le routeur de Next est en place, les clics sont pris côté client.
  await page.waitForFunction(
    () => typeof (window as unknown as { next?: { router?: unknown } }).next?.router === "object",
    undefined,
    { timeout: DELAI },
  );
  await page.evaluate(() => {
    (window as unknown as { __depart?: boolean }).__depart = true;
  });
  const sansRechargement = (): Promise<boolean> =>
    page.evaluate(() => (window as unknown as { __depart?: boolean }).__depart === true);

  // 2. Aller : la page visitée ne garde rien de la page de départ.
  await allerSansRecharger(page, visitee.url);
  await exigerPageSaine(page, visitee, `${depart.url} puis ${visitee.url}`);
  expect(await sansRechargement(), "l'aller a rechargé le document : ce test ne prouve rien").toBe(
    true,
  );

  // 3. Retour : la page de départ est comme au premier chargement.
  await allerSansRecharger(page, depart.url);
  const retour = await exigerPageSaine(page, depart, `retour à ${depart.url} après ${visitee.url}`);
  expect(
    await sansRechargement(),
    "le retour a rechargé le document : ce test ne prouve rien",
  ).toBe(true);
  expect(couleurs(retour), "couleurs du premier écran changées au retour").toEqual(
    couleurs(reference),
  );
}

for (const { largeur, hauteur } of LARGEURS) {
  test.describe(`aller-retour côté client, ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: hauteur } });

    for (const p of PAGES) {
      test(`accueil, puis ${p.nom}, puis retour à l'accueil`, async ({ page }) => {
        await allerRetour(page, ACCUEIL, p);
      });

      test(`${p.nom}, puis accueil, puis retour à ${p.nom}`, async ({ page }) => {
        await allerRetour(page, p, ACCUEIL);
      });
    }
  });
}

/**
 * CONTRE-TÉMOIN : la mesure rougit sur le vrai défaut. On rejoue la fuite à la main sur l'accueil (la feuille d'une
 * autre page restée dans `<head>`, qui éclaircit le titre et le texte) : le relevé doit la nommer, et les contrastes
 * tomber sous les seuils. Sans ce test, des scénarios toujours verts ne prouveraient rien.
 */
test("contre-témoin : une feuille restée d'une autre page et un texte clair sur fond clair sont vus", async ({
  page,
}) => {
  if (!pageAllumee(ACCUEIL.cle)) await activerApercu(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const r = await page.goto(ACCUEIL.url, { timeout: DELAI });
  expect(r?.ok()).toBe(true);
  await exigerPageSaine(page, ACCUEIL, "accueil avant la fuite");

  await page.evaluate(() => {
    const fuite = document.createElement("style");
    fuite.setAttribute("data-feuille", "/refonte/pages/mise-en-place.css");
    fuite.textContent =
      ".p27 h1, .p27 h1 *, .p27 p, .p27 p * { color: rgb(250, 248, 243) !important; }";
    document.head.append(fuite);
  });
  const fuite = await relever(page);
  expect(fuite.feuilles).toEqual(["accueil", "mise-en-place"]);
  expect(fuite.dansHead).toEqual(["/refonte/pages/mise-en-place.css"]);
  expect(fuite.h1.filter((t) => t.contraste < CONTRASTE_TITRE).length).toBeGreaterThan(0);
  expect(fuite.paragraphe.filter((t) => t.contraste < CONTRASTE_TEXTE).length).toBeGreaterThan(0);
});

/**
 * Chargement direct : aucune feuille de page écrite deux fois. Ces pages posent deux blocs qui partagent
 * `maillage.css` (boutons d'action, puis maillage) : la feuille y était écrite deux fois.
 */
const SANS_DOUBLON: { url: string; cle: string }[] = [
  { url: "/fr/implementation/agents", cle: "mise-en-place-brique" },
  { url: "/fr/audit/cible", cle: "audit-niveau" },
];

for (const { url, cle } of SANS_DOUBLON) {
  test(`${url} : chaque feuille de page une seule fois, « maillage » comprise`, async ({
    page,
  }) => {
    if (!pageAllumee(cle)) await activerApercu(page);
    const r = await page.goto(url, { timeout: DELAI });
    expect(r?.ok(), `${url} ne répond pas`).toBe(true);
    const { feuilles, dansHead } = await relever(page);
    expect(feuilles).toContain("maillage");
    expect(feuilles.filter((f, i) => feuilles.indexOf(f) !== i)).toEqual([]);
    expect(dansHead).toEqual([]);
  });
}
