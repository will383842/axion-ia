#!/usr/bin/env node
/**
 * Les infographies des pages guide des apporteurs : une image 1200 × 900 par page, dans
 * `public/images/apporteurs/guide/<slug>-infographie.webp`. Le dessin est celui que la page affiche (le composant
 * serveur réel, avec ses feuilles CSS), le titre et les trois points viennent de `images/textes.json`.
 *
 *   node scripts/pages-apporteurs/images/generer.mjs              (toutes)
 *   node scripts/pages-apporteurs/images/generer.mjs <slug>…      (quelques-unes)
 *   node scripts/pages-apporteurs/images/generer.mjs --verifier   (contrôle seul : nombre, taille, poids, débordements)
 *
 * Chromium : celui de Playwright, ou `AA_CHROMIUM=/chemin`. Une seule page de navigateur à la fois.
 */
import { spawnSync } from "node:child_process";
import { createRequire, registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const RACINE = fileURLToPath(new URL("../../..", import.meta.url));

if (!process.env["AA_IMAGES"]) {
  const r = spawnSync(
    process.execPath,
    ["--import", "tsx", fileURLToPath(import.meta.url), ...process.argv.slice(2)],
    { cwd: RACINE, stdio: "inherit", env: { ...process.env, AA_IMAGES: "1" } },
  );
  process.exit(r.status ?? 1);
}

const bouchon = new URL("../../../vitest.server-only-stub.ts", import.meta.url).href;
registerHooks({
  resolve: (nom, contexte, suite) =>
    nom === "server-only" ? { url: bouchon, shortCircuit: true } : suite(nom, contexte),
});
globalThis.require = createRequire(
  new URL("../../../src/lib/cas-concrets/chargeur.ts", import.meta.url),
);

const { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } = await import("node:fs");
const { createHash } = await import("node:crypto");
const { join } = await import("node:path");
const React = await import("react");
globalThis.React = React.default ?? React;
const { renderToStaticMarkup } = await import("react-dom/server");
const { chromium } = await import("playwright");
const sharp = (await import("sharp")).default;

const F = "../../../src/features/pages-apporteurs";
const { PageApporteurs } = await import(`${F}/gabarits/Page.tsx`);
const { entreeParSlug } = await import(`${F}/registre.ts`);
const { pageSchema } = await import(`${F}/types.ts`);
const { TEXTES_IMAGES, LARGEUR_IMAGE, HAUTEUR_IMAGE, cheminImage } = await import(
  `${F}/images/image-page.ts`
);
const { avecEspacesInsecables } = await import("../../../src/lib/cas-concrets/typographie.ts");

const POIDS_MAX = 90 * 1024;
const POIDS_VISE = 60 * 1024;
const DOSSIER = join(RACINE, "public/images/apporteurs/guide");
const lire = (chemin) => readFileSync(join(RACINE, chemin), "utf8");
const en64 = (chemin) => readFileSync(join(RACINE, chemin)).toString("base64");

const police = (famille, fichier, poids, style = "normal") =>
  `@font-face{font-family:"${famille}";src:url(data:font/ttf;base64,${en64(`public/fonts/${fichier}`)}) format("truetype");font-weight:${poids};font-style:${style}}`;
const POLICES = [
  police("Manrope 2027", "Manrope-Regular.ttf", 400),
  police("Manrope 2027", "Manrope-Medium.ttf", "500 600"),
  police("Manrope 2027", "Manrope-Bold.ttf", 700),
  police("Manrope 2027", "Manrope-ExtraBold.ttf", "800 900"),
  police("Fraunces 2027", "Fraunces-Italic.ttf", "400 700", "italic"),
  police("Fraunces 2027", "Fraunces-Regular.ttf", 400),
  police("Fraunces 2027", "Fraunces-Bold.ttf", "500 700"),
].join("\n");

/** Les jetons de `globals.css` (bloc `@theme`), que Tailwind sert en variables sur le site. */
function jetons() {
  const css = lire("src/app/globals.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const debut = css.indexOf("@theme static");
  const bloc = css.slice(css.indexOf("{", debut) + 1);
  const lignes = [...bloc.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;{}]+);/g)].map(
    ([, n, v]) => `${n}:${v.trim()}`,
  );
  return `:root{${lignes.join(";")}}`;
}

const GABARIT_CSS = `
*{box-sizing:border-box}
html,body{margin:0;padding:0;width:${LARGEUR_IMAGE}px;height:${HAUTEUR_IMAGE}px;overflow:hidden;background:#faf8f3}
.p27 *,.ig *{animation:none!important;transition:none!important}
.ig{position:relative;width:${LARGEUR_IMAGE}px;height:${HAUTEUR_IMAGE}px;background:#faf8f3;color:#14100e;
  font-family:"Manrope 2027",sans-serif;padding:44px 48px 36px;display:flex;flex-direction:column}
.ig-titre{margin:0;font-family:"Manrope 2027",sans-serif!important;font-size:58px;line-height:1.14;font-weight:800;letter-spacing:-0.01em;color:#14100e;height:134px;
  display:flex;align-items:center}
.ig-titre em{font-family:"Fraunces 2027",serif;font-style:italic;font-weight:600;color:#b23f16}
.ig-corps{flex:1;min-height:0;display:flex;gap:36px;margin-top:24px}
.ig-dessin{width:600px;flex:none;background:#f0e9da;border-radius:28px;display:flex;align-items:center;
  justify-content:center;flex-direction:column;gap:16px;overflow:hidden;position:relative}
.ig-mots{margin:0;padding:0 16px;list-style:none;display:flex;flex-wrap:wrap;justify-content:center;gap:10px;width:100%}
.ig-mots li{font-size:34px;line-height:1.2;font-weight:800;color:#14100e;background:#fff;border-radius:24px;padding:6px 18px;text-align:center}
.ig-cadre{position:relative;flex:none}
.ig-cadre>.ig-scene{position:absolute;left:0;top:0;transform-origin:0 0}
.ig-points{flex:1;margin:0;padding:0;list-style:none;display:flex;flex-direction:column;justify-content:center;gap:26px}
.ig-points li{position:relative;padding-left:34px;font-size:36px;line-height:1.22;font-weight:700;color:#2a2520}
.ig-points li::before{content:"";position:absolute;left:0;top:13px;width:18px;height:18px;border-radius:6px;background:#b23f16}
.ig-points li:nth-child(2)::before{background:#eb8560}
.ig-points li:nth-child(3)::before{background:#e3a41f}
.ig-pied{display:flex;justify-content:flex-end;margin-top:20px;height:64px}
.ig-pied img{height:64px;width:auto}
`;

/**
 * Le dessin seul : largeur de rendu et retouches propres à la mise en image. Les mots affichés sous un dessin restent
 * (le texte alternatif les décrit) ; tout texte du dessin est agrandi pour rester lisible.
 */
const SCENE_CSS = `
.p27,.ig .p27{--font-serif:"Fraunces 2027",serif;--font-sans:"Manrope 2027",sans-serif;background:none!important}
.ig-scene .aa,.ig-scene .aa-sec-visuel,.ig-scene .aa-tete-v{background:none!important}
.ig-scene .aa-b1-terme{overflow-wrap:normal}
.ig-scene .aa-vis{padding:12px!important;min-height:0!important;width:100%!important;max-width:none!important}
.ig-scene .aa-vis:has(.aa-recu){padding:14px!important;min-height:0!important}
.ig-scene .aa-recu{padding:16px 18px!important;gap:4px!important;width:100%!important;max-width:none!important;margin:0!important}
.ig-scene .aa-recu-n{padding-bottom:6px!important}
.ig-scene .aa-sec-visuel{margin:0!important;padding:0!important;width:100%!important;max-width:none!important}
.ig-scene .aa-vis,.ig-scene .aa-b1-enigme,.ig-scene .aa-b1-fiche,.ig-scene .aa-b1-iti,.ig-scene .aa-b1-duel,
.ig-scene .aa-b1-mosaique{margin:0 auto!important}
.ig-scene .aa-b1-etiquettes{justify-content:center!important;gap:6px!important;margin:8px 0 0!important}
.ig-scene .aa-b1-etiquettes li{padding:4px 10px!important}
.ig-scene .aa-b1-cote p{font-size:12px!important;hyphens:auto!important;overflow-wrap:anywhere!important}
.ig-scene .aa-b1-cote{padding:14px 4px!important}
.ig-scene .aa-b1-geante{width:56px!important;height:56px!important}
.ig-scene .aa-vis svg{width:100%!important;max-width:none!important;height:auto!important}
.ig-scene .aa-b1-dessin{display:block;width:100%!important;max-width:none!important;height:auto!important;margin:0!important}
`;

async function contenu(slug) {
  const brut = JSON.parse(lire(`src/features/pages-apporteurs/contenus/${slug}.json`));
  return pageSchema.parse(brut);
}

/** Le HTML complet de la page, tel que le serveur le rend (feuilles comprises). */
async function balisage(slug, tous) {
  const page = await contenu(slug);
  const element = await PageApporteurs({
    page,
    entree: entreeParSlug(slug),
    ouvertes: tous,
  });
  return renderToStaticMarkup(element);
}

const echapper = (t) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function titreBalise({ titre, accent }) {
  const [t, a] = avecEspacesInsecables([titre, accent]);
  const i = t.indexOf(a);
  if (i < 0) return echapper(t);
  return `${echapper(t.slice(0, i))}<em>${echapper(a)}</em>${echapper(t.slice(i + a.length))}`;
}

/** Compose l'image dans le navigateur et rend les débordements mesurés (liste vide : tout tient). */
async function composer(onglet, base, slug, tous) {
  const texte = TEXTES_IMAGES[slug];
  const html = await balisage(slug, tous);
  await onglet.setContent(base, { waitUntil: "load" });
  const soucis = await onglet.evaluate(
    ({ html, titre, points, logo }) => {
      const source = new DOMParser().parseFromString(html, "text/html");
      // Les `@font-face` des feuilles pointent vers des adresses du site : les polices du dépôt sont déjà en place.
      for (const s of source.querySelectorAll("style")) {
        const copie = s.cloneNode(true);
        copie.textContent = copie.textContent.replace(/@font-face\s*\{[^}]*\}/g, "");
        document.head.append(copie);
      }
      for (const s of document.head.querySelectorAll("style[data-gabarit-image]"))
        document.head.append(s);
      const visuel = source.querySelector(".aa-sec-visuel");
      if (!visuel) return ["aucun dessin dans la page"];
      // La chaîne des parents est gardée (les feuilles de style s'y accrochent), sans leurs frères.
      let noeud = visuel.cloneNode(true);
      for (let p = visuel.parentElement; p && !p.matches("body"); p = p.parentElement) {
        const copie = p.cloneNode(false);
        copie.removeAttribute("style");
        if (p.matches(".p27-in, .aa-tete-v, section, .aa-sec, .aa-b1-lexique"))
          copie.style.cssText =
            "display:block;margin:0;padding:0;width:100%;max-width:none;background:none;border:0;min-height:0";
        copie.append(noeud);
        noeud = copie;
      }
      document.body.innerHTML = `<div class="ig"><h1 class="ig-titre"><span>${titre}</span></h1>
<div class="ig-corps"><div class="ig-dessin"><div class="ig-cadre"><div class="ig-scene"></div></div></div>
<ul class="ig-points">${points.map((p) => `<li>${p}</li>`).join("")}</ul></div>
<div class="ig-pied"><img src="${logo}" alt=""></div></div>`;
      document.querySelector(".ig-scene").append(noeud);
      // Les mots affichés sous un dessin vectoriel sont posés à part, à taille fixe : le dessin reste grand.
      const listes = document.querySelectorAll(
        ".ig-scene .aa-legende, .ig-scene .aa-b1-enigme > .aa-b1-etiquettes",
      );
      for (const liste of listes) {
        liste.className = "ig-mots";
        document.querySelector(".ig-dessin").append(liste);
      }
      return [];
    },
    {
      html,
      titre: titreBalise(texte),
      points: avecEspacesInsecables(texte.points).map(echapper),
      logo: `data:image/png;base64,${en64("public/logo-axion-ia-rectangle-clair.png")}`,
    },
  );
  if (soucis.length) return soucis;
  const absentes = await onglet.evaluate(async () => {
    await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
    await document.fonts.ready;
    return [...document.fonts]
      .filter((f) => f.status !== "loaded")
      .map((f) => `${f.family} ${f.weight}`);
  });
  if (absentes.length) return [`police non chargée : ${absentes.join(", ")}`];
  return onglet.evaluate(async () => {
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    const soucis = [];
    const boite = document.querySelector(".ig-dessin");
    const cadre = document.querySelector(".ig-cadre");
    const scene = document.querySelector(".ig-scene");
    const mots = boite.querySelector(".ig-mots");
    const place = mots ? mots.offsetHeight + 16 : 0;
    const utile = { l: boite.clientWidth - 40, h: boite.clientHeight - 40 - place };
    const dessin = scene.querySelector(".aa-sec-visuel");
    // La largeur de rendu qui donne le plus grand agrandissement (donc le plus gros texte) sans déformer.
    const textesDuDessin = () =>
      [...scene.querySelectorAll("*")].filter(
        (e) =>
          getComputedStyle(e).display !== "none" &&
          e.getBoundingClientRect().width > 0 &&
          [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
      );
    const chercher = (strict) => {
      let choix = null;
      for (let largeur = 260; largeur <= 640; largeur += 20) {
        scene.style.width = `${largeur}px`;
        scene.style.transform = "none";
        const h = dessin.getBoundingClientRect().height;
        const deborde = () => {
          const c = dessin.getBoundingClientRect();
          return (
            scene.scrollWidth > largeur + 1 ||
            textesDuDessin().some(
              (e) =>
                (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1) ||
                e.getBoundingClientRect().right > c.right + 1,
            )
          );
        };
        if (h < 40 || (strict && deborde())) continue;
        const echelle = Math.min(utile.l / largeur, utile.h / h);
        const note = echelle * echelle * Math.sqrt(largeur * h);
        if (!choix || note > choix.note) choix = { largeur, h, echelle, note };
      }
      return choix;
    };
    // Un mot très long peut dépasser à toutes les largeurs : la réduction plus bas le rattrape.
    const ajuster = () => chercher(true) ?? chercher(false);
    let choix = ajuster();
    // Les textes d'un dessin sont relevés à 34 px dans l'image (lisibles à 360 px de large).
    for (let tour = 0; choix && tour < 7; tour += 1) {
      scene.style.width = `${choix.largeur}px`;
      let change = false;
      for (const e of textesDuDessin()) {
        const voulu = 39 / choix.echelle;
        if (parseFloat(getComputedStyle(e).fontSize) < voulu - 0.3) {
          e.style.setProperty("font-size", `${voulu}px`, "important");
          e.style.setProperty("line-height", "1.2", "important");
          change = true;
        }
      }
      if (!change) break;
      choix = ajuster();
    }
    if (!choix) return ["dessin vide"];
    scene.style.width = `${choix.largeur}px`;
    // Un grand mot (fiche de dictionnaire) qui sort de sa fiche est réduit, jamais coupé.
    for (const e of textesDuDessin()) {
      let taille = parseFloat(getComputedStyle(e).fontSize);
      const bord = () => {
        const etendue = document.createRange();
        etendue.selectNodeContents(e);
        const t = etendue.getBoundingClientRect();
        const c = dessin.getBoundingClientRect();
        return t.right > c.right - 6 || e.scrollWidth > e.clientWidth + 1;
      };
      while (e.clientWidth > 0 && bord() && taille * choix.echelle > 34) {
        taille -= 1;
        e.style.setProperty("font-size", `${taille}px`, "important");
      }
    }
    const h = dessin.getBoundingClientRect().height;
    choix = { ...choix, h, echelle: Math.min(utile.l / choix.largeur, utile.h / h) };
    scene.style.transform = `scale(${choix.echelle})`;
    cadre.style.width = `${choix.largeur * choix.echelle}px`;
    cadre.style.height = `${choix.h * choix.echelle}px`;

    const titre = document.querySelector(".ig-titre");
    const span = titre.querySelector("span");
    let corps = 58;
    while (span.getBoundingClientRect().height > titre.clientHeight + 1 && corps > 44) {
      corps -= 2;
      titre.style.fontSize = `${corps}px`;
    }
    if (span.getBoundingClientRect().height > titre.clientHeight + 1)
      soucis.push("titre trop haut");
    const liste = document.querySelector(".ig-points");
    if (liste.scrollHeight > liste.clientHeight + 1) soucis.push("points trop hauts");
    for (const li of liste.children)
      if (li.scrollWidth > li.clientWidth + 1) soucis.push("point trop large");

    const b = boite.getBoundingClientRect();
    for (const e of [cadre, mots].filter(Boolean)) {
      const r = e.getBoundingClientRect();
      if (r.top < b.top - 1 || r.bottom > b.bottom + 1 || r.width > b.width + 1)
        soucis.push("dessin ou mots hors du cadre");
    }
    if (choix.largeur * choix.echelle < 280) soucis.push("dessin trop petit");
    const feuilles = [...scene.querySelectorAll("*")].filter((e) =>
      [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
    );
    for (const e of feuilles) {
      const r = e.getBoundingClientRect();
      if (!r.width || getComputedStyle(e).visibility === "hidden") continue;
      const nom = e.textContent.trim().slice(0, 30);
      if (
        r.left < b.left - 1 ||
        r.right > b.right + 1 ||
        r.top < b.top - 1 ||
        r.bottom > b.bottom + 1
      )
        soucis.push(`texte du dessin coupé : ${nom}`);
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0)
        soucis.push(`texte du dessin qui déborde : ${nom}`);
      const corpsRendu = parseFloat(getComputedStyle(e).fontSize) * choix.echelle;
      if (corpsRendu < 33.9)
        soucis.push(`texte du dessin trop petit (${Math.round(corpsRendu)} px) : ${nom}`);
    }
    return soucis;
  });
}

async function encoder(png) {
  let dernier;
  for (const qualite of [88, 82, 74, 66, 58]) {
    dernier = await sharp(png)
      .resize(LARGEUR_IMAGE, HAUTEUR_IMAGE)
      .webp({ quality: qualite, effort: 6, smartSubsample: true })
      .toBuffer();
    if (dernier.length <= POIDS_VISE) break;
  }
  return dernier;
}

const arguments_ = process.argv.slice(2);
const verifier = arguments_.includes("--verifier");
const demandes = arguments_.filter((a) => !a.startsWith("--"));
const tousLesSlugs = readdirSync(join(RACINE, "src/features/pages-apporteurs/contenus"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -5))
  .sort();
const slugs = demandes.length ? demandes : tousLesSlugs.filter((s) => TEXTES_IMAGES[s]);
const tous = await Promise.all(
  tousLesSlugs.map(async (slug) => ({ slug, nom: (await contenu(slug)).fil })),
);

const erreurs = [];
const executable = process.env["AA_CHROMIUM"];
const navigateur = await chromium.launch(executable ? { executablePath: executable } : {});
const onglet = await navigateur.newPage({
  viewport: { width: LARGEUR_IMAGE, height: HAUTEUR_IMAGE },
  deviceScaleFactor: 1,
  reducedMotion: "reduce",
});
const base = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<style data-gabarit-image>${POLICES}${jetons()}</style>
<style data-gabarit-image>${GABARIT_CSS}${SCENE_CSS}</style></head><body></body></html>`;
mkdirSync(DOSSIER, { recursive: true });
try {
  for (const slug of slugs) {
    const soucis = await composer(onglet, base, slug, tous);
    for (const s of soucis) erreurs.push(`${slug} : ${s}`);
    if (!verifier) {
      writeFileSync(
        join(RACINE, "public", cheminImage(slug)),
        await encoder(await onglet.screenshot({ type: "png" })),
      );
    }
  }
} finally {
  await navigateur.close();
}

if (verifier) {
  const empreintes = new Map();
  const attendues = new Set(tousLesSlugs.map((s) => join("public", cheminImage(s))));
  if (slugs.length !== tousLesSlugs.length && !demandes.length)
    erreurs.push(`${tousLesSlugs.length - slugs.length} pages sans texte d'image`);
  let poidsMax = 0;
  for (const slug of slugs) {
    const fichier = join(RACINE, "public", cheminImage(slug));
    if (!existsSync(fichier)) {
      erreurs.push(`${slug} : fichier absent`);
      continue;
    }
    const octets = readFileSync(fichier);
    poidsMax = Math.max(poidsMax, octets.length);
    const m = await sharp(octets).metadata();
    if (m.width !== LARGEUR_IMAGE || m.height !== HAUTEUR_IMAGE || m.format !== "webp")
      erreurs.push(`${slug} : ${m.format} ${m.width} × ${m.height}`);
    if (octets.length > POIDS_MAX) erreurs.push(`${slug} : ${octets.length} octets`);
    const h = createHash("sha256").update(octets).digest("hex");
    if (empreintes.has(h)) erreurs.push(`${slug} : identique à ${empreintes.get(h)}`);
    empreintes.set(h, slug);
  }
  if (!demandes.length)
    for (const f of readdirSync(DOSSIER))
      if (!attendues.has(join("public/images/apporteurs/guide", f)))
        erreurs.push(`fichier en trop : ${f}`);
  console.log(`${slugs.length} images vérifiées, la plus lourde : ${poidsMax} octets`);
} else {
  console.log(`${slugs.length} images rendues dans ${DOSSIER}`);
}
for (const e of erreurs) console.log(`ERREUR ${e}`);
process.exit(erreurs.length > 0 ? 1 : 0);
