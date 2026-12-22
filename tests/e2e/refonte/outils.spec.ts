import { expect, test, type Page } from "@playwright/test";

import {
  exigerForme,
  mesurerForme,
  normaliserTexte,
  tailleMinimaleTexte,
  verifierJsonLdUnique,
} from "./outils";

/**
 * Preuve du contrôle de forme unique (TF) : chaque règle rougit encore sur un vrai défaut, et ne rougit pas sur ce qui
 * est voulu. Aucun serveur : le HTML est posé directement dans la page (`setContent`).
 */

const PIXEL =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='200' height='100'><rect width='200' height='100' fill='#b23f16'/></svg>",
  );

async function poser(page: Page, largeur: number, corps: string): Promise<void> {
  await page.setViewportSize({ width: largeur, height: 800 });
  await page.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}</style></head><body><div class="p27">${corps}</div></body></html>`,
  );
  await page.evaluate(() =>
    Promise.all(
      [...document.images].map((i) => (i.complete ? null : i.decode().catch(() => null))),
    ),
  );
}

test.describe("contrôle de forme unique", () => {
  test("la règle de taille : 16 px au téléphone, 14 px sur ordinateur", () => {
    expect(tailleMinimaleTexte(390)).toBe(16);
    expect(tailleMinimaleTexte(767)).toBe(16);
    expect(tailleMinimaleTexte(768)).toBe(14);
    expect(tailleMinimaleTexte(1440)).toBe(14);
  });

  test("texte : 15 px rougit au téléphone, 14 px passe sur ordinateur, 13 px y rougit", async ({
    page,
  }) => {
    await poser(page, 390, '<p style="font-size:15px">Trop petit</p>');
    expect((await mesurerForme(page)).petits).toHaveLength(1);
    await expect(exigerForme(page)).rejects.toThrow();

    await poser(page, 1440, '<p style="font-size:14px">Légende</p>');
    expect((await mesurerForme(page)).petits).toEqual([]);
    await exigerForme(page);

    await poser(page, 1440, '<p style="font-size:13px">Trop petit</p>');
    expect((await mesurerForme(page)).petits).toHaveLength(1);

    await poser(page, 390, '<p style="font-size:16px">Courant</p>');
    await exigerForme(page);
  });

  test("texte : l'exclusion d'un composant existant ne masque que lui", async ({ page }) => {
    const corps =
      '<form><p style="font-size:12px">aide du formulaire</p></form><p style="font-size:12px">hors formulaire</p>';
    await poser(page, 1440, corps);
    expect((await mesurerForme(page, { exclure: "form" })).petits).toHaveLength(1);
  });

  test("image : étirée rougit ; cover, contain et ratio exact passent", async ({ page }) => {
    const img = (style: string) => `<img src="${PIXEL}" alt="" style="${style}">`;
    await poser(page, 1440, img("width:200px;height:200px"));
    expect((await mesurerForme(page)).deformees).toHaveLength(1);
    await expect(exigerForme(page)).rejects.toThrow();

    // Un fichier .svg dans un cadre d'un autre ratio est ajusté (preserveAspectRatio « meet »), pas étiré.
    await page.route("https://exemple.invalid/dessin.svg", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: decodeURIComponent(PIXEL.split(",")[1]!),
      }),
    );
    await poser(
      page,
      1440,
      '<img src="https://exemple.invalid/dessin.svg" alt="" style="width:200px;height:200px">',
    );
    await page.waitForFunction(() => document.images[0]?.complete);
    expect((await mesurerForme(page)).deformees).toEqual([]);

    await poser(page, 1440, img("width:200px;height:200px;object-fit:cover"));
    expect((await mesurerForme(page)).deformees).toEqual([]);
    await poser(page, 1440, img("width:200px;height:200px;object-fit:contain"));
    expect((await mesurerForme(page)).deformees).toEqual([]);
    await poser(page, 1440, img("width:200px;height:100px"));
    await exigerForme(page);
    // 1 % d'écart : sous la tolérance de 2 %
    await poser(page, 1440, img("width:200px;height:99px"));
    expect((await mesurerForme(page)).deformees).toEqual([]);
  });

  test("débordement : la page qui défile en largeur et l'élément hors écran rougissent", async ({
    page,
  }) => {
    await poser(page, 390, '<div style="width:600px;height:20px;background:#ccc"></div>');
    const d = await mesurerForme(page);
    expect(d.debordement).toBeGreaterThan(0);
    expect(d.debordants.length).toBeGreaterThan(0);
    await expect(exigerForme(page)).rejects.toThrow();
  });

  test("débordement : une zone à défilement voulu qui tient dans l'écran passe ; si elle déborde, elle rougit", async ({
    page,
  }) => {
    const rail = (largeurRail: number) =>
      `<div style="overflow-x:auto;width:${largeurRail}px"><div style="display:flex;width:900px"><p style="font-size:16px;width:300px;margin:0">Un</p><p style="font-size:16px;width:300px;margin:0">Deux</p><p style="font-size:16px;width:300px;margin:0">Trois</p></div></div>`;
    await poser(page, 390, rail(390));
    await exigerForme(page);

    await poser(page, 390, rail(700));
    const d = await mesurerForme(page);
    expect(d.debordement + d.debordants.length).toBeGreaterThan(0);
  });

  test("débordement : `.p27` en overflow-x:clip n'exempte pas ses enfants", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.setContent(
      '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}.p27{overflow-x:clip}</style></head><body><div class="p27"><div style="width:600px;height:20px;background:#ccc"></div></div></body></html>',
    );
    expect((await mesurerForme(page)).debordants.length).toBeGreaterThan(0);
    await expect(exigerForme(page)).rejects.toThrow();
  });

  test("débordement : un conteneur interne rogné qui tient dans l'écran reste accepté", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.setContent(
      '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}.p27{overflow-x:clip}</style></head><body><div class="p27"><div style="overflow-x:hidden;width:300px"><div style="width:600px;height:20px;background:#ccc"></div></div></div></body></html>',
    );
    expect((await mesurerForme(page)).debordants).toEqual([]);
  });

  test("champs : 15 px rougit au téléphone, 16 px passe", async ({ page }) => {
    await poser(page, 390, '<input style="font-size:15px">');
    expect((await mesurerForme(page)).petits).toHaveLength(1);
    await poser(
      page,
      390,
      '<input style="font-size:16px"><select style="font-size:16px"></select>',
    );
    expect((await mesurerForme(page)).petits).toEqual([]);
  });

  test("débordement : une carte rognée dans un rail à défilement voulu passe, hors du rail elle rougit", async ({
    page,
  }) => {
    const carte =
      '<div style="width:300px;flex:none;overflow:hidden"><p style="font-size:16px;margin:0">carte</p></div>';
    await poser(
      page,
      390,
      `<div style="overflow-x:auto;display:flex;gap:10px;width:390px">${carte}${carte}${carte}</div>`,
    );
    expect((await mesurerForme(page)).debordants).toEqual([]);
    await poser(
      page,
      390,
      '<div style="position:absolute;left:350px;width:300px;overflow:hidden"><p style="font-size:16px;margin:0">carte</p></div>',
    );
    expect((await mesurerForme(page)).debordants.length).toBeGreaterThan(0);
  });

  test("débordement : l'exclusion ciblée ne vaut que pour le contrôle hors écran", async ({
    page,
  }) => {
    await poser(
      page,
      390,
      '<div class="rail" style="position:absolute;left:0;width:600px;height:20px"><span style="font-size:16px">x</span></div>',
    );
    expect((await mesurerForme(page)).debordants.length).toBeGreaterThan(0);
    expect((await mesurerForme(page, { exclureDebord: ".rail" })).debordants).toEqual([]);
  });

  test("texte comparé : les espaces insécables sont normalisées", () => {
    expect(normaliserTexte("1\u202f490\u00a0€")).toBe("1 490 €");
    expect(normaliserTexte("a \n  b")).toBe("a b");
  });

  test("JSON-LD : un bloc en double rougit, des blocs distincts passent", () => {
    const org = JSON.stringify({ "@type": "Organization", name: "A" });
    const faq = JSON.stringify({ "@type": "FAQPage", mainEntity: [] });
    expect(() => verifierJsonLdUnique([org, faq])).not.toThrow();
    expect(() => verifierJsonLdUnique([org, org])).toThrow();
    expect(() =>
      verifierJsonLdUnique([
        JSON.stringify({ "@graph": [{ "@type": "WebPage" }, { "@type": "WebPage" }] }),
      ]),
    ).toThrow();
  });
});
