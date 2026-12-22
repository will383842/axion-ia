import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { loginAsAdmin } from "../fixtures/admin-auth";
import { DELAI_REQUETE_MS, budgetLiensMs, statutsDesLiens } from "./liens-du-main";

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
 * (`liensDuMain`), demandées en HEAD puis en GET si le HEAD échoue, par lots de 12 (`liens-du-main.ts`). Le délai du
 * test est allongé selon le nombre de liens : sur un runner chargé, un plafond fixe de 30 s cassait `/fr/faq`.
 * Les liens ne dépendent pas de la largeur d'écran : à appeler à une seule largeur.
 * `garder` filtre les liens à vérifier (échantillonnage). Retourne le nombre de liens vérifiés.
 */
export async function verifierLiensDuMain(
  page: Page,
  garder: (href: string) => boolean = () => true,
): Promise<number> {
  const hrefs = (await liensDuMain(page)).filter(garder);
  const info = test.info();
  info.setTimeout(info.timeout + budgetLiensMs(hrefs.length));
  const options = { maxRedirects: 5, timeout: DELAI_REQUETE_MS };
  const statuts = await statutsDesLiens(hrefs, {
    head: async (h) => (await page.request.head(h, options)).status(),
    get: async (h) => (await page.request.get(h, options)).status(),
  });
  expect(statuts).toHaveLength(hrefs.length);
  for (const { href, statut, methode } of statuts)
    expect(statut, `${href} (${methode})`).toBeLessThan(400);
  return hrefs.length;
}

/** axe : aucune violation grave ni critique. */
export async function axeSansErreur(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const graves = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  // Le détail de chaque nœud (cible, message, éléments empilés au centre) est dans le message : « color-contrast » seul ne dit pas où.
  const detail = async (v: (typeof graves)[number]): Promise<string> => {
    const nœuds = await Promise.all(
      v.nodes.map(async (n) => {
        const dessus = await page
          .evaluate(
            (sel) => {
              const e = document.querySelector(sel);
              if (!e) return "";
              // Comme axe : le nœud est amené à l'écran avant la lecture de ce qui l'empile.
              const avant = window.scrollY;
              e.scrollIntoView({ block: "center" });
              const r = e.getBoundingClientRect();
              const pile = document
                .elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2)
                .slice(0, 4)
                .map((x) => {
                  const f = getComputedStyle(x);
                  return `${x.tagName.toLowerCase()}.${String(x.className).slice(0, 30)}(${f.position},${f.backgroundColor})`;
                })
                .join(" > ");
              window.scrollTo(0, avant);
              return pile;
            },
            String(n.target[n.target.length - 1]),
          )
          .catch(() => "");
        return `${n.target.join(" ")} : ${n.any[0]?.message ?? ""} [dessus : ${dessus}]`.slice(
          0,
          380,
        );
      }),
    );
    return `${v.id} ${nœuds.join(" | ")}`;
  };
  expect(await Promise.all(graves.map(detail))).toEqual([]);
}

/**
 * La feuille v2027 `fragment` (ex. `"journee-ia.css"`, `"/appel.css"`) est présente ET non vide.
 * Elle est écrite dans le HTML (feuille-en-ligne.tsx), sous deux formes :
 * - feuille de PAGE : `<style data-feuille="/refonte/pages/<cle>.css">`, laissée dans la page (jamais remontée) ;
 * - socle et nav : `<style data-href="…">` remonté dans `<head>` ; React peut regrouper plusieurs `href` séparés par
 *   des espaces dans un seul `data-href`, d'où la comparaison par jeton.
 * Le repli `<link rel="stylesheet">` (lecture du fichier impossible côté serveur) reste accepté.
 * Faux si rien ne correspond : l'assertion peut échouer.
 */
export async function feuilleAppliquee(page: Page, fragment: string): Promise<boolean> {
  return page.evaluate((f) => {
    const enLigne = [
      ...document.querySelectorAll<HTMLStyleElement>("style[data-feuille], style[data-href]"),
    ].some(
      (s) =>
        (s.getAttribute("data-feuille") ?? s.getAttribute("data-href") ?? "")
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

/* ------------------------------------------------------------------------------------------------------------------
 * CONTRÔLE DE FORME UNIQUE (TF, 2026-12-21)
 *
 * Les contrôles de forme étaient recopiés dans une vingtaine de specs, avec des règles différentes (12 passages
 * rouges sur 18 venaient de là). Ils sont réunis ici. Règles :
 *   - texte courant : 16 px au téléphone (largeur < 768 px), 14 px sur ordinateur ;
 *   - image déformée : seulement `object-fit: fill` (le défaut) dont le ratio affiché s'écarte de plus de 2 % du ratio
 *     du fichier. `cover`, `contain`, `none`, `scale-down` ne déforment pas : exclues ; une image `.svg` aussi (le dessin est ajusté, pas étiré) ;
 *   - débordement : la page ne défile pas en largeur, et aucun élément visible ne dépasse l'écran, sauf le contenu d'une
 *     zone à défilement voulu ou rognée (`overflow-x: auto|scroll|hidden|clip`) dont le conteneur, lui, tient dans l'écran ;
 *   - texte comparé : espaces insécables (U+00A0, U+202F) normalisées avant comparaison.
 * Ce qui reste aussi strict qu'avant ne vit pas ici : contraste (`axeSansErreur`), un seul `<main>` et `<h1>`
 * (`unSeulMainEtH1`), JSON-LD unique (`jsonLdUnique`), liens (`verifierLiensDuMain`), noindex (`robotsAttendu`).
 * Chaque règle est prouvée par `outils.spec.ts` : elle rougit encore sur un vrai défaut.
 * ---------------------------------------------------------------------------------------------------------------- */

/** Largeur sous laquelle l'écran est un téléphone : texte courant à 16 px (14 px au-delà). */
export const LARGEUR_ORDINATEUR = 768;

/** Taille minimale du texte courant, en pixels, pour une largeur d'écran. */
export const tailleMinimaleTexte = (largeur: number): number =>
  largeur < LARGEUR_ORDINATEUR ? 16 : 14;

export interface OptionsForme {
  /** Racine mesurée. Défaut : `.p27` (page v2027), sinon `body`. */
  racine?: string;
  /** Sélecteur d'éléments hors contrôle (composant existant non modifié par la PR, pied de page partagé…). */
  exclure?: string;
  /** Sélecteur d'éléments hors du seul contrôle « hors de l'écran » (carrousels à défilement voulu dont le conteneur déborde lui-même). */
  exclureDebord?: string;
  /** Sélecteur d'éléments hors du seul contrôle de taille de texte (dérogation écrite : encarts partenaires, `.pa-mini` en 0,75 rem). */
  exclureTaille?: string;
}

export interface DefautsForme {
  /** Largeur de défilement en trop de la page, en pixels (0 attendu). */
  debordement: number;
  /** Textes sous la taille minimale. */
  petits: string[];
  /** Images étirées. */
  deformees: string[];
  /** Éléments visibles qui dépassent la largeur de l'écran. */
  debordants: string[];
}

/**
 * Mesure la forme de la page à la largeur courante de la fenêtre (dans le navigateur) et rend la liste des défauts. Ne lève rien : `exigerForme`
 * l'attend vide. Séparée pour que `outils.spec.ts` prouve que chaque règle rougit sur un vrai défaut.
 * À appeler sur une page STABLE (`pageStable`).
 */
export async function mesurerForme(page: Page, options: OptionsForme = {}): Promise<DefautsForme> {
  return page.evaluate(
    ({ racineSel, exclure, exclureDebord, exclureTaille }) => {
      const minimum = window.innerWidth < 768 ? 16 : 14; // même règle que `tailleMinimaleTexte`
      const racine = document.querySelector(racineSel) ?? document.body;
      const hors = (e: Element) =>
        !!e.closest("script,style,noscript,svg,[aria-hidden='true']") ||
        (exclure !== "" && !!e.closest(exclure));
      const visible = (e: Element) => {
        const r = e.getBoundingClientRect();
        const s = getComputedStyle(e);
        return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none";
      };
      const decrire = (e: Element) =>
        `${e.tagName.toLowerCase()}.${String(e.className)}`.slice(0, 80);

      const debordement = Math.max(
        0,
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );

      const petits: string[] = [];
      const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
      for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
        const el = n.parentElement;
        const t = (n.textContent ?? "").replace(/[\s\u00a0\u202f]+/g, " ").trim();
        if (!el || t === "" || hors(el) || !visible(el)) continue;
        if (exclureTaille !== "" && el.closest(exclureTaille)) continue;
        const px = parseFloat(getComputedStyle(el).fontSize);
        if (px < minimum - 0.01) petits.push(`${decrire(el)} ${px}px « ${t.slice(0, 30)} »`);
      }

      // Champs de saisie : pas de nœud texte (valeur, placeholder), donc mesurés à part. Sous 16 px au téléphone, iOS zoome.
      if (window.innerWidth < 768) {
        for (const c of racine.querySelectorAll("input, textarea, select")) {
          if (hors(c) || !visible(c)) continue;
          if (c instanceof HTMLInputElement && /^(hidden|checkbox|radio|range|file)$/.test(c.type))
            continue;
          const px = parseFloat(getComputedStyle(c).fontSize);
          if (px < 16 - 0.01) petits.push(`${decrire(c)} ${px}px (champ)`);
        }
      }

      const deformees: string[] = [];
      for (const i of racine.querySelectorAll<HTMLImageElement>("img")) {
        if (hors(i) || !i.complete || i.naturalWidth === 0 || i.naturalHeight === 0) continue;
        // Taille de mise en page (offset*) : insensible aux rotations décoratives.
        if (i.offsetWidth <= 2 || i.offsetHeight <= 2) continue;
        // SVG : `preserveAspectRatio` par défaut = « meet », le dessin est ajusté dans le cadre, jamais étiré.
        if (/\.svg(?:[?#]|$)/i.test(i.currentSrc || i.getAttribute("src") || "")) continue;
        if (getComputedStyle(i).objectFit !== "fill") continue; // cover, contain, none, scale-down : pas d'étirement
        const ecart = Math.abs(
          i.offsetWidth / i.offsetHeight / (i.naturalWidth / i.naturalHeight) - 1,
        );
        if (ecart > 0.02) deformees.push(i.currentSrc || i.getAttribute("src") || "?");
      }

      const l = document.documentElement.clientWidth;
      const dansDefilementVoulu = (e: Element) => {
        for (let a = e.parentElement; a; a = a.parentElement) {
          // On s'arrête AVANT la racine mesurée : `.p27` et `.rdm` portent `overflow-x: clip`, qui exempterait tout.
          if (a === racine || a.contains(racine)) return false;
          const ox = getComputedStyle(a).overflowX;
          // défilement voulu (auto, scroll) ou rognage (hidden, clip) d'un conteneur INTERNE à la page
          if (ox !== "auto" && ox !== "scroll" && ox !== "hidden" && ox !== "clip") continue;
          const r = a.getBoundingClientRect();
          // Un conteneur qui tient dans l'écran contient le débordement. Sinon (lui-même dans un rail, ex. `.fig` d'une
          // carte du rail `.sw-briques`), on remonte : c'est le rail qui doit tenir dans l'écran.
          if (r.right <= l + 1 && r.left >= -1) return true;
        }
        return false;
      };
      const debordants: string[] = [];
      for (const e of racine.querySelectorAll("*")) {
        if (hors(e) || (exclureDebord !== "" && e.closest(exclureDebord)) || dansDefilementVoulu(e))
          continue;
        const b = e.getBoundingClientRect();
        if (b.width > 0 && b.height > 0 && (b.right > l + 1 || b.left < -1)) {
          debordants.push(decrire(e));
        }
      }
      return {
        debordement,
        petits: petits.slice(0, 5),
        deformees: deformees.slice(0, 5),
        debordants: debordants.slice(0, 5),
      };
    },
    {
      racineSel: options.racine ?? ".p27",
      exclure: options.exclure ?? "",
      exclureDebord: options.exclureDebord ?? "",
      exclureTaille: options.exclureTaille ?? "",
    },
  );
}

/** Les quatre contrôles de forme, une seule règle pour toutes les pages : aucun défaut attendu. */
export async function exigerForme(page: Page, options: OptionsForme = {}): Promise<void> {
  const largeur = page.viewportSize()?.width ?? 1440;
  // Images différées : défiler et attendre leur chargement, sinon `mesurerForme` les ignore (non chargées).
  await pageStable(page);
  const d = await mesurerForme(page, options);
  expect(d.debordement, "la page défile en largeur").toBe(0);
  expect(d.petits, `texte sous ${tailleMinimaleTexte(largeur)} px`).toEqual([]);
  expect(d.deformees, "image étirée").toEqual([]);
  expect(d.debordants, "élément hors de l'écran").toEqual([]);
}

/** Espaces insécables (U+00A0, U+202F) et suites d'espaces ramenées à une espace : à appliquer avant toute comparaison de texte. */
export const normaliserTexte = (s: string): string => s.replace(/[\s\u00a0\u202f]+/g, " ").trim();

/** Texte de `<main>` normalisé. */
export async function texteDuMain(page: Page): Promise<string> {
  return normaliserTexte(await page.locator("main").innerText());
}

/** Une seule balise `<main>` et un seul `<h1>`. */
export async function unSeulMainEtH1(page: Page): Promise<void> {
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveCount(1);
}

const TYPES_SINGULIERS = new Set([
  "Organization",
  "WebSite",
  "WebPage",
  "FAQPage",
  "BreadcrumbList",
  "Product",
  "Service",
  "Course",
]);

/**
 * JSON-LD unique : aucun nœud identique deux fois, et jamais deux nœuds d'un type qui ne peut apparaître qu'une fois
 * par page (Organization, WebPage, FAQPage, BreadcrumbList…). Retourne les clés lues.
 */
export async function jsonLdUnique(page: Page): Promise<string[]> {
  const blocs = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((s) => s.map((e) => e.textContent ?? ""));
  return verifierJsonLdUnique(blocs);
}

/** Cœur de `jsonLdUnique`, sur des blocs déjà lus (testable sans navigateur). */
export function verifierJsonLdUnique(blocs: string[]): string[] {
  const cles: string[] = [];
  const empiler = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(empiler);
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (o["@graph"]) return empiler(o["@graph"]);
      const types = ([] as unknown[]).concat(o["@type"] ?? []).map(String);
      const singulier = types.find((t) => TYPES_SINGULIERS.has(t));
      cles.push(singulier ? `type:${singulier}` : JSON.stringify(o));
    }
  };
  for (const b of blocs) empiler(JSON.parse(b) as unknown);
  const doubles = cles.filter((c, i) => cles.indexOf(c) !== i).map((c) => c.slice(0, 80));
  expect(doubles, "JSON-LD en double").toEqual([]);
  return cles;
}
