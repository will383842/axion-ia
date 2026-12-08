// PAGE FONDATEUR sur le gabarit collaborateur (F1, lot L3), COMME UN VISITEUR DANS UN NAVIGATEUR.
// DONNÉES ENTIÈREMENT FICTIVES sur une base d'essai — aucune requête vers la production.
//
//   interrupteur `equipe.page_fondateur_v2` allumé, AUCUN contenu fourni → page 200, H1, indexable,
//   aucun bloc vide ni « à fournir » ; un parcours (fictif) posé dans `equipe.fondateur.contenu`
//   → la section « parcours » s'affiche après revalidation ; 360 / 1280 / 2560 px sans débordement ;
//   la FAQ s'ouvre sans JavaScript (`<details>`).
//
// L'écran console de saisie (lot L2, `pc/f-fondateur-ssot`) n'est pas encore fusionné : le parcours
// est écrit directement dans `SiteSetting`, sous la même clé que celle que l'écran écrira.
//
// Pré-requis : serveur sur une base d'essai. La page est en ISR (24 h) : le test la revalide par
// `/api/internal/revalidate` si `REVALIDATE_SECRET` est posé (même valeur côté serveur) ; en
// `next dev` il n'y a pas de cache. Sans l'un ni l'autre, le test SE SAUTE en le disant.
// L'état des deux clés est sauvegardé avant et remis après.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { PrismaClient } from "../../prisma/generated/client/index.js";

const prisma = new PrismaClient();

const CHEMIN = "/fr/equipe/williams";
const CLE_INTERRUPTEUR = "equipe.page_fondateur_v2";
const CLE_CONTENU = "equipe.fondateur.contenu";

type Ligne = { key: string; value: unknown; description: string | null } | null;
let sauvegarde: { interrupteur: Ligne; contenu: Ligne } = { interrupteur: null, contenu: null };
let baseJoignable = true;

async function lire(cle: string): Promise<Ligne> {
  return prisma.siteSetting.findUnique({
    where: { key: cle },
    select: { key: true, value: true, description: true },
  }) as Promise<Ligne>;
}

async function poser(cle: string, value: object): Promise<void> {
  await prisma.siteSetting.upsert({
    where: { key: cle },
    create: { key: cle, value, description: "e2e equipe-fondateur (fictif)" },
    update: { value },
  });
}

async function remettre(cle: string, ligne: Ligne): Promise<void> {
  if (ligne) {
    await prisma.siteSetting.update({
      where: { key: cle },
      data: { value: ligne.value as object },
    });
  } else {
    await prisma.siteSetting.deleteMany({ where: { key: cle } });
  }
}

/** Revalide la page si le secret est connu ; rend `true` si la route a répondu 200. */
async function revalider(request: APIRequestContext): Promise<boolean> {
  const secret = process.env["REVALIDATE_SECRET"];
  if (!secret) return false;
  const r = await request.post("/api/internal/revalidate", {
    headers: { "X-Revalidate-Secret": secret, "content-type": "application/json" },
    data: { paths: [CHEMIN], purgeEdge: false },
  });
  return r.ok();
}

/** Attend que la page servie contienne `marqueur` (cache des interrupteurs : 30 s ; ISR : revalidé). */
async function attendrePage(request: APIRequestContext, marqueur: string): Promise<boolean> {
  const fin = Date.now() + 75_000;
  while (Date.now() < fin) {
    await revalider(request);
    const html = await (await request.get(CHEMIN)).text();
    if (html.includes(marqueur)) return true;
    await new Promise((r) => setTimeout(r, 3_000));
  }
  return false;
}

async function sansDebordement(page: Page): Promise<void> {
  const deborde = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(deborde, "aucun débordement horizontal").toBe(false);
}

test.describe("page fondateur (interrupteur allumé)", () => {
  test.describe.configure({ mode: "serial", timeout: 240_000 });

  test.beforeAll(async () => {
    try {
      sauvegarde = { interrupteur: await lire(CLE_INTERRUPTEUR), contenu: await lire(CLE_CONTENU) };
      await poser(CLE_INTERRUPTEUR, { actif: true, depuis: new Date().toISOString() });
      await prisma.siteSetting.deleteMany({ where: { key: CLE_CONTENU } });
    } catch {
      baseJoignable = false;
    }
  });

  test.afterAll(async ({ request }) => {
    if (baseJoignable) {
      await remettre(CLE_INTERRUPTEUR, sauvegarde.interrupteur);
      await remettre(CLE_CONTENU, sauvegarde.contenu);
      await revalider(request);
    }
    await prisma.$disconnect();
  });

  test("sans aucun contenu fourni : 200, H1, indexable, aucun bloc vide", async ({
    page,
    request,
  }) => {
    test.skip(!baseJoignable, "Base d'essai injoignable.");
    const servie = await attendrePage(request, 'data-gabarit="collaborateur"');
    test.skip(
      !servie,
      "Page v8 non servie : cache ISR déjà rempli et REVALIDATE_SECRET absent (poser le secret des deux côtés).",
    );

    const reponse = await page.goto(CHEMIN, { waitUntil: "domcontentloaded" });
    expect(reponse?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText(/Williams Jullin, fondateur d’Axion-IA\.com/);
    const robots = (await page.locator('meta[name="robots"]').getAttribute("content")) ?? "";
    expect(robots).not.toMatch(/noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/fr\/equipe\/williams$/,
    );

    const racine = page.locator('[data-gabarit="collaborateur"]');
    // Parcours et déclic non fournis : leurs sections n'existent pas (jamais un texte provisoire).
    for (const id of ["parcours", "chemin-ia"]) {
      await expect(racine.locator(`section#${id}`), id).toHaveCount(0);
    }
    await expect(racine).not.toContainText(/à fournir|provisoire/i);
    // Aucune section vide : chacune porte un titre et du texte.
    const textes = await racine
      .locator("section[aria-labelledby]")
      .evaluateAll((s) => s.map((e) => (e.textContent ?? "").trim().length));
    expect(textes.length).toBeGreaterThanOrEqual(6);
    for (const n of textes) expect(n).toBeGreaterThan(10);
    // Aucun script dans le gabarit (aucun composant client propre à la page).
    await expect(racine.locator("script")).toHaveCount(0);

    // FAQ : `<details>` natif, s'ouvre au clic.
    const premiere = racine.locator("#faq details").first();
    await premiere.locator("summary").click();
    await expect(premiere).toHaveAttribute("open", "");

    // Un seul JSON-LD sur la page fondateur, avec FAQPage.
    const jsonld = await page.locator('script[type="application/ld+json"]').allTextContents();
    const graphe = jsonld.map((t) => JSON.parse(t)).find((j) => Array.isArray(j["@graph"]));
    const types = (graphe?.["@graph"] ?? []).map((n: { "@type": string }) => n["@type"]);
    expect(types).toEqual(["Person", "ProfilePage", "Organization", "BreadcrumbList", "FAQPage"]);
  });

  test("largeurs 360, 1280, 2560 px : aucun débordement", async ({ page, request }) => {
    test.skip(!baseJoignable, "Base d'essai injoignable.");
    test.skip(
      !(await attendrePage(request, 'data-gabarit="collaborateur"')),
      "Page v8 non servie.",
    );
    for (const width of [360, 1280, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(CHEMIN, { waitUntil: "domcontentloaded" });
      await sansDebordement(page);
    }
  });

  test("un parcours fourni (fictif) apparaît après revalidation", async ({ page, request }) => {
    test.skip(!baseJoignable, "Base d'essai injoignable.");
    await poser(CLE_CONTENU, {
      parcours: [
        { periode: "E2E-PERIODE-1", fonction: "E2E-FONCTION-1" },
        { periode: "E2E-PERIODE-2", fonction: "E2E-FONCTION-2", international: true },
      ],
    });
    test.skip(
      !(await attendrePage(request, "E2E-FONCTION-2")),
      "Page non revalidée : REVALIDATE_SECRET absent.",
    );
    await page.goto(CHEMIN, { waitUntil: "domcontentloaded" });
    const etapes = page.locator("#parcours h4");
    // L'entrée « CEO » de la maquette v10b précède les étapes fournies.
    await expect(etapes).toHaveCount(3);
    await expect(etapes.nth(0)).toContainText("Fondateur et CEO");
    await expect(etapes.nth(1)).toContainText("E2E-FONCTION-1");
  });
});
