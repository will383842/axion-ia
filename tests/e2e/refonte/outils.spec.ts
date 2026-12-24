import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { expect, test, type Browser, type Page } from "@playwright/test";

import {
  axeSansErreur,
  exigerForme,
  LIENS_DE_FRONT,
  mesurerForme,
  normaliserTexte,
  pageAuRepos,
  pageStable,
  tailleMinimaleTexte,
  verifierJsonLdUnique,
  verifierLiensDuMain,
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

/**
 * Preuve du contrôle des liens : chaque adresse distincte est demandée (une fois), un lien cassé rougit en nommant
 * l'adresse, un HEAD refusé est tranché par le GET, et jamais plus de `LIENS_DE_FRONT` requêtes de front.
 * Petit serveur local (`page.request` ne passe pas par `page.route`).
 */
test.describe("contrôle des liens de <main>", () => {
  let serveur: Server;
  let origine = "";
  let demandes: string[] = [];
  let enCours = 0;
  let picDeFront = 0;
  let corps = "";

  test.beforeAll(async () => {
    serveur = createServer((req, res) => {
      const chemin = (req.url ?? "").split("?")[0] ?? "";
      if (chemin === "/page") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(corps);
        return;
      }
      if (chemin === "/favicon.ico") {
        res.writeHead(204).end(); // demandé par le navigateur, pas par le contrôle
        return;
      }
      demandes.push(`${req.method} ${req.url}`);
      enCours += 1;
      picDeFront = Math.max(picDeFront, enCours);
      setTimeout(() => {
        enCours -= 1;
        if (chemin === "/casse") res.writeHead(404).end();
        else if (chemin === "/tete-refusee" && req.method === "HEAD") res.writeHead(405).end();
        else if (chemin === "/tete-cassee-et-get-casse") res.writeHead(500).end();
        else if (chemin === "/redirige") res.writeHead(302, { location: "/lien-0" }).end();
        else res.writeHead(200, { "content-type": "text/html" }).end("ok");
      }, 20);
    });
    await new Promise<void>((r) => serveur.listen(0, "127.0.0.1", () => r()));
    origine = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
  });

  test.afterAll(async () => {
    await new Promise((r) => serveur.close(r));
  });

  async function ouvrir(browser: Browser, liens: string[]): Promise<Page> {
    demandes = [];
    picDeFront = 0;
    corps = `<!doctype html><html><body><a href="/hors-main">hors main</a><main>${liens
      .map((h) => `<a href="${h}">lien</a>`)
      .join("")}</main></body></html>`;
    const contexte = await browser.newContext({ baseURL: origine });
    const page = await contexte.newPage();
    await page.goto("/page");
    return page;
  }

  test("chaque adresse distincte est demandée une fois, par requêtes de front bornées", async ({
    browser,
  }) => {
    const distincts = Array.from({ length: 40 }, (_, i) => `/lien-${i}`);
    const page = await ouvrir(browser, [
      ...distincts,
      "/lien-0", // doublon
      "/lien-1#ancre", // même adresse, ancre en plus
      "/redirige",
      "mailto:a@exemple.fr",
      "https://exemple.invalid/externe",
      "#haut",
    ]);
    expect(await verifierLiensDuMain(page)).toBe(41);
    const tetes = demandes.filter((d) => d.startsWith("HEAD ") && d !== "HEAD /lien-0");
    // `/lien-0` : demandé une fois pour lui-même, une fois comme cible de la redirection.
    expect(demandes.filter((d) => d === "HEAD /lien-0")).toHaveLength(2);
    expect([...tetes].sort()).toEqual(
      [...distincts.slice(1), "/redirige"].map((h) => `HEAD ${h}`).sort(),
    );
    expect(demandes.filter((d) => d.startsWith("GET "))).toEqual([]);
    expect(demandes.some((d) => d.includes("hors-main"))).toBe(false);
    expect(picDeFront).toBeGreaterThan(1);
    expect(picDeFront).toBeLessThanOrEqual(LIENS_DE_FRONT);
    await page.context().close();
  });

  test("un lien cassé rougit et nomme l'adresse, même au milieu de liens sains", async ({
    browser,
  }) => {
    const page = await ouvrir(browser, ["/lien-0", "/casse", "/lien-1"]);
    await expect(verifierLiensDuMain(page)).rejects.toThrow(/404 \/casse/);
    // Le lien cassé a été confirmé en GET, et les liens sains ont tous été demandés.
    expect(demandes).toContain("GET /casse");
    expect(demandes).toContain("HEAD /lien-1");
    await page.context().close();
  });

  test("un HEAD refusé est tranché par le GET : 200 passe, 500 rougit", async ({ browser }) => {
    let page = await ouvrir(browser, ["/tete-refusee"]);
    expect(await verifierLiensDuMain(page)).toBe(1);
    expect(demandes).toEqual(["HEAD /tete-refusee", "GET /tete-refusee"]);
    await page.context().close();

    page = await ouvrir(browser, ["/tete-cassee-et-get-casse"]);
    await expect(verifierLiensDuMain(page)).rejects.toThrow(/500 \/tete-cassee-et-get-casse/);
    await page.context().close();
  });

  test("le filtre `garder` ne demande que les liens gardés", async ({ browser }) => {
    const page = await ouvrir(browser, ["/lien-0", "/casse"]);
    expect(await verifierLiensDuMain(page, (h) => h !== "/casse")).toBe(1);
    expect(demandes).toEqual(["HEAD /lien-0"]);
    await page.context().close();
  });
});

/**
 * Preuve de l'état stable avant axe : sur une page à défilement lissé dont les cartes changent d'opacité avec le
 * défilement (comme `.bento .pc` de l'accueil), l'analyse attend le repos ; un vrai défaut de contraste rougit toujours.
 */
test.describe("axe sur une page au repos", () => {
  const page2027 = (styleCarte: string) =>
    `<!doctype html><html lang="fr" style="scroll-behavior:smooth"><head><meta charset="utf-8"><title>Preuve</title><style>
      body{margin:0;background:#faf8f3;color:#2a2520;font:16px/1.5 sans-serif}
      @keyframes monte{from{opacity:0}to{opacity:1}}
      @keyframes pose{from{opacity:.2}to{opacity:1}}
      .carte{height:400px;margin:40px;animation:monte linear both;animation-timeline:view();animation-range:entry 0% entry 55%}
      .tard{animation:pose 1.2s linear both}
    </style></head><body><main class="p27"><h1 class="tard">Titre de la page</h1>
      ${Array.from({ length: 12 }, (_, i) => `<p class="carte" style="${styleCarte}">Carte numéro ${i}, texte courant de la carte.</p>`).join("")}
    </main></body></html>`;

  test("le repos attend la fin du défilement lissé et des animations à durée finie", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.setContent(page2027(""));
    await page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      window.scrollTo(0, 0); // lissé : la remontée dure plusieurs centaines de millisecondes
    });
    expect(await pageAuRepos(page)).toBe(true);
    const etat = await page.evaluate(() => ({
      y: window.scrollY,
      titre: getComputedStyle(document.querySelector("h1")!).opacity,
    }));
    expect(etat).toEqual({ y: 0, titre: "1" });
  });

  test("après `pageStable`, axe ne voit aucune carte à mi-opacité ; un vrai défaut de contraste rougit", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.setContent(page2027(""));
    await pageStable(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await axeSansErreur(page);

    // Même page, cartes en gris clair sur ivoire : défaut réel, visible page immobile. Toujours rouge.
    await page.setContent(page2027("color:#c9c4bb"));
    await pageStable(page);
    await expect(axeSansErreur(page)).rejects.toThrow(/color-contrast/);
  });
});
