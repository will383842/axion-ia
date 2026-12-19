#!/usr/bin/env node
// Capture propre du TITRE d'un article (et rien d'autre) : fond neutre, bandeau de cookies masqué,
// cadrage sur le titre, trace de la date de consultation. Usage :
//   node capture-titre.mjs <url> --media "Nom du média" --out ../captures-articles/mon-article [--selector h1] [--largeur 1100]
// Ne publie rien : écrit <out>.png, <out>.webp (si sharp) et <out>.json. Le relecteur humain valide avant tout envoi.
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createHash } from "node:crypto";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const url = args.find((a) => /^https?:|^file:/.test(a));
const opt = (n, d) => {
  const i = args.indexOf("--" + n);
  if (i < 0) return d;
  const v = args[i + 1];
  if (v === undefined || v.startsWith("--")) {
    console.error("--" + n + " attend une valeur.");
    process.exit(2);
  }
  return v;
};
if (!url) {
  console.error("Usage : capture-titre.mjs <url> --media <nom> --out <base>");
  process.exit(2);
}
const media = opt("media", "");
const out = opt("out", "capture");
const selector = opt("selector", "h1");
const largeur = Number(opt("largeur", 1100));
mkdirSync(dirname(out), { recursive: true });

const browser = await chromium.launch();
if (!media.trim()) {
  console.error("--media obligatoire : pas de capture sans le nom du média (attribution).");
  await browser.close();
  process.exit(2);
}
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  deviceScaleFactor: 2,
  locale: "fr-FR",
  reducedMotion: "reduce",
});
const page = await ctx.newPage();
const echec = async (code, msg) => {
  console.error(msg);
  await browser.close();
  process.exit(code);
};
const rep = await page
  .goto(url, { waitUntil: "domcontentloaded", timeout: 30000 })
  .catch(async (e) => echec(5, "Page inaccessible : " + e.message));
if (!rep || rep.status() >= 400)
  await echec(6, "Statut HTTP " + (rep && rep.status()) + " : pas de capture.");
if (new URL(page.url()).hostname !== new URL(url).hostname)
  await echec(7, "Redirection vers un autre domaine (" + page.url() + ") : pas de capture.");
await page.waitForTimeout(1200);

// 1. Bandeaux de cookies et fenêtres : on essaie de refuser, sinon on masque ce qui est fixe ou collant.
for (const re of [/tout refuser/i, /refuser/i, /continuer sans accepter/i, /reject all/i]) {
  const b = page.getByRole("button", { name: re }).first();
  if (await b.count()) {
    await b.click({ timeout: 1500 }).catch(() => {});
    break;
  }
}
await page.addStyleTag({ content: "*{animation:none!important;transition:none!important}" });
// Le titre ne doit pas être dans un bandeau fixe ou une fenêtre : sinon on refuse. Un en-tête collant qui contient le vrai titre reste.
const bloque = await page.evaluate((sel) => {
  const cible = document.querySelector(sel);
  let bloque = false;
  for (let e = cible; e; e = e.parentElement) {
    if (getComputedStyle(e).position === "fixed" || e.matches("[role=dialog],[aria-modal=true]"))
      bloque = true;
  }
  for (const e of document.querySelectorAll("*")) {
    const p = getComputedStyle(e).position;
    if (
      (p === "fixed" || p === "sticky" || e.matches("[role=dialog],[aria-modal=true]")) &&
      !(cible && e.contains(cible) && p === "sticky")
    )
      e.style.setProperty("display", "none", "important");
  }
  return bloque;
}, selector);
if (bloque) await echec(3, "Le titre est dans un bandeau fixe ou une fenêtre : pas de capture.");
const titrePage = await page.title();

// 2. Le titre : exactement un élément, de taille raisonnable.
const n = await page.locator(selector).count();
if (n !== 1)
  await echec(
    3,
    "Sélecteur « " + selector + " » : " + n + " élément(s), il en faut exactement un.",
  );
const el = page.locator(selector).first();
if (!(await el.isVisible()))
  await echec(3, "Titre masqué (peut-être dans un bandeau ou une fenêtre) : pas de capture.");
const titre = (await el.innerText()).replace(/\s+/g, " ").trim();
if (
  /\b(404|introuvable|not found|page non trouvée)\b/i.test(titrePage) ||
  /^\s*(erreur|error)\b/i.test(titrePage) ||
  /\b(404|introuvable|not found)\b/i.test(titre)
)
  await echec(6, "Le titre de la page évoque une erreur (« " + titrePage + " ») : pas de capture.");
const box = await el.boundingBox();
if (titre.length < 10) await echec(4, "Titre trop court ou vide : pas de capture.");
if (!box || box.height < 8 || box.height > 420)
  await echec(
    4,
    "Cadrage douteux (hauteur " + (box && box.height) + ") : choisir un autre sélecteur.",
  );
const brut = await el.screenshot({ type: "png" });

// 3. Composition sur fond neutre (palette Axion-IA.com : ivoire), sans logo du média, sans photo.
const dateConsult = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(
  new Date(),
);
const dateLisible = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "long",
  year: "numeric",
}).format(new Date());
const page2 = await ctx.newPage();
await page2.setViewportSize({ width: largeur, height: 600 });
await page2.setContent(`<!doctype html><meta charset=utf-8><style>
body{margin:0;background:#faf8f3;font:600 15px/1.4 system-ui,sans-serif;color:#524b41}
.c{width:${largeur}px;box-sizing:border-box;padding:40px 48px;background:#fff;border:1px solid #e5ddc8}
.c img{display:block;max-width:100%;height:auto;background:#fff}
.m{margin-top:24px;padding-top:14px;border-top:1px solid #e5ddc8;display:flex;justify-content:space-between;gap:16px}
</style><div class=c id=c><img id=i src="data:image/png;base64,${brut.toString("base64")}"><div class=m><span>${media.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span><span>Capture du titre, consultée le ${dateLisible}</span></div></div>`);
await page2.waitForFunction(() => document.getElementById("i").complete);
const png = await page2.locator("#c").screenshot({ type: "png" });
writeFileSync(out + ".png", png);
try {
  const sharp = require("sharp");
  await sharp(png)
    .webp({ quality: 88 })
    .toFile(out + ".webp");
} catch {
  /* sharp absent : PNG seul */
}

writeFileSync(
  out + ".json",
  JSON.stringify(
    {
      urlDemandee: url,
      urlFinale: page.url(),
      statutHttp: rep && rep.status(),
      media,
      titre,
      empreinteTitre: createHash("sha256").update(titre).digest("hex"),
      consulteLe: dateConsult,
      consulteLeLisible: dateLisible,
      avertissement:
        "Titre seul. Aucune photo, aucun texte d'article, aucun logo. À valider par un humain avant publication.",
    },
    null,
    2,
  ),
);
await browser.close();
console.log("OK", out + ".png", "·", titre);
