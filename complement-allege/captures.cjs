// node cor.cjs <adresses.json> <dossier> <port> [filtre] : états R4, R5, R6 et R10, image et mesure des liens d'erreur.
const { chromium } = require("playwright");
const fs = require("node:fs");
const [, , fA, dossier, PORT, filtre] = process.argv;
const A = JSON.parse(fs.readFileSync(fA, "utf8"));
const BASE = `http://localhost:${PORT}`, C = A.cookies, ME = "/fr/portail/mon-espace";
const btn = (p, nom) => p.locator("button:visible").filter({ hasText: nom }).first();
const alerte = (p) => p.locator('main [role="alert"]:visible, .esp [role="alert"]:visible').first().waitFor({ timeout: 9000 });
const texte = (p, t) => p.getByText(t).first().waitFor({ timeout: 12000 });
const sansBulle = (p) => p.locator("form").first().evaluate((f) => { f.noValidate = true; });
const ouvrir = (p) => p.locator(".formu button").first().click();
const clavier = (p) => btn(p, /sans tracer/).click();
const E = [
  ["avis-a-chaud-note-manquante", ME, C.chaud, async (p) => { await btn(p, "Envoyer mon évaluation").click(); await alerte(p); }],
  ["positionnement-sans-reponse", ME, C.positionnement, async (p) => { await sansBulle(p); await btn(p, "Envoyer mes réponses").click(); await alerte(p); }],
  ["positionnement-adaptation-choix", ME, C.adaptation, async (p) => { await p.locator('input[value="oui"]').check(); await texte(p, "Votre choix"); await sansBulle(p); await btn(p, "Envoyer mes réponses").click(); await alerte(p); }],
  ["mon-compte-ouvert", `${ME}/mon-compte`, C.riche, ouvrir],
  ["mon-compte-nature-manquante", `${ME}/mon-compte`, C.riche, async (p) => { await ouvrir(p); await p.locator("#besoin-adaptation").fill("Des supports agrandis."); await p.locator("#besoin-adaptation").evaluate((e) => { e.form.noValidate = true; e.form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }); await alerte(p); }],
  ["enquete-vide", A.enquete.ouvert, null, null],
  ["enquete-note-manquante", A.enquete.ouvert, null, async (p) => { await p.locator("form").evaluate((f) => f.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))); await alerte(p); }],
  ["enquete-deja-repondu-ailleurs", (l) => A.enquete.concurrence[l], null, async (p) => {
    const note = (q) => q.locator('input[name="note"]').nth(3).check({ force: true });
    const q = await p.context().newPage(); await q.goto(p.url(), { waitUntil: "networkidle" }); await note(q); await btn(q, "Envoyer").click(); await texte(q, "Merci !"); await q.close();
    await note(p); await btn(p, "Envoyer").click(); await alerte(p); }],
  ["emarger-nom-different", A.emarger.ouvert, null, async (p) => { if (!(await p.locator("canvas:visible").count())) await btn(p, /^Signer$/).click(); await clavier(p); await p.locator('.reprise input[type="checkbox"]').check(); await p.locator('.reprise input[type="text"]').fill("Une Autre Personne"); await btn(p, "Valider ma signature").click(); await alerte(p); }],
  ["signer-code-refuse", (l) => A.signer.formulesSigne[l], null, async (p) => { await p.locator('input[name="maintenance"]').last().check(); await texte(p, "Récapitulatif de ce que vous signez"); await clavier(p); for (const c of await p.locator('.reprise input[type="checkbox"]').all()) if (await c.isEnabled()) await c.check(); await p.locator("#declaration-nom").fill("Dominique Exemple"); await p.locator("#declaration-fonction").fill("Gérance"); await p.locator("#code-signature").fill("000000"); await btn(p, /^Signer le devis/).click(); await alerte(p); }],
  ["signer-code-premier-clic", (l) => A.signer.formulesCode[l], null, async (p) => { await btn(p, "Recevoir mon code").click(); await alerte(p); }],
  ["signer-code-second-clic", (l) => A.signer.formulesDeux[l], null, async (p) => { await btn(p, "Recevoir mon code").click(); await alerte(p); await p.waitForTimeout(1500); await btn(p, /code$/i).click(); await p.waitForTimeout(2000); }],
];
(async () => {
  fs.mkdirSync(dossier, { recursive: true });
  const nav = await chromium.launch(), mesures = {};
  const file = [];
  for (const [l, h] of [[320, 640], [360, 740], [390, 844], [1440, 900]]) for (const e of E) {
    if (filtre && !new RegExp(filtre).test(e[0])) continue;
    if (l === 360 && !/^mon-compte/.test(e[0])) continue;
    file.push([l, h, e]);
  }
  await Promise.all([1, 2, 3].map(async () => {
    for (let t; (t = file.shift()); ) {
      const [l, h, [nom, chemin, cookie, gestes]] = t;
      const ctx = await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: 2, locale: "fr-FR" });
      if (cookie) await ctx.addCookies([{ name: "portail_session", value: cookie, url: BASE, httpOnly: true, sameSite: "Lax" }]);
      const p = await ctx.newPage(); const m = {};
      try {
        await p.goto(BASE + (typeof chemin === "function" ? chemin(l) : chemin), { waitUntil: "networkidle" });
        if (gestes) await gestes(p);
        await p.waitForTimeout(400);
        await p.screenshot({ path: `${dossier}/${nom}-${l}-ecran.jpg`, type: "jpeg", quality: 82 });
      } catch (x) { m.echec = x.message.split("\n")[0]; }
      Object.assign(m, await p.evaluate(() => {
        const a = [...document.querySelectorAll('.esp [role="alert"]')].filter((e) => e.offsetHeight).at(-1), f = document.activeElement;
        const nommer = (e) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""} ${(e.getAttribute("aria-label") ?? e.closest("label")?.innerText ?? e.querySelector("legend")?.innerText ?? "").slice(0, 45).trim()}`;
        const t = document.querySelector("#besoin-adaptation");
        const r = {
          alerte: a?.textContent ?? null, marques: [...document.querySelectorAll("[aria-invalid]")].map((e) => `${nommer(e)} | relié ${!!a && e.getAttribute("aria-describedby") === a.id}`),
          focus: f && f !== document.body ? nommer(f) : null, focusVisible: f && f !== document.body ? (({ top, bottom }) => top >= 0 && bottom <= innerHeight)(f.getBoundingClientRect()) : null,
          debord: document.documentElement.scrollWidth - innerWidth,
          boutons: [...document.querySelectorAll(".formu form button")].map((b) => { const g = document.createRange(); g.selectNodeContents(b); return `${b.innerText} : ${new Set([...g.getClientRects()].map((x) => Math.round(x.top))).size} ligne`; }),
        };
        if (t && !t.value) { t.value = t.placeholder; r.exemple = `${t.scrollHeight} / ${t.clientHeight}`; t.value = ""; }
        return r;
      }).catch((x) => ({ echec: x.message })));
      await p.screenshot({ path: `${dossier}/${nom}-${l}.jpg`, type: "jpeg", quality: 80, fullPage: true }).catch(() => {});
      mesures[`${nom}-${l}`] = m; await ctx.close();
    }
  }));
  fs.writeFileSync(`${dossier}/mesures.json`, JSON.stringify(mesures, Object.keys(mesures).sort().concat("echec", "alerte", "marques", "focus", "focusVisible", "debord", "boutons", "exemple"), 1));
  for (const k of Object.keys(mesures).sort()) console.log(k, JSON.stringify(mesures[k]));
  await nav.close();
})();
