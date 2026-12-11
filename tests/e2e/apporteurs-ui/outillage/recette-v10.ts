// Recette de bout en bout du nouveau design (V10) : aides communes des parcours 29 à 43.
// Bac à sable seulement : données d'essai, aucun e-mail réel (garde de `bac-a-sable.ts`), jamais la production.
//
// Trois contrôles automatiques sur CHAQUE page rendue :
//   1. aucun débordement horizontal ;
//   2. aucun texte interdit (EXEC-DESIGN § 0 bis, point 7, et DECISIONS-WILL-RELAYEES : remboursement) ;
//   3. aucune taille de texte sous le minimum : 18 px côté espace, 15 px côté console.
//
// L'adresse visée se donne par `BASE_URL` (repli : `E2E_BASE_URL`, puis http://localhost:3000).
// Le dossier d'essai : `E2E_LIEN_PILOTE` (chemin du lien, `/apporteur/dossier/<id>/<jeton>`) si le serveur est
// déjà préparé ; sinon un apporteur fictif est semé en base locale par `monde.ts`. Dans les deux cas, le
// serveur doit être lancé avec `APPORTEUR_ESPACE_V10_PILOTES=<id du dossier>` et SANS
// `APPORTEUR_ESPACE_V10_ENABLED` : le V10 n'est allumé que pour ce dossier (parcours 29).
import { expect, test, type Page } from "@playwright/test";
import { apporteurMonde, type ApporteurMonde } from "./campagne";

export const LARGEURS = [390, 1280] as const;
export type Largeur = (typeof LARGEURS)[number];

/** Taille minimale du texte, en pixels (demande de Will : 18 côté espace, 15 côté console). */
export const TAILLE_MIN = { espace: 18, console: 15 } as const;

/** Adresse du serveur visé. */
export function baseUrl(): string {
  return (
    process.env["BASE_URL"] ??
    process.env["E2E_BASE_URL"] ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export const urlAbsolue = (chemin: string): string =>
  /^https?:\/\//.test(chemin)
    ? chemin
    : `${baseUrl()}${chemin.startsWith("/") ? "" : "/"}${chemin}`;

/** La recette ne se joue que si on la demande (elle exige un serveur avec le V10 allumé pour le pilote). */
export function sauterSansRecetteV10(): void {
  test.skip(
    process.env["E2E_RECETTE_V10"] !== "1",
    "recette V10 : serveur avec APPORTEUR_ESPACE_V10_PILOTES=<dossier d'essai> et E2E_RECETTE_V10=1",
  );
}

/** Refus net si le runner voit l'interrupteur général allumé : la recette vise UN dossier d'essai seulement. */
export function exigerInterrupteurGeneralEteint(): void {
  if (process.env["APPORTEUR_ESPACE_V10_ENABLED"] === "true") {
    throw new Error(
      "APPORTEUR_ESPACE_V10_ENABLED=true : la recette allume le V10 pour UN dossier d'essai (APPORTEUR_ESPACE_V10_PILOTES), jamais pour tous.",
    );
  }
}

/**
 * LE dossier d'essai du pilote : un seul pour toute la recette. Soit `E2E_LIEN_PILOTE` (lien d'un dossier déjà
 * préparé), soit `E2E_ID_PILOTE` (identifiant UUID listé dans `APPORTEUR_ESPACE_V10_PILOTES` du serveur : le
 * dossier fictif est semé avec cet identifiant en base locale, ou retrouvé s'il existe). Aucun repli aléatoire :
 * un dossier hors de la liste verrait l'ancien espace et la recette ne mesurerait pas le V10.
 */
export function dossierEssai(court = "recette-pilote"): ApporteurMonde {
  exigerInterrupteurGeneralEteint();
  const lien = process.env["E2E_LIEN_PILOTE"];
  if (lien) {
    const m = /\/apporteur\/dossier\/([^/]+)\/[^/]+/.exec(lien);
    if (!m) throw new Error("E2E_LIEN_PILOTE doit valoir /apporteur/dossier/<id>/<jeton>");
    return { id: m[1]!, email: "", lien: new URL(lien, "http://x").pathname };
  }
  const id = process.env["E2E_ID_PILOTE"];
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    throw new Error(
      "Poser E2E_LIEN_PILOTE (dossier préparé) ou E2E_ID_PILOTE (UUID listé dans APPORTEUR_ESPACE_V10_PILOTES du serveur).",
    );
  }
  return apporteurMonde(court, { id });
}

/** Adresse d'un écran de l'espace du dossier d'essai. */
export const ecranEspace = (ap: ApporteurMonde, suite = ""): string =>
  urlAbsolue(`${ap.lien.replace(/\/$/, "")}${suite}`);

// ── 1. Débordement ────────────────────────────────────────────────────────────────────────────────

export async function sansDebordement(page: Page): Promise<void> {
  const d = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(d, `défilement horizontal de ${d} px`).toBeLessThanOrEqual(0);
}

// ── 2. Textes interdits ───────────────────────────────────────────────────────────────────────────

export interface Interdit {
  id: string;
  motif: RegExp;
}

/**
 * Mots et tournures interdits (liste de Will, EXEC-DESIGN § 0 bis.7, décision « remboursement » du 10/12).
 * « Axion-IA » seul est refusé : la marque s'écrit « Axion-IA.com ».
 */
export const INTERDITS: readonly Interdit[] = [
  { id: "depuis 2023", motif: /depuis\s+2023/i },
  { id: "Grenoble", motif: /Grenoble/i },
  { id: "Aucun gain garanti", motif: /aucun\s+gain\s+garanti/i },
  { id: "point d'exclamation", motif: /!/ },
  { id: "il vous reste", motif: /il\s+vous\s+reste/i },
  { id: "Axion-IA sans .com", motif: /Axion-IA(?!\.com)/i },
  { id: "indépendant", motif: /ind[ée]pendant/i },
  { id: "bravo", motif: /\bbravo\b/i },
  { id: "reprise", motif: /\breprises?\b/i },
  { id: "prorata", motif: /prorata/i },
];

/** Cherche les interdits dans une liste de textes ; rend « motif : extrait » pour chaque trouvaille. */
export function chercherInterdits(textes: readonly string[]): string[] {
  const trouves: string[] = [];
  for (const t of textes) {
    for (const i of INTERDITS) {
      const m = i.motif.exec(t);
      if (m) {
        const debut = Math.max(0, m.index - 30);
        trouves.push(`${i.id} : « …${t.slice(debut, m.index + 40).replace(/\s+/g, " ")}… »`);
      }
    }
  }
  return trouves;
}

/**
 * Tout ce que la personne lit ou entend : texte visible, `aria-label`, `title`, `placeholder`, `alt`.
 * `portee` : l'espace se lit en entier ; la console se lit dans `main` (le menu général de l'administration
 * porte des pages qui ne relèvent pas des apporteurs).
 */
export async function textesRendus(
  page: Page,
  portee: "body" | "main" = "body",
): Promise<string[]> {
  return page.evaluate((racine) => {
    const debut = document.querySelector(racine) ?? document.body;
    const sortie: string[] = [];
    const visible = (e: Element): boolean => {
      const s = getComputedStyle(e);
      return s.display !== "none" && s.visibility !== "hidden";
    };
    const arbre = document.createTreeWalker(debut, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = arbre.nextNode(); n; n = arbre.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE) {
        const p = n.parentElement;
        const t = (n.textContent ?? "").trim();
        if (p && t && !["SCRIPT", "STYLE", "NOSCRIPT"].includes(p.tagName) && visible(p))
          sortie.push(t);
      } else {
        const e = n as Element;
        for (const a of ["aria-label", "title", "placeholder", "alt"]) {
          const v = e.getAttribute(a);
          if (v && v.trim()) sortie.push(v.trim());
        }
      }
    }
    return sortie;
  }, portee);
}

export async function aucunTexteInterdit(
  page: Page,
  portee: "body" | "main" = "body",
): Promise<void> {
  const trouves = chercherInterdits(await textesRendus(page, portee));
  expect(trouves, `textes interdits sur ${page.url()}`).toEqual([]);
}

// ── 3. Taille du texte ────────────────────────────────────────────────────────────────────────────

export interface TexteTropPetit {
  texte: string;
  taille: number;
  element: string;
}

/**
 * Exemptions écrites (EXEC-DESIGN § 0 bis.5) : la barre du bas de l'espace (14 px, charte § 14) et les
 * légendes dessinées en SVG (graphiques, 14 px). Tout le reste est mesuré.
 */
const EXEMPTIONS = { espace: ["nav.fixed", "svg"], console: ["svg"] } as const;

export async function textesTropPetits(
  page: Page,
  cote: keyof typeof TAILLE_MIN,
): Promise<TexteTropPetit[]> {
  return page.evaluate(
    ({ minimum, exemptions, racine }) => {
      const fautes = new Map<string, { texte: string; taille: number; element: string }>();
      const debut = document.querySelector(racine) ?? document.body;
      const arbre = document.createTreeWalker(debut, NodeFilter.SHOW_TEXT);
      for (let n = arbre.nextNode(); n; n = arbre.nextNode()) {
        const texte = (n.textContent ?? "").trim();
        const p = n.parentElement;
        if (!texte || !p || ["SCRIPT", "STYLE", "NOSCRIPT"].includes(p.tagName)) continue;
        if (exemptions.some((s) => p.closest(s))) continue;
        const s = getComputedStyle(p);
        const r = p.getBoundingClientRect();
        // Texte non visible (masqué, hors écran, réservé aux lecteurs d'écran) : pas mesuré.
        if (s.display === "none" || s.visibility === "hidden" || r.width < 2 || r.height < 2)
          continue;
        const taille = parseFloat(s.fontSize);
        if (taille < minimum - 0.01) {
          const cle = `${p.tagName}.${p.className}|${taille}`;
          if (!fautes.has(cle))
            fautes.set(cle, {
              texte: texte.slice(0, 50),
              taille,
              element: `${p.tagName.toLowerCase()}${p.className ? `.${String(p.className).trim().split(/\s+/).slice(0, 3).join(".")}` : ""}`,
            });
        }
      }
      return [...fautes.values()].slice(0, 15);
    },
    {
      minimum: TAILLE_MIN[cote],
      exemptions: [...EXEMPTIONS[cote]],
      // Console : le contenu seulement. Espace : toute la page.
      racine: cote === "console" ? "main" : "body",
    },
  );
}

export async function tailleDeTexteSuffisante(
  page: Page,
  cote: keyof typeof TAILLE_MIN,
): Promise<void> {
  const fautes = await textesTropPetits(page, cote);
  expect(
    fautes,
    `texte sous ${TAILLE_MIN[cote]} px sur ${page.url()} : ${fautes
      .map((f) => `« ${f.texte} » ${f.taille} px (${f.element})`)
      .join(" ; ")}`,
  ).toEqual([]);
}

// ── Contrôle complet d'un écran ───────────────────────────────────────────────────────────────────

/** Les trois contrôles automatiques, sur la page DÉJÀ ouverte. */
export async function controlerEcran(page: Page, cote: keyof typeof TAILLE_MIN): Promise<void> {
  await expect(page.locator("main h1").first()).toBeVisible({ timeout: 120_000 });
  await sansDebordement(page);
  await aucunTexteInterdit(page, cote === "console" ? "main" : "body");
  await tailleDeTexteSuffisante(page, cote);
}

/** Ouvre un écran de l'espace du dossier d'essai et joue les trois contrôles. */
export async function visiterEspace(page: Page, ap: ApporteurMonde, suite = ""): Promise<void> {
  const r = await page.goto(ecranEspace(ap, suite), { waitUntil: "domcontentloaded" });
  expect(r?.status(), `statut de ${suite || "l'accueil"}`).toBeLessThan(400);
  await controlerEcran(page, "espace");
}

/** Le dossier d'essai voit bien le NOUVEAU cadre (panneau « Mon travail » à 1280 px). */
export async function verifierCadreV10(page: Page): Promise<void> {
  await expect(page.getByText("Mon travail", { exact: true })).toBeVisible();
}

/** Clic sur un lien sans suivre sa cible hors de l'espace : rend le statut de la cible (même origine). */
export async function statutDuLien(page: Page, href: string): Promise<number> {
  const r = await page.request.get(new URL(href, page.url()).toString());
  return r.status();
}
