// Capture complémentaire : « Mes supports » avec les deux volets (carte de visite, imprimer chez moi) ouverts.
const { chromium } = require("playwright");
const fs = require("fs");
const liens = JSON.parse(fs.readFileSync("/tmp/liens.json", "utf8"));
(async () => {
  const nav = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const page = await (await nav.newContext({ viewport: { width: w, height: h }, locale: "fr-FR" })).newPage();
    await page.goto("http://localhost:3000" + liens.lien + "/supports", { waitUntil: "load", timeout: 240000 });
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await page.evaluate(() => {
      document.querySelectorAll("details").forEach((d) => (d.open = true));
      const h = document.documentElement.scrollHeight;
      document.querySelectorAll("nav.fixed").forEach((n) => { n.style.position = "absolute"; n.style.top = h - n.getBoundingClientRect().height + "px"; n.style.bottom = "auto"; });
    });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: process.argv[2] + `/extra-08b-supports-cartes-${w}.png`, fullPage: true });
  }
  await nav.close();
})();
