import { expect, test, type Page } from "@playwright/test";

import { PrismaClient } from "../../../prisma/generated/client/index.js";

/**
 * Fiche d'image au téléphone, première visite : le bouton « Télécharger JPG » (ou « Voir en grand » d'un logo) se voit
 * et se touche SANS répondre au bandeau cookies, et le refus reste aussi facile que l'accord.
 * Données d'essai semées ici (la base E2E n'a aucune image), retirées à la fin.
 */
const prisma = new PrismaClient();
const PHOTO = "e2e-bandeau-fiche-photo";
/** Même rubrique que PHOTO : garantit au moins une image voisine. */
const VOISINE = "e2e-bandeau-fiche-voisine";
const LOGO = "e2e-bandeau-fiche-logo";
/** Mots longs : quatre lignes de titre au téléphone, le cas le plus haut. */
const LONGUE = "e2e-bandeau-fiche-longue";

test.describe.configure({ mode: "serial" });

async function semer(slug: string, module: string, title: string): Promise<void> {
  const fichier = "images/axion-ia-logo-horizontal-fond-blanc.webp";
  await prisma.imageAsset.deleteMany({ where: { slug } });
  await prisma.imageAsset.create({
    data: {
      slug,
      module,
      filePath: fichier,
      width: 1200,
      height: 675,
      orientation: "landscape",
      publishedAt: new Date(),
      translations: {
        create: {
          languageCode: "fr",
          slug,
          title,
          alt: "Image d'essai",
          caption: "Image d'essai.",
          aiSummary:
            "Un résumé de deux phrases, comme sur les vraies fiches. Il occupe trois à quatre lignes au téléphone.",
          isPublished: true,
          publishedAt: new Date(),
        },
      },
    },
  });
}

test.beforeAll(async () => {
  await semer(PHOTO, "audits", "Factures à ressaisir : alléger la paperasse du bureau");
  await semer(VOISINE, "audits", "Un devis relu avant l'envoi");
  await semer(LOGO, "logo", "Logo Axion IA horizontal sur fond blanc");
  await semer(LONGUE, "audits", "Comptabilité professionnelle, organisation administrative");
});
test.afterAll(async () => {
  await prisma.imageAsset.deleteMany({ where: { slug: { in: [PHOTO, VOISINE, LOGO, LONGUE] } } });
  await prisma.$disconnect();
});

for (const [width, height] of [
  [390, 664], // iPhone, barres du navigateur visibles
  [390, 844],
  [360, 740],
] as const) {
  test(`${width} × ${height} : bouton visible et touchable, bandeau ouvert`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const slug of [PHOTO, LOGO]) {
      await page.goto(`/fr/galerie/${slug}`);
      const bandeau = page.locator("[data-cookies-2027]");
      await expect(bandeau).toBeVisible();
      const bouton = page.locator(".gf-actions .gf-btn:not(.gf-repli)");
      const b = (await bouton.boundingBox())!;
      const c = (await bandeau.boundingBox())!;
      expect(b.y + b.height, slug).toBeLessThanOrEqual(c.y);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      // `trial` : Playwright vérifie que rien ne recouvre le point touché.
      await bouton.click({ trial: true });
    }
  });
}

test("titre de quatre lignes : bouton au-dessus du bandeau, cadre de la même taille que les autres", async ({
  page,
}) => {
  for (const [width, height] of [
    [390, 664],
    [390, 844],
    [360, 740],
  ] as const) {
    await page.setViewportSize({ width, height });
    const cadres: number[] = [];
    for (const slug of [PHOTO, LONGUE]) {
      await page.goto(`/fr/galerie/${slug}`);
      await expect(page.locator("[data-cookies-2027]")).toBeVisible();
      cadres.push((await page.locator(".gf-cadre").first().boundingBox())!.height);
    }
    expect(cadres[0], `cadre à ${width} × ${height}`).toBe(cadres[1]);
    const lignes = await page
      .locator("h1#hero-heading")
      .evaluate((h) => Math.round(h.clientHeight / parseFloat(getComputedStyle(h).lineHeight)));
    expect(lignes, `lignes de titre à ${width} × ${height}`).toBe(4);
    const bouton = page.locator(".gf-actions .gf-btn:not(.gf-repli)");
    const b = (await bouton.boundingBox())!;
    const c = (await page.locator("[data-cookies-2027]").boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.y + b.height, `${width} × ${height}`).toBeLessThanOrEqual(c.y);
    await bouton.click({ trial: true });
  }
});

// La police peut donner au bandeau une ligne de plus (153 px au lieu de 136) : on l'impose ici.
test("bandeau d'une ligne de plus : au moins 8 px entre le bouton et le bandeau", async ({
  page,
}) => {
  for (const [width, height] of [
    [390, 664],
    [390, 844],
    [360, 740],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/fr/galerie/${LONGUE}`);
    const bandeau = page.locator("[data-cookies-2027]");
    await expect(bandeau).toBeVisible();
    await page.addStyleTag({ content: "[data-cookies-2027] { min-height: 153px !important; }" });
    const bouton = page.locator(".gf-actions .gf-btn:not(.gf-repli)");
    const b = (await bouton.boundingBox())!;
    const c = (await bandeau.boundingBox())!;
    expect(c.height, `bandeau à ${width} × ${height}`).toBeGreaterThanOrEqual(153);
    expect(c.y - (b.y + b.height), `jeu à ${width} × ${height}`).toBeGreaterThanOrEqual(8);
    await bouton.click({ trial: true });
  }
});

test("refuser reste aussi facile qu'accepter, et la fiche reprend son ordre à la visite suivante", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/fr/galerie/${PHOTO}`);
  const refuser = page.locator('button[data-consent="declined"]');
  const accepter = page.locator('button[data-consent="accepted"]');
  const [r, a] = [(await refuser.boundingBox())!, (await accepter.boundingBox())!];
  expect(Math.abs(r.width - a.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(r.height - a.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(r.y - a.y)).toBeLessThanOrEqual(1);
  await refuser.click();
  await expect(page.locator("[data-cookies-2027]")).toHaveCount(0);

  await page.reload();
  await expect(page.locator(".gf-page")).toHaveAttribute("data-bandeau", "fait");
  const resume = (await page.locator(".gf-bref").boundingBox())!;
  const bouton = (await page.locator(".gf-actions .gf-btn:not(.gf-repli)").boundingBox())!;
  expect(resume.y).toBeLessThan(bouton.y);
});

test("navigation interne, bandeau resté ouvert : le bouton est aussi visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto(`/fr/galerie/${PHOTO}`);
  await page.locator("#voisines summary").click();
  const lien = page.locator(".gf-voisines a").first();
  const adresse = (await lien.getAttribute("href"))!;
  await lien.click();
  await page.waitForURL(`**${adresse}`);
  await expect(page.locator(".gf-page")).not.toHaveAttribute("data-bandeau");
  await expect(page.locator("[data-cookies-2027]")).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const bouton = (await page.locator(".gf-actions .gf-btn:not(.gf-repli)").boundingBox())!;
  const bandeau = (await page.locator("[data-cookies-2027]").boundingBox())!;
  expect(bouton.y + bouton.height).toBeLessThanOrEqual(bandeau.y);
});

test("au clavier, aucun lien ni ligne à déplier de la fiche ne reste sous le bandeau", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto(`/fr/galerie/${PHOTO}`);
  const haut = (await page.locator("[data-cookies-2027]").boundingBox())!.y;
  await page.locator(".gf-actions .gf-btn:not(.gf-repli)").focus();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    // Attente : le site défile en douceur.
    await expect
      .poll(() => page.evaluate(() => document.activeElement!.getBoundingClientRect().bottom))
      .toBeLessThanOrEqual(haut);
  }
});

/** Parcourt la fiche au clavier : aucun élément choisi ne doit rester sous le bandeau. */
async function parcourirAuClavier(page: Page): Promise<void> {
  await page.locator(".gf-actions .gf-btn:not(.gf-repli)").focus();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press("Tab");
    // Seuls les éléments de la fiche et de son bas de page : le bandeau lui-même est hors sujet.
    // Rend « dégagé », ou la description de l'élément fautif : le message d'échec dit tout.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const e = document.activeElement!;
          const bandeau = document.querySelector("[data-cookies-2027]")!.getBoundingClientRect();
          if (!e.closest(".gf-page, .gf-bas")) return "dégagé";
          const r = e.getBoundingClientRect();
          if (r.bottom <= bandeau.top + 1 || r.right <= bandeau.left || r.left >= bandeau.right)
            return "dégagé";
          const texte = (e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
          return [
            `<${e.tagName.toLowerCase()} class="${e.className}"> « ${texte} »`,
            `haut ${r.top.toFixed(1)}, bas ${r.bottom.toFixed(1)}`,
            `bandeau : haut ${bandeau.top.toFixed(1)}, hauteur ${bandeau.height.toFixed(1)}`,
            `défilement ${window.scrollY.toFixed(1)}, page ${document.documentElement.scrollHeight}`,
            `réserve ${getComputedStyle(document.documentElement).scrollPaddingBottom}`,
          ].join(" ; ");
        }),
      )
      .toBe("dégagé");
  }
}

for (const [width, height] of [
  [320, 568],
  [390, 664],
  [768, 700],
  [1440, 700],
] as const) {
  test(`${width} × ${height} : toute la fiche au clavier, rien de choisi sous le bandeau`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/fr/galerie/${PHOTO}`);
    await parcourirAuClavier(page);
  });
}

// La police du bandeau est celle du système : sa hauteur change d'une machine à l'autre. On impose ici le bandeau le plus
// haut mesuré (`galerie-fiche.css`), pour que le verdict ne dépende plus des polices installées.
for (const [width, height, bandeau] of [
  [320, 568, 154],
  [640, 700, 198],
  [768, 700, 198],
  [1024, 700, 198],
] as const) {
  test(`${width} × ${height}, bandeau de ${bandeau} px : rien de choisi dessous au clavier`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/fr/galerie/${PHOTO}`);
    await page.addStyleTag({
      content: `[data-cookies-2027] { min-height: ${bandeau}px !important; }`,
    });
    await parcourirAuClavier(page);
  });
}

test("la pastille « Voir en grand » et le bouton « i » ne mordent pas sur le titre", async ({
  page,
}) => {
  for (const [width, height] of [
    [320, 568],
    [360, 740],
    [390, 664],
    [390, 844],
    [768, 1024],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/fr/galerie/${PHOTO}`);
    const titre = (await page.locator("h1#hero-heading").boundingBox())!;
    for (const q of [".gf-signe:visible", ".gf-leg > summary"]) {
      const b = (await page.locator(q).first().boundingBox())!;
      expect(b.y + b.height, `${q} à ${width} × ${height}`).toBeLessThanOrEqual(titre.y);
    }
  }
});

test("logo : le nom affiché est « Axion-IA.com »", async ({ page }) => {
  await page.goto(`/fr/galerie/${LOGO}`);
  await expect(page.locator("h1")).toHaveText("Logo Axion-IA.com horizontal sur fond blanc");
  await expect(page).toHaveTitle("Logo Axion-IA.com horizontal sur fond blanc");
  // La fiche seule : une vignette voisine peut décrire un logo « sans .com ».
  const texte = await page.locator("article.gf-page").evaluate((a) => {
    const copie = a.cloneNode(true) as HTMLElement;
    copie.querySelectorAll("script, style").forEach((e) => e.remove());
    return (copie.textContent ?? "").replace(/\u00a0/g, " ");
  });
  expect(texte).toContain(
    "Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé.",
  );
  expect(texte).not.toMatch(/logo Axion[ -]IA(?!\.com)/i);
});
