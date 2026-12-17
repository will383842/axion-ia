#!/usr/bin/env node
// Outil de recette globale 2027 (étapes 1 à 3 du PLAN-RECETTE-GLOBALE) : n'allume rien, ne touche aucune suite CI.
// Usage : voir scripts/recette-2027/README.md. Lancement : `node scripts/recette-2027/recette.mjs --base http://localhost:3000 [options]`.
import { chromium, devices } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

export const LARGEURS = [320, 360, 375, 390, 414, 768, 1024, 1280, 1440];
const APPAREILS = [
  { nom: "iPhone SE", appareil: "iPhone SE" },
  { nom: "Galaxy S", appareil: "Galaxy S9+" },
];
const TELEPHONE_MAX = 480; // en dessous : contrôle « texte ≥ 16 px »
const AXE_LARGEURS = new Set([390, 1440]);

// ───────────── Arguments ─────────────
export function lireArgs(argv) {
  const a = {
    base: "http://localhost:3000",
    out: "",
    routes: [],
    routesFile: "",
    apercu: false,
    refaites: false,
    largeurs: LARGEURS,
    sansAppareils: false,
    sansAxe: false,
    sansLiens: false,
    concurrence: 3,
    limite: 0,
    locale: "fr",
    racine: process.cwd(),
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = () => argv[++i];
    if (k === "--base") a.base = v().replace(/\/$/, "");
    else if (k === "--out") a.out = v();
    else if (k === "--routes")
      a.routes = v()
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    else if (k === "--routes-file") a.routesFile = v();
    else if (k === "--apercu") a.apercu = true;
    else if (k === "--refaites") a.refaites = true;
    else if (k === "--largeurs") a.largeurs = v().split(",").map(Number).filter(Boolean);
    else if (k === "--sans-appareils") a.sansAppareils = true;
    else if (k === "--sans-axe") a.sansAxe = true;
    else if (k === "--sans-liens") a.sansLiens = true;
    else if (k === "--concurrence") a.concurrence = Math.max(1, Math.floor(Number(v())) || 1);
    else if (k === "--limite") a.limite = Number(v());
    else if (k === "--locale") a.locale = v();
    else if (k === "--racine") a.racine = v();
    else if (k === "--help" || k === "-h") {
      console.log("Voir scripts/recette-2027/README.md");
      process.exit(0);
    } else {
      console.error(`Option inconnue : ${k}`);
      process.exit(2);
    }
  }
  if (!a.out) a.out = join("recette-2027-sortie", new Date().toISOString().replace(/[:.]/g, "-"));
  return a;
}

// ───────────── Étape 1 : inventaire ─────────────
/** Routes réelles : pages statiques de src/app/[locale], hors console admin, segments dynamiques et pages techniques. */
export function routesReelles(racine, locale) {
  const base = join(racine, "src/app/[locale]");
  const out = [];
  const marche = (dir, segs) => {
    for (const nom of readdirSync(dir)) {
      const p = join(dir, nom);
      if (!statSync(p).isDirectory()) continue;
      if (
        nom.startsWith("(admin)") ||
        nom.startsWith("[") ||
        nom.startsWith("_") ||
        nom === "__tests__" ||
        nom === "design" ||
        nom === "components"
      )
        continue;
      const s = nom.startsWith("(") && nom.endsWith(")") ? segs : [...segs, nom]; // groupes de routes : transparents
      if (existsSync(join(p, "page.tsx")) || existsSync(join(p, "page.ts")))
        out.push(`/${locale}${s.length ? "/" + s.join("/") : ""}`);
      marche(p, s);
    }
  };
  if (existsSync(base)) {
    out.push(`/${locale}`);
    marche(base, []);
  }
  return [...new Set(out)].sort();
}

/** Familles « nouvelle » de src/lib/refonte/pages.ts (clé d'interrupteur à "nouvelle"). Lecture textuelle, sans exécuter le code du site. */
export function famillesNouvelles(racine) {
  const f = join(racine, "src/lib/refonte/pages.ts");
  if (!existsSync(f)) return [];
  const txt = readFileSync(f, "utf8");
  const m = txt.match(/export const REFONTE\s*=\s*\{([\s\S]*?)\}\s*as const/);
  if (!m) return [];
  return [...m[1].matchAll(/["']?([\w-]+)["']?\s*:\s*["']nouvelle["']/g)].map((x) => x[1]);
}

export function inventaire(a) {
  const familles = famillesNouvelles(a.racine);
  let routes;
  let source;
  if (a.routes.length) {
    routes = a.routes;
    source = "--routes";
  } else if (a.routesFile) {
    routes = readFileSync(a.routesFile, "utf8")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith("#"));
    source = a.routesFile;
  } else {
    routes = routesReelles(a.racine, a.locale);
    source = "routes réelles (src/app/[locale])";
    if (a.refaites) {
      const cles = familles.filter((k) => k !== "header" && k !== "footer");
      if (cles.length) {
        routes = routes.filter((r) => cles.some((k) => r.split("/")[2] === k));
        source += ` filtrées sur pages.ts : ${cles.join(", ")}`;
      } else
        console.warn(
          "⚠ --refaites : aucune famille de page à « nouvelle » dans pages.ts (seuls header/footer existent) → toutes les routes réelles.",
        );
    }
  }
  routes = routes.map((r) => (r.startsWith("/") ? r : `/${r}`));
  if (a.limite) routes = routes.slice(0, a.limite);
  return { routes, familles, source };
}

// ───────────── Mesures dans la page ─────────────
// Fonction sérialisée par Playwright : aucune référence extérieure.
function mesurerPage({ telephone }) {
  const vw = window.innerWidth;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return (
      r.width > 0 &&
      r.height > 0 &&
      cs.visibility !== "hidden" &&
      cs.display !== "none" &&
      cs.opacity !== "0"
    );
  };
  const desc = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const c =
      typeof el.className === "string" && el.className
        ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".")
        : "";
    return `${el.tagName.toLowerCase()}${id}${c}`.slice(0, 80);
  };
  const res = {};
  // Débordement horizontal
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  const fautifs = [];
  if (sw > vw + 1) {
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1) && visible(el)) {
        // Hors des conteneurs qui défilent exprès (overflow-x auto/scroll/hidden sur un parent)
        let p = el.parentElement,
          coupe = false;
        while (p && p !== document.body) {
          const o = getComputedStyle(p).overflowX;
          if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") {
            coupe = true;
            break;
          }
          p = p.parentElement;
        }
        if (!coupe) fautifs.push(`${desc(el)} (droite ${Math.round(r.right)} px)`);
      }
      if (fautifs.length >= 5) break;
    }
  }
  res.debordement = { scrollWidth: sw, largeur: vw, deborde: sw > vw + 1, elements: fautifs };
  // Texte < 16 px (téléphone seulement)
  const petits = [];
  if (telephone) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    const vus = new Set();
    while ((n = walker.nextNode())) {
      if (!n.nodeValue || !n.nodeValue.trim()) continue;
      const el = n.parentElement;
      if (!el || vus.has(el) || ["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName)) continue;
      vus.add(el);
      if (!visible(el) || el.closest("[hidden],[aria-hidden='true']")) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || (r.width <= 2 && r.height <= 2)) continue; // sr-only
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 16)
        petits.push({
          el: desc(el),
          px: Math.round(fs * 10) / 10,
          texte: n.nodeValue.trim().slice(0, 50),
        });
    }
  }
  res.texteTropPetit = { nombre: petits.length, exemples: petits.slice(0, 8) };
  // Images déformées
  const def = [];
  for (const img of document.images) {
    if (!img.complete || !img.naturalWidth || !visible(img)) continue;
    const r = img.getBoundingClientRect();
    const cs = getComputedStyle(img);
    if (cs.objectFit !== "fill") continue; // cover/contain/none ne déforment pas
    const ratioNat = img.naturalWidth / img.naturalHeight,
      ratioRendu = r.width / r.height;
    if (Math.abs(ratioRendu / ratioNat - 1) > 0.05 && r.width > 8 && r.height > 8)
      def.push({
        src: (img.currentSrc || img.src).slice(-80),
        natif: `${img.naturalWidth}x${img.naturalHeight}`,
        rendu: `${Math.round(r.width)}x${Math.round(r.height)}`,
      });
  }
  res.imagesDeformees = { nombre: def.length, exemples: def.slice(0, 5) };
  // Structure et métadonnées
  const h1 = [...document.querySelectorAll("h1")];
  res.h1 = { nombre: h1.length, textes: h1.map((h) => h.textContent.trim().slice(0, 80)) };
  const ld = [...document.querySelectorAll('script[type="application/ld+json"]')];
  let ldValides = 0;
  const types = [];
  for (const s of ld) {
    try {
      const j = JSON.parse(s.textContent);
      ldValides++;
      for (const x of [].concat(j["@graph"] ?? j))
        if (x && x["@type"]) types.push([].concat(x["@type"]).join("/"));
    } catch {
      /* invalide */
    }
  }
  res.jsonLd = { blocs: ld.length, valides: ldValides, types: [...new Set(types)].slice(0, 12) };
  res.meta = {
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.content ?? "",
    canonical: document.querySelector('link[rel="canonical"]')?.href ?? "",
    robots: document.querySelector('meta[name="robots"]')?.content ?? "",
  };
  res.liens = [
    ...new Set(
      [...document.querySelectorAll("a[href]")]
        .map((a) => a.href)
        .filter((h) => /^https?:/.test(h)),
    ),
  ];
  return res;
}

async function defiler(page) {
  await page.evaluate(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += Math.max(400, window.innerHeight / 2)) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(250);
}

// ───────────── Aperçu (draftMode) ─────────────
async function activerApercu(ctx, base) {
  const r = await ctx.request.get(`${base}/api/refonte/apercu?on=1`, { maxRedirects: 0 });
  if (r.status() !== 307)
    throw new Error(`Aperçu refusé (HTTP ${r.status()}) : session admin invalide ? Voir README.`);
  const cookies = await ctx.cookies(base);
  if (!cookies.some((c) => c.name === "__prerender_bypass"))
    throw new Error("Aperçu : cookie __prerender_bypass absent après activation.");
}

async function sessionAdmin(browser, a) {
  const stockage = process.env.RECETTE_STORAGE_STATE;
  if (stockage) return JSON.parse(readFileSync(stockage, "utf8"));
  const email = process.env.RECETTE_ADMIN_EMAIL,
    mdp = process.env.RECETTE_ADMIN_PASSWORD;
  if (!email || !mdp)
    throw new Error(
      "--apercu demande RECETTE_STORAGE_STATE, ou RECETTE_ADMIN_EMAIL + RECETTE_ADMIN_PASSWORD (+ ADMIN_URL_PREFIX).",
    );
  const prefixe = process.env.ADMIN_URL_PREFIX ?? "admin-dev-x7k2n9";
  const ctx = await browser.newContext({ baseURL: a.base, ignoreHTTPSErrors: true });
  const p = await ctx.newPage();
  await p.goto(`/${a.locale}/${prefixe}/login`, {
    waitUntil: "domcontentloaded",
    timeout: 120_000,
  });
  await p.getByRole("textbox", { name: /email/i }).fill(email);
  await p.getByRole("textbox", { name: /mot de passe/i }).fill(mdp);
  await p
    .getByRole("button", { name: /continuer|connexion/i })
    .first()
    .click({ timeout: 120_000 });
  await p.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 120_000 });
  const etat = await ctx.storageState();
  await ctx.close();
  return etat;
}

// ───────────── Une page × un viewport ─────────────
async function recetteVue(ctx, a, route, vue, dossierPages) {
  const page = await ctx.newPage();
  const erreursConsole = [];
  page.on("console", (m) => {
    if (m.type() === "error") erreursConsole.push(m.text().slice(0, 200));
  });
  page.on("pageerror", (e) => erreursConsole.push(`pageerror: ${String(e.message).slice(0, 200)}`));
  const res = { vue: vue.nom, largeur: vue.largeur, ok: false };
  try {
    const rep = await page.goto(`${a.base}${route}`, { waitUntil: "load", timeout: 90_000 });
    res.http = rep?.status() ?? 0;
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    await defiler(page);
    const m = await page.evaluate(mesurerPage, { telephone: vue.largeur <= TELEPHONE_MAX });
    Object.assign(res, m);
    if (!a.sansAxe && vue.axe) {
      const ax = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      res.axe = ax.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        noeuds: v.nodes.length,
        aide: v.help,
      }));
    }
    const slug = route.replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "racine";
    const fichier = join(dossierPages, `${slug}__${vue.nom.replace(/\W+/g, "-")}.jpg`);
    // JPEG limité à 16 383 px de haut : au-delà, on coupe et on le signale (capture tronquée).
    const hauteur = await page.evaluate(() => document.documentElement.scrollHeight);
    const COUPE = Math.floor(16000 / (vue.options?.deviceScaleFactor ?? 1));
    if (hauteur > COUPE) {
      await page.screenshot({
        path: fichier,
        type: "jpeg",
        quality: 60,
        fullPage: true,
        clip: { x: 0, y: 0, width: vue.largeur, height: COUPE },
      });
      res.captureTronquee = hauteur;
    } else await page.screenshot({ path: fichier, fullPage: true, type: "jpeg", quality: 60 });
    res.capture = relative(a.out, fichier).replace(/\\/g, "/");
    res.erreursConsole = erreursConsole;
    res.ok = true;
  } catch (e) {
    res.erreur = String(e.message ?? e).slice(0, 300);
    res.erreursConsole = erreursConsole;
  }
  await page.close();
  return res;
}

// ───────────── Verdict, liens, planche ─────────────
export function defauts(p) {
  const d = [];
  if (p.http && p.http >= 400) d.push(`HTTP ${p.http}`);
  for (const v of p.vues) {
    if (v.erreur) {
      d.push(`${v.vue} : ${v.erreur}`);
      continue;
    }
    if (v.debordement?.deborde)
      d.push(`${v.vue} : déborde (${v.debordement.scrollWidth} > ${v.debordement.largeur})`);
    if (v.texteTropPetit?.nombre) d.push(`${v.vue} : ${v.texteTropPetit.nombre} texte(s) < 16 px`);
    if (v.imagesDeformees?.nombre)
      d.push(`${v.vue} : ${v.imagesDeformees.nombre} image(s) déformée(s)`);
    if (v.erreursConsole?.length) d.push(`${v.vue} : ${v.erreursConsole.length} erreur(s) console`);
    if (v.axe?.length) d.push(`${v.vue} : axe ${v.axe.map((x) => x.id).join(", ")}`);
  }
  const r = p.vues.find((v) => v.ok);
  if (r) {
    if (r.h1.nombre !== 1) d.push(`${r.h1.nombre} H1`);
    if (!r.jsonLd.blocs) d.push("JSON-LD absent");
    else if (r.jsonLd.valides < r.jsonLd.blocs) d.push("JSON-LD invalide");
    if (!r.meta.title) d.push("title absent");
    if (!r.meta.description) d.push("meta description absente");
  }
  if (p.liensCasses?.length) d.push(`${p.liensCasses.length} lien(s) cassé(s)`);
  return d;
}

async function verifierLiens(ctx, base, pages, concurrence) {
  const cache = new Map();
  const origine = new URL(base).origin;
  const tous = new Set(pages.flatMap((p) => p.liens));
  const aTester = [...tous]
    .filter((h) => new URL(h).origin === origine && !/\/api\/|\.(?:pdf|zip|xml)$/i.test(h))
    .map((h) => h.split("#")[0]);
  const uniques = [...new Set(aTester)];
  let i = 0;
  await Promise.all(
    Array.from({ length: concurrence * 2 }, async () => {
      while (i < uniques.length) {
        const h = uniques[i++];
        try {
          const r = await ctx.request.get(h, { timeout: 60_000, maxRedirects: 5 });
          cache.set(h, r.status());
        } catch {
          cache.set(h, 0);
        }
      }
    }),
  );
  for (const p of pages)
    p.liensCasses = p.liens
      .map((h) => h.split("#")[0])
      .filter((h) => (cache.get(h) ?? 200) >= 400 || cache.get(h) === 0)
      .filter((h, k, t) => t.indexOf(h) === k)
      .map((h) => ({ url: h, statut: cache.get(h) }));
  return { verifies: uniques.length };
}

const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
export function planche(rapport) {
  const vue = (p, nom) => p.vues.find((v) => v.vue === nom && v.capture);
  const figure = (p, nom, titre) => {
    const v = vue(p, nom);
    return v
      ? `<figure><figcaption>${esc(titre ?? nom)}</figcaption><a href="${esc(v.capture)}"><img loading="lazy" src="${esc(v.capture)}" alt="${esc(p.route)} — ${esc(nom)}"></a></figure>`
      : `<figure><figcaption>${esc(nom)} : pas de capture</figcaption></figure>`;
  };
  const lignes = rapport.pages
    .map((p) => {
      const sansTel = ["320", "360", "375", "414", "768", "1024", "1280", "iPhone SE", "Galaxy S"]
        .map((n) =>
          vue(p, /^\d+$/.test(n) ? `${n} px` : n) ? figure(p, /^\d+$/.test(n) ? `${n} px` : n) : "",
        )
        .join("");
      return `<section id="${esc(p.route)}"><h2>${esc(p.route)} <span class="${p.defauts.length ? "ko" : "ok"}">${p.defauts.length ? p.defauts.length + " défaut(s)" : "OK"}</span></h2>
<ul class="def">${p.defauts.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>
<div class="duo">${figure(p, "390 px", "Téléphone — 390 px")}${figure(p, "1440 px", "Ordinateur — 1440 px")}</div>
<details><summary>Autres largeurs et appareils</summary><div class="autres">${sansTel}</div></details></section>`;
    })
    .join("\n");
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Planche de recette 2027</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:16px;background:#faf8f3;color:#2a2520}h1{margin:0 0 4px}section{border-top:2px solid #2a2520;padding:12px 0 24px}
h2{font-size:18px;word-break:break-all}.ok{color:#2d6a2d}.ko{color:#b23f16}.def{margin:4px 0 12px;padding-left:20px;color:#b23f16}
.duo{display:grid;grid-template-columns:minmax(0,390px) minmax(0,1fr);gap:16px;align-items:start}.autres{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start}
figure{margin:0}figcaption{font-size:14px;margin-bottom:4px}img{max-width:100%;height:auto;border:1px solid #2a252033;display:block}.autres figure{width:180px}
@media(max-width:800px){.duo{grid-template-columns:1fr}}</style>
<h1>Planche de recette 2027</h1><p>${esc(rapport.meta.base)} — ${esc(rapport.meta.mode)} — ${esc(rapport.meta.date)} — ${rapport.resume.pages} page(s), ${rapport.resume.pagesAvecDefauts} avec défaut(s).</p>
${lignes}</html>`;
}

// ───────────── Programme ─────────────
async function main() {
  const a = lireArgs(process.argv.slice(2));
  const inv = inventaire(a);
  if (!inv.routes.length) {
    console.error("Aucune route à contrôler.");
    process.exit(2);
  }
  const dossierPages = join(a.out, "captures");
  mkdirSync(dossierPages, { recursive: true });
  console.log(
    `Recette 2027 : ${inv.routes.length} page(s) · source : ${inv.source} · sortie : ${a.out}`,
  );

  const browser = await chromium.launch(
    process.env.RECETTE_CHROMIUM ? { executablePath: process.env.RECETTE_CHROMIUM } : {},
  );
  let etat;
  if (a.apercu) etat = await sessionAdmin(browser, a);
  const vues = a.largeurs.map((l) => ({
    nom: `${l} px`,
    largeur: l,
    axe: AXE_LARGEURS.has(l),
    options: { viewport: { width: l, height: l <= TELEPHONE_MAX ? 800 : 900 } },
  }));
  if (!a.sansAppareils)
    for (const ap of APPAREILS) {
      const d = devices[ap.appareil] ?? devices["Galaxy S5"];
      // Facteur d'échelle plafonné à 2 : à 4,5 (Galaxy S9+) la capture pleine page ne s'encode plus.
      vues.push({
        nom: ap.nom,
        largeur: d.viewport.width,
        axe: false,
        options: { ...d, deviceScaleFactor: Math.min(d.deviceScaleFactor ?? 1, 2) },
      });
    }
  const contextes = new Map();
  for (const v of vues) {
    const ctx = await browser.newContext({
      ...v.options,
      ...(etat ? { storageState: etat } : {}),
      ignoreHTTPSErrors: true,
    });
    if (a.apercu) await activerApercu(ctx, a.base);
    contextes.set(v.nom, ctx);
  }

  const taches = inv.routes.flatMap((route) => vues.map((v) => ({ route, v })));
  const resultats = new Map(inv.routes.map((r) => [r, []]));
  let k = 0,
    fait = 0;
  await Promise.all(
    Array.from({ length: a.concurrence }, async () => {
      while (k < taches.length) {
        const { route, v } = taches[k++];
        const r = await recetteVue(
          contextes.get(v.nom),
          a,
          route,
          { ...v, largeur: v.largeur },
          dossierPages,
        );
        resultats.get(route).push(r);
        if (++fait % 10 === 0 || fait === taches.length)
          console.log(`  ${fait}/${taches.length} vues`);
      }
    }),
  );

  const ordre = new Map(vues.map((v, i) => [v.nom, i]));
  const pages = inv.routes.map((route) => {
    const vs = resultats.get(route).sort((x, y) => ordre.get(x.vue) - ordre.get(y.vue));
    const ref = vs.find((v) => v.ok);
    return {
      route,
      http: vs.find((v) => v.http)?.http,
      vues: vs,
      liens: ref?.liens ?? [],
      meta: ref?.meta,
      h1: ref?.h1,
      jsonLd: ref?.jsonLd,
    };
  });
  let liens = { verifies: 0 };
  if (!a.sansLiens) {
    // Contexte sans session : aucun GET de contrôle ne part avec les droits admin.
    const neutre = await browser.newContext({ ignoreHTTPSErrors: true });
    liens = await verifierLiens(neutre, a.base, pages, a.concurrence);
    await neutre.close();
  }
  for (const p of pages) {
    p.defauts = defauts(p);
    for (const v of p.vues) delete v.liens;
  }
  for (const c of contextes.values()) await c.close();
  await browser.close();

  const rapport = {
    meta: {
      base: a.base,
      mode: a.apercu ? "aperçu (draftMode)" : "public",
      date: new Date().toISOString(),
      source: inv.source,
      famillesNouvelles: inv.familles,
      largeurs: a.largeurs,
      appareils: a.sansAppareils ? [] : APPAREILS.map((x) => x.nom),
      liensVerifies: liens.verifies,
    },
    resume: {
      pages: pages.length,
      pagesAvecDefauts: pages.filter((p) => p.defauts.length).length,
      defauts: pages.reduce((n, p) => n + p.defauts.length, 0),
    },
    pages: pages.map(({ liens: _l, ...p }) => p),
  };
  writeFileSync(join(a.out, "rapport.json"), JSON.stringify(rapport, null, 2));
  writeFileSync(join(a.out, "planche.html"), planche(rapport));
  console.log(
    `Terminé : ${rapport.resume.pagesAvecDefauts}/${rapport.resume.pages} page(s) avec défaut(s). Planche : ${join(a.out, "planche.html")} · Rapport : ${join(a.out, "rapport.json")}`,
  );
  process.exit(rapport.resume.defauts ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  main().catch((e) => {
    console.error(e);
    process.exit(2);
  });
