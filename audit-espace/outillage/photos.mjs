// Photos finales (bac à sable LOCAL). Usage : node photos.mjs <comptes.json> [filtre]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const sharp = require("sharp");
const [comptesF, filtre = ""] = process.argv.slice(2);
const C = JSON.parse(readFileSync(comptesF, "utf8"));
const BASE = "http://localhost:3000";
const SORTIE = "photos-finales";
mkdirSync(SORTIE, { recursive: true });

const sql = (q) =>
  execFileSync("psql", [process.env.DATABASE_URL, "-Atc", q], { encoding: "utf8" });
const calme = async (p) => {
  await p.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(500);
};
const toucher = async (p, loc) => {
  await loc.filter({ visible: true }).first().click({ timeout: 10000 });
  await calme(p);
};
// Montants : seuls les montants INVENTÉS du semis restent lisibles, tout autre est masqué.
const INVENTES = [
  21, 53, 97, 31, 73, 127, 37, 83, 131, 42, 54, 123.45, 246.9, 370.35, 493.8, 0, 1200, 1490,
];
const masquer = (p, tout) =>
  p.evaluate(
    ({ permis, tout }) => {
      const val = (s) => Number(s.replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
      const masque = (s) => (!tout && permis.includes(val(s)) ? s : "•••");
      const re = /\d(?:[\d\u00a0\u202f ]*\d)?(?:,\d+)?(?=[\s\u00a0\u202f]*(?:€|%))/g;
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n = 0;
      for (let t = w.nextNode(); t; t = w.nextNode()) {
        if (t.parentElement.closest("script,style,noscript")) continue;
        const s = t.textContent;
        let r = s.replace(re, masque);
        if (r === s && /^[\s\u00a0\u202f]*\d[\d\s\u00a0\u202f]*(,\d+)?[\s\u00a0\u202f]*$/.test(s)) {
          const autour = t.parentElement.parentElement?.textContent ?? "";
          if (/^[\s\u00a0\u202f]*\d[\d\s\u00a0\u202f,]*(€|%)/.test(autour))
            r = s.replace(/\d[\d\s\u00a0\u202f,]*\d|\d/, masque);
        }
        if (r !== s) {
          t.textContent = r;
          if (r.includes("•••")) n++;
        }
      }
      return n;
    },
    { permis: INVENTES, tout },
  );

const chercher = async (p, { ou, metier, taille, texte }) => {
  if (ou !== undefined) await p.locator('main input[name="ou"]').first().fill(ou);
  if (texte !== undefined) await p.locator('main input[name="texte"]').first().fill(texte);
  for (const [nom, v] of [
    ["metier", metier],
    ["taille", taille],
  ])
    if (v) await toucher(p, p.locator(`main label:has(input[name="${nom}"][value="${v}"])`));
  await toucher(p, p.getByRole("button", { name: "Chercher" }));
  await p.waitForTimeout(1500);
};
const RECHERCHE = { ou: "Lyon", metier: "artisans", taille: "tres-petite" };
const ouvrirFiche = async (p) => {
  await chercher(p, RECHERCHE);
  await toucher(
    p,
    p
      .locator("main li")
      .filter({ has: p.getByText("Disponible", { exact: true }) })
      .first()
      .getByRole("button", { name: /Voir la fiche/ }),
  );
  await p.waitForURL(/vue=fiche/, { timeout: 15000 });
  await calme(p);
};

// [nom, compte, chemin, geste, options]
const P = [
  ["01-accueil-premier-jour", "premierjour", ""],
  ["02-accueil-deux-challenges", "actif", ""],
  ["03-accueil-un-challenge", "une", "", null, { unSeul: true }],
  ["04-trouver-ouverture", "actif", "/entreprises/trouver"],
  ["05-trouver-recherche", "actif", "/entreprises/trouver", (p) => chercher(p, RECHERCHE)],
  [
    "06-trouver-laquelle",
    "actif",
    "/entreprises/trouver",
    (p) => chercher(p, { ou: "Saint-Martin" }),
  ],
  ["07-fiche-entreprise", "actif", "/entreprises/trouver", ouvrirFiche],
  [
    "08-declarer-depuis-trouver",
    "actif",
    "/entreprises/trouver",
    async (p) => {
      await ouvrirFiche(p);
      await toucher(
        p,
        p
          .getByRole("button", { name: /Déclarer cette entreprise/ })
          .or(p.getByRole("link", { name: /Déclarer cette entreprise/ })),
      );
      await p.waitForTimeout(2000);
    },
    { ecran: true },
  ],
  [
    "09-mes-entreprises-comment",
    "actif",
    "/entreprises",
    (p) => toucher(p, p.locator("main summary", { hasText: "Comment ça marche" })),
  ],
  ["10-mon-carnet", "actif", "/entreprises?vue=carnet"],
  ["11-mes-commissions", "actif", "/mes-commissions"],
  ["12-grille-masquee", "actif", "/commissions", null, { toutMasquer: true }],
  ["13-factures", "actif", "/factures"],
  ["14-supports-accueil", "actif", "/supports"],
  ["15-supports-tiroir", "actif", "/supports?tiroir=premiere-rencontre"],
  ["16-supports-flyer", "actif", "/supports?support=marges"],
  ["17-challenge", "actif", "/challenge"],
  [
    "18-reglement",
    "actif",
    "/challenge",
    async (p) => {
      await p.goto(
        new URL(
          await p.locator('main a[href*="/challenge/reglement/"]').first().getAttribute("href"),
          p.url(),
        ).href,
      );
      await p.waitForURL(/reglement\//);
      await calme(p);
    },
  ],
  ["19-mes-documents", "actif", "/documents"],
  ["20-page-non-ouverte", "ancien", "/entreprises/trouver"],
  ["21-adresse-inconnue", "actif", "/cette-page-n-existe-pas"],
  [
    "22-feuille-plus",
    "actif",
    "",
    (p) =>
      toucher(
        p,
        p.getByRole("button", { name: "Plus" }).or(p.locator("summary", { hasText: "Plus" })),
      ),
    { seul: "tel", ecran: true },
  ],
  [
    "23-deconnexion-question",
    "actif",
    "",
    (p) => toucher(p, p.locator("summary, button", { hasText: "Se déconnecter" })),
    { seul: "pc", ecran: true },
  ],
  ["24-ma-page-web", "actif", "/ma-page"],
  ["25-reseaux-et-outils", "actif", "/outils"],
  ["26-aide", "actif", "/aide"],
];

const nav = await chromium.launch({
  executablePath: "/opt/pw-browsers/chromium",
  args: ["--no-sandbox"],
});
const mesures = [];
for (const [suffixe, l, h, dsf] of [
  ["pc", 1440, 900, 1],
  ["tel", 390, 844, 2],
  ["360", 360, 780, 2],
]) {
  const tel = suffixe !== "pc";
  const ctx = await nav.newContext({
    viewport: { width: l, height: h },
    deviceScaleFactor: dsf,
    isMobile: tel,
    hasTouch: tel,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    reducedMotion: "reduce",
    bypassCSP: true,
  });
  await ctx.route("https://axion-ia.com/email/**", (route) =>
    route.fulfill({ path: "public/email/axion-ia-logo-pill.png", contentType: "image/png" }),
  );
  const liste = suffixe === "360" ? [["27-barre-du-bas", "actif", "", null, { ecran: true }]] : P;
  for (const [nom, compte, chemin, geste, o = {}] of liste) {
    if (!`${nom}-${suffixe}`.match(filtre)) continue;
    if (o.seul && o.seul !== suffixe) continue;
    // Recherche et fiche sont gardées en cookie : chaque photo repart d'un navigateur neuf.
    await ctx.clearCookies();
    const p = await ctx.newPage();
    const fiche = { nom: `${nom}-${suffixe}` };
    const erreurs = [];
    p.on("pageerror", (e) => erreurs.push(e.message.slice(0, 200)));
    if (o.unSeul)
      sql("update challenges_apporteur set statut='brouillon' where titre like 'Premiers%'");
    try {
      const r = await p.goto(BASE + C[compte].lien + chemin, { waitUntil: "load", timeout: 60000 });
      fiche.statut = r?.status();
      await calme(p);
      const refus = p.getByRole("button", { name: /tout refuser|refuser|continuer sans/i }).first();
      if (await refus.isVisible().catch(() => false)) await refus.click().catch(() => {});
      if (geste)
        try {
          await geste(p);
        } catch (e) {
          fiche.geste = e.message.split("\n").slice(0, 3).join(" ");
        }
      if (!o.ecran) {
        await p.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 500) {
            scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 60));
          }
          scrollTo(0, 0);
        });
      }
      await p.evaluate(() => document.fonts.ready);
      await calme(p);
      fiche.masques = await masquer(p, !!o.toutMasquer);
      Object.assign(
        fiche,
        await p.evaluate(() => {
          const vis = (e) => {
            const r = e.getBoundingClientRect();
            return (
              r.width > 1 &&
              r.height > 1 &&
              getComputedStyle(e).visibility !== "hidden" &&
              !e.closest(".sr-only")
            );
          };
          const petits = [];
          const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode()) {
            const e = n.parentElement;
            if (!n.textContent.trim() || e.closest("script,style,svg,noscript") || !vis(e))
              continue;
            const t = parseFloat(getComputedStyle(e).fontSize);
            if (t < 18) petits.push(`${t} ${n.textContent.trim().slice(0, 30)}`);
          }
          return {
            titre: document.querySelector("h1")?.innerText,
            url: location.pathname.split("/").slice(5).join("/") + location.search + location.hash,
            hauteur: document.documentElement.scrollHeight,
            deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            imagesCassees: [...document.images]
              .filter((i) => i.complete && !i.naturalWidth)
              .map((i) => i.src.slice(-60)),
            petits: [...new Set(petits)].slice(0, 8),
            scrollY: Math.round(scrollY),
          };
        }),
      );
      if (tel && !o.ecran) {
        await p.setViewportSize({
          width: l,
          height: Math.min(12000, Math.ceil((fiche.hauteur * l) / (l + fiche.deborde))),
        });
        await calme(p);
        await masquer(p, !!o.toutMasquer);
      }
      const png = await p.screenshot({ fullPage: !o.ecran, animations: "disabled" });
      if (tel && !o.ecran) await p.setViewportSize({ width: l, height: h });
      const largeur = (await sharp(png).metadata()).width;
      let info;
      // WebP refuse plus de 16383 px ; on baisse la qualité puis l'échelle jusqu'à 200 Ko.
      for (const [echelle, q] of [
        [1, 72],
        [1, 55],
        [1, 40],
        [1, 28],
        [1, 20],
        [0.75, 55],
        [0.75, 40],
        [0.5, 60],
        [0.5, 40],
        [0.5, 28],
        [0.5, 20],
        [0.42, 40],
      ]) {
        const m = await sharp(png).metadata();
        const e = Math.min(echelle, 16000 / m.height);
        info = await sharp(png)
          .resize({ width: Math.round(largeur * e) })
          .webp({ quality: q })
          .toFile(join(SORTIE, `${fiche.nom}.webp`));
        if (info.size <= 200_000) break;
      }
      fiche.octets = info.size;
      fiche.image = `${info.width}x${info.height}`;
    } catch (e) {
      fiche.echec = e.message.split("\n")[0].slice(0, 300);
    }
    if (o.unSeul)
      sql("update challenges_apporteur set statut='publie' where titre like 'Premiers%'");
    if (erreurs.length) fiche.erreurs = erreurs;
    mesures.push(fiche);
    console.log(JSON.stringify(fiche));
    await p.close();
  }
  await ctx.close();
}
await nav.close();
writeFileSync(
  join(process.env.MESURES ?? ".", `mesures-${filtre ? "reprise" : "tout"}.json`),
  JSON.stringify(mesures, null, 1),
);
