// @vitest-environment node
/**
 * Plan 13, F.1 et F.2 : une seule échelle de caractères, et aucun débordement.
 * La première partie lit les feuilles (toujours jouée). La seconde MESURE chaque élément dans Chromium à 320, 380,
 * 768, 1366 et 2560 px : elle ne se joue que si un navigateur est installé (sinon signalée « sautée »).
 * `AA_CAPTURES=<dossier>` garde une capture par largeur.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PageApporteurs } from "../gabarits/Page";
import { entreeParSlug } from "../registre";
import { RACINE, TEMOIN, temoin } from "./essais";

const FEUILLES = join(RACINE, "public/refonte/pages");
const feuilles = readdirSync(FEUILLES).filter((f) => /^pages-apporteurs.*\.css$/.test(f));
const lire = (f: string) =>
  readFileSync(join(FEUILLES, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Déclarations de caractères écrites hors de l'échelle commune. */
function taillesEnDur(css: string): string[] {
  const tailles = [...css.matchAll(/(?<![-\w])font-size\s*:\s*([^;}]+)/g)]
    .map((m) => m[1]!.trim())
    .filter((v) => !/^var\(--aa-t-[a-z0-9]+\)$/.test(v));
  return [...tailles, ...(css.match(/(?<![-\w])font\s*:[^;}]+/g) ?? [])];
}

describe("feuilles des pages apporteurs", () => {
  it.each(feuilles)("%s : aucun font-size en dur", (f) => {
    expect(taillesEnDur(lire(f))).toEqual([]);
  });

  it("la règle rougit sur une taille en dur et sur le raccourci `font`", () => {
    expect(taillesEnDur(".a{font-size:18px}")).toEqual(["18px"]);
    expect(taillesEnDur(".a{font: 700 2rem serif}")).toHaveLength(1);
  });

  it.each(feuilles)("%s : toutes les règles sous .p27 .aa, aucune couleur en dur", (f) => {
    const css = lire(f);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(|hsla?\(/);
    for (const m of css.matchAll(/(?<=^|[{}])\s*([^{}@]+?)\s*\{/g)) {
      for (const s of m[1]!.split(",")) expect(s.trim()).toMatch(/^\.p27 \.aa\b/);
    }
  });

  it("l'échelle : texte courant 16 px au moins, petit texte 14 px au moins", () => {
    const css = lire("pages-apporteurs.css");
    const min = (v: string) => {
      const m = css.match(new RegExp(`--aa-t-${v}:\\s*(?:clamp\\()?([\\d.]+)rem`));
      return Number(m![1]) * 16;
    };
    for (const v of ["h1", "h2", "h3", "chapo", "corps"]) expect(min(v)).toBeGreaterThanOrEqual(16);
    for (const v of ["petit", "etiquette"]) expect(min(v)).toBeGreaterThanOrEqual(14);
  });
});

/** Le navigateur de Playwright, ou celui préinstallé des sessions cloud. */
const executable = (() => {
  for (const chemin of [() => chromium.executablePath(), () => "/opt/pw-browsers/chromium"]) {
    try {
      const c = chemin();
      if (existsSync(c)) return c;
    } catch {
      /* navigateur absent */
    }
  }
  return null;
})();

/** La page témoin seule, avec les jetons de couleur de `globals.css` et le socle (ni tête ni pied du site). */
async function document(): Promise<string> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const element = await PageApporteurs({ page: temoin(), entree: entreeParSlug(TEMOIN)! });
  const corps = renderToStaticMarkup(createElement("main", null, element));
  const globales = readFileSync(join(RACINE, "src/app/globals.css"), "utf8");
  const jetons = [...globales.matchAll(/^\s*(--(?:color|duration)-[\w-]+):\s*([^;]+);/gm)]
    .map((m) => `${m[1]}:${m[2]};`)
    .join("");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{${jetons}--font-sans:system-ui,sans-serif;--font-serif:Georgia,serif}*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}svg{display:block}body{font-family:var(--font-sans)}</style></head><body>${corps}</body></html>`;
}

/** Exécutée DANS la page : ce qui sort de la fenêtre, de son cadre, ou touche le bord. */
function mesurer(): string[] {
  const d = window.document;
  const sorties: string[] = [];
  const nom = (e: Element) => `${e.tagName.toLowerCase()}.${e.getAttribute("class") ?? ""}`;
  for (const e of d.querySelectorAll(".aa *")) {
    if (e.closest("svg") && e.tagName !== "svg") continue;
    const r = e.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.left < -0.5 || r.right > d.documentElement.clientWidth + 0.5) {
      sorties.push(`${nom(e)} sort de la fenêtre`);
    }
    const h = e as HTMLElement;
    if (h.clientWidth > 0 && h.scrollWidth > h.clientWidth + 1) {
      sorties.push(`${nom(e)} déborde de son cadre`);
    }
  }
  // Décors : bornés dans leur cadre, avec 8 px de marge au moins.
  for (const e of d.querySelectorAll(".aa-rond, .aa-piece, .aa-recu")) {
    const r = e.getBoundingClientRect();
    const c = e.parentElement!.getBoundingClientRect();
    if (Math.min(r.left - c.left, r.top - c.top, c.right - r.right, c.bottom - r.bottom) < 7.5) {
      sorties.push(`${nom(e)} à moins de 8 px du bord de son cadre`);
    }
  }
  return sorties;
}

describe.skipIf(!executable)("débordements mesurés dans Chromium", () => {
  let chrome: Browser;
  let html: string;
  beforeAll(async () => {
    chrome = await chromium.launch({ executablePath: executable! });
    html = await document();
  }, 60_000);
  afterAll(async () => {
    await chrome?.close();
  });

  it("la mesure rougit sur un élément qui sort et sur un décor collé au bord", async () => {
    const page = await chrome.newPage({ viewport: { width: 320, height: 768 } });
    await page.setContent(
      `<div class="aa"><p style="width:900px">trop large</p><div style="width:200px"><span class="aa-piece" style="display:block;width:20px;height:20px"></span></div></div>`,
    );
    const fautes = (await page.evaluate(mesurer)).join("\n");
    await page.close();
    expect(fautes).toMatch(/sort de la fenêtre/);
    expect(fautes).toMatch(/à moins de 8 px/);
  });

  it.each([320, 380, 768, 1366, 2560])("à %d px : rien ne sort", async (largeur) => {
    const page = await chrome.newPage({ viewport: { width: largeur, height: 768 } });
    await page.setContent(html, { waitUntil: "load" });
    const fautes = await page.evaluate(mesurer);
    const dossier = process.env["AA_CAPTURES"];
    if (dossier) {
      mkdirSync(dossier, { recursive: true });
      await page.screenshot({ path: join(dossier, `page-${largeur}.png`), fullPage: true });
      await page.screenshot({ path: join(dossier, `haut-${largeur}.png`) });
    }
    if (largeur === 1366) {
      // Bouton visible sans défiler à 1366 × 768, en laissant 100 px à la tête du site.
      const bouton = await page.locator(".aa-hero .aa-btn").boundingBox();
      expect(bouton!.y + bouton!.height).toBeLessThanOrEqual(668);
    }
    await page.close();
    expect([...new Set(fautes)]).toEqual([]);
  });
});
