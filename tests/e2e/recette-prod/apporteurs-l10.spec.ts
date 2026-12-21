// Recette des pages apporteurs en production : LECTURES SEULES (aucun envoi, aucune connexion).
// Adresse : RECETTE_BASE_URL (défaut https://axion-ia.com). Jamais jouée par la CI.
// Lancer : pnpm exec playwright test -c playwright.recette.config.ts
import { expect, test, type Page } from "@playwright/test";

const BASE = (process.env["RECETTE_BASE_URL"] ?? "https://axion-ia.com").replace(/\/$/, "");
const LARGEURS = [
  { nom: "390", width: 390, height: 844 },
  { nom: "1440", width: 1440, height: 900 },
] as const;

test.skip(
  !!process.env["CI"] && !process.env["RECETTE_BASE_URL"],
  "recette : RECETTE_BASE_URL absente en CI",
);

const SOUS_PAGES = new Set(["questionnaire", "retrait", "apercu", "contact"]);

async function lienFiches(page: Page): Promise<string[]> {
  await page.goto(`${BASE}/fr/equipe`, { waitUntil: "domcontentloaded" });
  const hrefs = await page
    .locator('a[href^="/fr/equipe/"]')
    .evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute("href") ?? ""));
  const uniques = new Set<string>();
  for (const h of hrefs) {
    const reste = h.split(/[?#]/)[0]!.replace("/fr/equipe/", "").replace(/\/$/, "");
    if (reste && !reste.includes("/") && !SOUS_PAGES.has(reste)) uniques.add(`/fr/equipe/${reste}`);
  }
  return [...uniques];
}

async function jsonLd(page: Page): Promise<unknown[]> {
  const blocs = await page.locator('script[type="application/ld+json"]').allTextContents();
  const noeuds: unknown[] = [];
  for (const b of blocs) {
    try {
      const v = JSON.parse(b) as { "@graph"?: unknown[] };
      noeuds.push(...(Array.isArray(v["@graph"]) ? v["@graph"] : [v]));
    } catch {
      /* bloc illisible : ignoré, le test Person échouera s'il manque */
    }
  }
  return noeuds;
}

const urlAbs = (u: string) => (u.startsWith("http") ? u : `${BASE}${u}`);

for (const l of LARGEURS) {
  test.describe(`recette apporteurs à ${l.nom} px`, () => {
    test.use({ viewport: { width: l.width, height: l.height } });

    test("1 · hub : 200, portraits -l2 sans 301, alt non vide", async ({ page, request }) => {
      const r = await page.goto(`${BASE}/fr/equipe`, { waitUntil: "domcontentloaded" });
      expect(r?.status()).toBe(200);
      const imgs = await page.locator("main img, img").evaluateAll((els) =>
        els.map((e) => ({
          src: (e as HTMLImageElement).currentSrc || (e as HTMLImageElement).src,
          alt: (e as HTMLImageElement).alt,
        })),
      );
      const portraits = imgs.filter((i) => /-l2/.test(i.src));
      expect(portraits.length, "aucun portrait -l2 sur le hub").toBeGreaterThan(0);
      for (const p of portraits) {
        expect(p.alt.trim(), `alt vide : ${p.src}`).not.toBe("");
        const rep = await request.get(urlAbs(p.src), { maxRedirects: 0 });
        expect(rep.status(), `redirection sur ${p.src}`).toBe(200);
      }
      for (const i of imgs) expect(i.alt.trim(), `alt vide : ${i.src}`).not.toBe("");
    });

    test("2 · chaque fiche : 200, bas du portrait visible", async ({ page }) => {
      const fiches = await lienFiches(page);
      expect(fiches.length).toBeGreaterThan(0);
      for (const f of fiches) {
        const r = await page.goto(`${BASE}${f}`, { waitUntil: "domcontentloaded" });
        expect(r?.status(), f).toBe(200);
        const img = page.locator("main img, img").filter({ hasNot: page.locator("nothing") });
        const mesure = await img.evaluateAll((els) => {
          const e = els.find((x) => /-l2/.test((x as HTMLImageElement).currentSrc)) as
            HTMLImageElement | undefined;
          if (!e) return null;
          const cadre = (e.parentElement ?? e).getBoundingClientRect();
          const cs = getComputedStyle(e);
          return {
            cadreRapport: cadre.width / cadre.height,
            position: cs.objectPosition,
            fit: cs.objectFit,
          };
        });
        expect(mesure, `portrait principal introuvable : ${f}`).not.toBeNull();
        const ratioOk = Math.abs(mesure!.cadreRapport - 4 / 5) <= 0.02 * (4 / 5);
        const ancreBas = /(100%|bottom)\s*$/.test(mesure!.position.trim());
        expect(
          ratioOk || ancreBas,
          `${f} : cadre ${mesure!.cadreRapport.toFixed(3)}, position ${mesure!.position}`,
        ).toBe(true);
      }
    });

    test("3 · JSON-LD Person : worksFor #organization, image = og:image", async ({ page }) => {
      const fiches = await lienFiches(page);
      for (const f of fiches) {
        await page.goto(`${BASE}${f}`, { waitUntil: "domcontentloaded" });
        const og = await page.locator('meta[property="og:image"]').first().getAttribute("content");
        const noeuds = await jsonLd(page);
        const p = noeuds.find((n) => {
          const t = (n as { "@type"?: string | string[] })["@type"];
          return t === "Person" || (Array.isArray(t) && t.includes("Person"));
        }) as { worksFor?: { "@id"?: string }; image?: string | { url?: string } } | undefined;
        expect(p, `Person absent : ${f}`).toBeDefined();
        expect(p!.worksFor?.["@id"] ?? "", f).toMatch(/#organization$/);
        const img = typeof p!.image === "string" ? p!.image : p!.image?.url;
        expect(og, `og:image absente : ${f}`).toBeTruthy();
        expect(img && urlAbs(img), f).toBe(urlAbs(og!));
      }
    });

    test("4 · apporteur inconnu : 307 vers Axion-IA.com, jamais 404", async ({ request }) => {
      const r = await request.get(`${BASE}/fr/equipe/n-existe-pas-recette`, { maxRedirects: 0 });
      expect(r.status()).toBe(307);
      const dest = new URL(r.headers()["location"] ?? "", BASE);
      expect(dest.hostname.replace(/^www\./, "")).toBe(
        new URL(BASE).hostname.replace(/^www\./, ""),
      );
    });

    test("5 et 6 · plan des images : chaque image 200 sans redirection, webp/avif", async ({
      request,
    }) => {
      const r = await request.get(`${BASE}/sitemaps/images-equipe.xml`);
      expect(r.status()).toBe(200);
      const xml = await r.text();
      const locs = [...xml.matchAll(/<image:loc>\s*([^<\s]+)\s*<\/image:loc>/g)].map((m) => m[1]!);
      expect(locs.length).toBeGreaterThan(0);
      for (const loc of locs.map((x) => x.replace(/&amp;/g, "&"))) {
        const rep = await request.get(loc, { maxRedirects: 0 });
        expect(rep.status(), `image du plan : ${loc}`).toBe(200);
        if (/-l2/.test(loc)) {
          expect(rep.headers()["content-type"] ?? "", loc).toMatch(/image\/(webp|avif)/);
        }
      }
    });

    test("7 · formulaire de contact présent et visible, non envoyé", async ({ page }) => {
      const fiches = await lienFiches(page);
      expect(fiches.length).toBeGreaterThan(0);
      await page.goto(`${BASE}${fiches[0]}/contact`, { waitUntil: "domcontentloaded" });
      const form = page.locator("form").first();
      await expect(form).toBeVisible();
      await expect(form.locator("textarea, input[type=email]").first()).toBeVisible();
    });

    test("8 · aucune erreur de console sur ces pages", async ({ page }) => {
      const erreurs: string[] = [];
      page.on("console", (m) => {
        if (m.type() === "error") erreurs.push(m.text());
      });
      page.on("pageerror", (e) => erreurs.push(e.message));
      const fiches = await lienFiches(page);
      for (const u of ["/fr/equipe", ...fiches, ...(fiches[0] ? [`${fiches[0]}/contact`] : [])]) {
        await page.goto(`${BASE}${u}`, { waitUntil: "load" });
      }
      expect(erreurs).toEqual([]);
    });
  });
}
