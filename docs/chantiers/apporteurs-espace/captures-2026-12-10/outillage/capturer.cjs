// Captures de l'espace apporteur (bac à sable local). Usage : node capturer.cjs <serie> <dossier-sortie>
// serie = "base" (interrupteurs equipe.* éteints) ou "equipe" (allumés). Liens lus dans /tmp/liens.json.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const [serie, sortie] = process.argv.slice(2);
const liens = JSON.parse(fs.readFileSync("/tmp/liens.json", "utf8"));
const B = "http://localhost:3000";
const ECRANS = [
  ["01-accueil", liens.lien],
  ["02-entreprises", liens.lien + "/entreprises"],
  ["03-declarer-formulaire", liens.lien + "/entreprises#declarer", "form"],
  ["04-commissions", liens.lien + "/mes-commissions"],
  ["05-commissions-factures", liens.lien + "/factures"],
  ["06-commissions-stats", liens.lien + "/stats"],
  ["07-ma-page", liens.lien + "/ma-page"],
  ["08-mes-supports", liens.lien + "/supports"],
  ["09-outils", liens.lien + "/outils"],
  ["10-demandes-candidats", liens.lien + "/demandes"],
  ["11-mon-compte-documents", liens.lien + "/documents"],
  ["12-aide", liens.lien + "/aide"],
  ["13-challenge", liens.lien + "/challenge"],
  ["14-lien-expire", liens.lienExpire],
];
(async () => {
  fs.mkdirSync(sortie, { recursive: true });
  const nav = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
  const bilan = [];
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: "fr-FR" });
    await ctx.addCookies([{ name: "axion_cookie_consent", value: "refused", url: B }]);
    const page = await ctx.newPage();
    for (const [nom, url, mode] of ECRANS) {
      const f = `${serie}-${nom}-${w}.png`;
      try {
        const r = await page.goto(B + url, { waitUntil: "load", timeout: 240000 });
        await page.waitForTimeout(1500);
        await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
        await page.evaluate(() => {
          const h = document.documentElement.scrollHeight;
          document.querySelectorAll("nav.fixed").forEach((n) => { n.style.position = "absolute"; n.style.top = h - n.getBoundingClientRect().height + "px"; n.style.bottom = "auto"; });
        });
        const titre = await page.locator("h1").first().innerText().catch(() => "(aucun titre)");
        const ok = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (mode === "form") {
          const el = page.locator("#declarer").first();
          if (await el.count()) { await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(sortie, f) }); }
          else await page.screenshot({ path: path.join(sortie, f), fullPage: true });
        } else await page.screenshot({ path: path.join(sortie, f), fullPage: true });
        bilan.push({ nom, w, statut: r && r.status(), titre, debordement: ok, fichier: f });
      } catch (e) {
        bilan.push({ nom, w, erreur: String(e).slice(0, 200), fichier: f });
      }
    }
    await ctx.close();
  }
  await nav.close();
  fs.writeFileSync(path.join(sortie, `bilan-${serie}.json`), JSON.stringify(bilan, null, 1));
  console.log(bilan.map((b) => `${b.nom} ${b.w} ${b.statut ?? b.erreur} | ${b.titre} | déb=${b.debordement}`).join("\n"));
})();
