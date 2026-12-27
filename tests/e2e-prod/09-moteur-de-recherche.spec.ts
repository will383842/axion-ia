// PERSONA 9 — Moteur de recherche et robots d'IA. Requêtes HTTP seulement (aucun navigateur, aucune écriture).
// ESSAI_SLUGS_PUBLIES : pages d'essai en ligne ; ESSAI_SLUGS_RETIRES : pages d'essai retirées.
import { expect, test } from "@playwright/test";

import { dossierEssai, listeSlugs } from "./dossiers-essai";

const PUBLIES = listeSlugs("ESSAI_SLUGS_PUBLIES");
const RETIRES = listeSlugs("ESSAI_SLUGS_RETIRES");

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "ordinateur", "Requêtes HTTP : une seule passe.");
});

test("robots.txt : espaces privés et retraits fermés, plan déclaré", async ({ request }) => {
  const t = await (await request.get("/robots.txt")).text();
  expect(t).toContain("Disallow: /*/equipe/retrait/");
  expect(t).toContain("Disallow: /*/equipe/questionnaire/");
  expect(t).toMatch(/Sitemap: https:\/\/axion-ia\.com\/sitemap-index\.xml/);
});

test("plans du site : images-equipe déclaré ; pages d'essai présentes, retirées absentes", async ({
  request,
}) => {
  const index = await (await request.get("/sitemap-index.xml")).text();
  expect(index).toContain("/sitemaps/images-equipe.xml");
  const pages = await (await request.get("/sitemap/pages.xml")).text();
  expect(pages).toContain("/fr/equipe<");
  const fiches = await (await request.get("/sitemaps/equipe.xml")).text();
  for (const s of PUBLIES) expect(fiches, `equipe.xml contient ${s}`).toContain(`/fr/equipe/${s}<`);
  for (const s of RETIRES) expect(fiches, `equipe.xml sans ${s}`).not.toContain(`/fr/equipe/${s}<`);
  const images = await (await request.get("/sitemaps/images-equipe.xml")).text();
  for (const s of RETIRES) expect(images).not.toContain(`/fr/equipe/${s}<`);
  // /fr/contact (page de contact générale) est permise ; seules /equipe/<slug>/contact sont exclues.
  expect(pages).not.toMatch(/\/equipe\/[^<]+\/contact</);
});

test("fiche publiée : canonique, JSON-LD sans nom de famille ni adresse", async ({ request }) => {
  test.skip(PUBLIES.length === 0, "ESSAI_SLUGS_PUBLIES non fourni.");
  for (const s of PUBLIES) {
    const r = await request.get(`/fr/equipe/${s}`);
    expect(r.status(), s).toBe(200);
    const html = await r.text();
    expect(html).toContain(`<link rel="canonical" href="https://axion-ia.com/fr/equipe/${s}"`);
    const blocs = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ].map((m) => m[1] ?? "");
    expect(blocs.length, "JSON-LD présent").toBeGreaterThan(0);
    const tout = blocs.join("\n");
    expect(tout).toContain('"Person"');
    expect(tout).not.toContain("familyName");
    expect(tout).not.toContain("PostalAddress");
    expect(tout).not.toMatch(/axion-ia(?!\.com)/i);
  }
});

test("llms.txt et llms-full.txt : pages publiées citées, retirées absentes", async ({
  request,
}) => {
  const court = await (await request.get("/llms.txt")).text();
  const complet = await (await request.get("/llms-full.txt")).text();
  for (const s of PUBLIES) expect(complet, `llms-full cite ${s}`).toContain(`/fr/equipe/${s}`);
  for (const s of RETIRES) {
    expect(court).not.toContain(`/fr/equipe/${s}`);
    expect(complet).not.toContain(`/fr/equipe/${s}`);
  }
  expect(court + complet).not.toMatch(/depuis 2023/i);
});

test("pages retirées : renvoi 307 vers le formulaire (jamais de 404), photo et image de partage introuvables", async ({
  request,
}) => {
  test.skip(RETIRES.length === 0, "ESSAI_SLUGS_RETIRES non fourni.");
  for (const s of RETIRES) {
    const r = await request.get(`/fr/equipe/${s}`, { maxRedirects: 0 });
    expect(r.status(), `${s} : renvoi 307 attendu`).toBe(307);
    expect(r.headers()["location"] ?? "").toMatch(/\/fr\/contact\?depuis=relais-equipe/);
    expect((await request.get(`/api/og/equipe/${s}`)).status()).toBe(404);
    const c = await request.get(`/fr/equipe/${s}/contact`, { maxRedirects: 0 });
    expect(c.status()).toBe(307);
    expect(c.headers()["location"] ?? "").toMatch(/\/fr\/contact\?depuis=relais-equipe/);
  }
});

test("espaces privés et contact : jamais indexables", async ({ request }) => {
  for (let n = 1; n <= 9; n++) {
    const d = dossierEssai(n);
    if (!d) continue;
    const r = await request.get(d.maPage);
    expect((r.headers()["x-robots-tag"] ?? "").toLowerCase(), d.maPage).toContain("noindex");
  }
  for (const s of PUBLIES) {
    const r = await request.get(`/fr/equipe/${s}/contact`);
    if (r.status() === 200) expect(await r.text()).toMatch(/<meta name="robots" content="noindex/);
  }
});
