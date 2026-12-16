/* eslint-disable @typescript-eslint/no-require-imports -- script de routine en CommonJS, jamais lancé par la CI */
/**
 * Contrôle de l'accueil v2027 en routine (JAMAIS en CI) : captures pleine page aux 9 largeurs, contrôle des images
 * (aucune déformée), débordement, texte < 16 px et cibles < 44 px au téléphone, erreurs console, sur les largeurs ET
 * sur les appareils (iPhone SE, iPhone 15, iPhone 15 Pro Max, Galaxy S 360 et 412, Galaxy A55, iPad mini, iPad).
 *
 * Usage : node tests/refonte-captures/accueil-controle.cjs <URL du site (clé « nouvelle » en build local)> <dossier de sortie> [<maquette.html>]
 * Si la maquette est donnée, elle est capturée aux mêmes largeurs (`maquette-<l>.png`) pour la comparaison.
 */
const { chromium, devices } = require("playwright");
const path = require("path");
const fs = require("fs");

const URL_SITE = process.argv[2];
const SORTIE = path.resolve(process.argv[3]);
const MAQUETTE = process.argv[4] ? "file://" + path.resolve(process.argv[4]) : null;
const LARGEURS = [320, 360, 390, 768, 1024, 1280, 1366, 1440, 1920];
const APPAREILS = {
  "iPhone SE": devices["iPhone SE"],
  "iPhone 15": devices["iPhone 15"],
  "iPhone 15 Pro Max": devices["iPhone 15 Pro Max"],
  "Galaxy S 360": { ...devices["Galaxy S8"], viewport: { width: 360, height: 740 } },
  "Galaxy S 412": { ...devices["Pixel 7"], viewport: { width: 412, height: 915 } },
  "Galaxy A55": devices["Galaxy A55"],
  "iPad mini": devices["iPad Mini"],
  iPad: devices["iPad (gen 7)"],
};

function mesure() {
  const cw = document.documentElement.clientWidth;
  const r = { sw: document.documentElement.scrollWidth, cw, deforme: [], debord: [], petitTexte: [], petitesCibles: [] };
  const vis = (e) => {
    const s = getComputedStyle(e);
    const b = e.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && s.display !== "none" && !e.closest("[hidden],.sr,.sr-or,.sprite");
  };
  document.querySelectorAll("img").forEach((i) => {
    if (!vis(i) || !i.naturalWidth) return;
    const b = i.getBoundingClientRect();
    const fit = getComputedStyle(i).objectFit;
    const nat = i.naturalWidth / i.naturalHeight;
    const aff = b.width / b.height;
    if (Math.abs(aff / nat - 1) > 0.02 && fit === "fill") r.deforme.push(i.getAttribute("src") + " " + nat.toFixed(3) + "→" + aff.toFixed(3));
  });
  document.querySelectorAll("svg").forEach((i) => {
    if (!vis(i) || i.closest("button,a,summary,.pic,.ic")) return;
    const vb = i.viewBox && i.viewBox.baseVal;
    if (!vb || !vb.width) return;
    const par = i.getAttribute("preserveAspectRatio") || "";
    if (par.includes("none")) return;
    const b = i.getBoundingClientRect();
    if (b.width > 60 && Math.abs(b.width / b.height / (vb.width / vb.height) - 1) > 0.02)
      r.deforme.push("svg " + (vb.width / vb.height).toFixed(3) + "→" + (b.width / b.height).toFixed(3) + " " + (i.getAttribute("class") || ""));
  });
  document.querySelectorAll("body *").forEach((e) => {
    if (!vis(e)) return;
    const b = e.getBoundingClientRect();
    if (b.right > cw + 1) {
      let p = e.parentElement;
      let ok = false;
      while (p) {
        const o = getComputedStyle(p).overflowX;
        if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") { ok = true; break; }
        p = p.parentElement;
      }
      if (!ok) r.debord.push((typeof e.className === "string" && e.className ? e.className : e.tagName) + "@" + Math.round(b.right));
    }
  });
  const vus = new Set();
  document.querySelectorAll("body *").forEach((e) => {
    if (!vis(e)) return;
    const t = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(" ");
    if (!t) return;
    const fs = parseFloat(getComputedStyle(e).fontSize);
    if (fs < 15.95 && !vus.has(e.className + t.slice(0, 12))) { vus.add(e.className + t.slice(0, 12)); r.petitTexte.push(fs.toFixed(1) + "px « " + t.slice(0, 30) + " » " + (e.className || e.tagName)); }
  });
  document.querySelectorAll("main a,main button,main summary,#contenu a").forEach((e) => {
    if (!vis(e)) return;
    const s = getComputedStyle(e);
    const b = e.getBoundingClientRect();
    if (s.display === "inline") return;
    if (b.height < 43.5 || b.width < 43.5) r.petitesCibles.push((e.textContent || "").trim().slice(0, 22) + " " + Math.round(b.width) + "x" + Math.round(b.height));
  });
  return r;
}

async function passer(b, ctxOpts, url, cle, bucket, out, capture) {
  const ctx = await b.newContext(ctxOpts);
  const p = await ctx.newPage();
  const err = [];
  p.on("pageerror", (e) => err.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") err.push(m.text()); });
  await p.goto(url, { waitUntil: "load" });
  await p.waitForTimeout(800);
  await p.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
    window.scrollTo(0, 0);
  });
  await p.waitForTimeout(400);
  if (bucket) {
    const m = await p.evaluate(mesure);
    m.erreurs = err;
    for (const k of ["deforme", "debord", "petitTexte", "petitesCibles"]) m[k] = [...new Set(m[k])].slice(0, 12);
    out[bucket][cle] = m;
  }
  if (capture) await p.screenshot({ path: capture, fullPage: true });
  await ctx.close();
}

(async () => {
  fs.mkdirSync(SORTIE, { recursive: true });
  const b = await chromium.launch();
  const out = { url: URL_SITE, largeurs: {}, appareils: {} };
  for (const w of LARGEURS) {
    const tel = w <= 430;
    const opts = { viewport: { width: w, height: tel ? 844 : 900 }, isMobile: tel, hasTouch: tel };
    await passer(b, opts, URL_SITE, w, "largeurs", out, path.join(SORTIE, `site-${w}.png`));
    if (MAQUETTE) await passer(b, opts, MAQUETTE, w, null, out, path.join(SORTIE, `maquette-${w}.png`));
  }
  for (const [nom, d] of Object.entries(APPAREILS)) {
    if (!d) { out.appareils[nom] = "profil inconnu"; continue; }
    await passer(b, { ...d }, URL_SITE, nom, "appareils", out, null);
  }
  fs.writeFileSync(path.join(SORTIE, "controle-images.json"), JSON.stringify(out, null, 1));
  let bloquants = 0;
  for (const k of ["largeurs", "appareils"]) for (const [n, m] of Object.entries(out[k])) {
    if (typeof m === "string") continue;
    const dbg = m.deforme.length + m.debord.length + (m.sw > m.cw ? 1 : 0);
    if (dbg || m.erreurs.length) { bloquants++; console.log(k, n, "déformées", m.deforme.length, "débord", m.debord.length, "erreurs", m.erreurs.length, m.deforme.slice(0, 2), m.debord.slice(0, 2), m.erreurs.slice(0, 1)); }
  }
  console.log(JSON.stringify({ bloquants, petitTexte390: out.largeurs[390].petitTexte, cibles390: out.largeurs[390].petitesCibles.slice(0, 8) }));
  await b.close();
})();
