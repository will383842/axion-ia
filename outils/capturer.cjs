// Captures avant/après des défauts R1 à R16. node capturer.cjs <port> <dossier> [filtre] [largeurs]
const { chromium } = require("playwright");
const fs = require("node:fs");
const [, , PORT, DOSSIER, FILTRE = ".", LARGEURS = "320,390,768,1440"] = process.argv;
const T = process.env.DONNEES;
const A = JSON.parse(fs.readFileSync(`${T}/adresses.json`));
const V = JSON.parse(fs.readFileSync(`${T}/voisines.json`));
const EQ = JSON.parse(fs.readFileSync(`${T}/equipe.json`));
const BASE = `http://localhost:${PORT}`;
fs.mkdirSync(DOSSIER, { recursive: true });
const Q = V.questionnaire.ouvert;
const clic = (p, n) => p.locator("button:visible").filter({ hasText: n }).first().click();
const suite = async (p) => {
  await clic(p, "Commencer");
  for (let i = 0; i < 5; i += 1) {
    if (i !== 3) await p.locator("section textarea:visible").first().fill("Une réponse courte.");
    await clic(p, i === 4 ? "Relire" : "Suivant");
    await p.waitForTimeout(100);
  }
};
const vers = (sel, bloc = "center") => (p) => p.locator(sel).first().evaluate((e, b) => e.scrollIntoView({ block: b, behavior: "instant" }), bloc);
const ville = (s, v) => `/fr/${s}/par-ville/${v}`;
const stag = [{ name: "portail_session", value: A.cookies.riche }];
const res = [{ name: V.nomCookie ?? "ressources_session", value: V.sessions.formateur }];
const C = [
  ["r1-coaching-saint-pantaleon", ville("un-a-un", "saint-pantaleon-de-larche")],
  ["r1-coaching-saint-james", ville("un-a-un", "saint-james")],
  ["r13-local-lyon", ville("audit", "lyon"), vers("#pv-local", "start")],
  ["r13-questions-lyon", ville("formations", "lyon"), vers("#pv-faq", "start")],
  ["r12-pied-audit-lyon", ville("audit", "lyon"), "bas"],
  ["r12-couture-audit-lyon", ville("audit", "lyon"), (p) => p.evaluate(() => scrollTo({ top: document.querySelector(".pd-pied").getBoundingClientRect().top + scrollY - innerHeight * 0.55, behavior: "instant" }))],
  ["r2-reperes-apercu-trois-cases", EQ.lui.long, vers(".reperes")],
  ["r2-reperes-apercu-deux-cases", EQ.elle.long, vers(".reperes")],
  ["r2-reperes-fiche-publique", `/fr/equipe/${EQ.lui.slug}`, vers(".reperes")],
  ["r14-services-apercu", EQ.lui.long, vers(".sv2", "center")],
  ["r14-ecrire-apercu", EQ.lui.long, vers("#appel", "start")],
  ["r3-r11-questionnaire-accueil", Q],
  ["r3-questionnaire-question", Q, async (p) => { await clic(p, "Commencer"); await p.waitForTimeout(200); }],
  ["r3-questionnaire-derniere-question", Q, async (p) => { await clic(p, "Commencer"); for (let i = 0; i < 4; i++) await clic(p, "Suivant"); await p.waitForTimeout(200); }],
  ["r3-questionnaire-enregistre", Q, async (p) => { await clic(p, "Commencer"); await p.locator("section textarea:visible").first().fill("Une réponse."); await p.waitForTimeout(350); }],
  ["r3-questionnaire-retour-relecture", Q, async (p) => { await suite(p); await clic(p, "Modifier"); await p.waitForTimeout(300); }],
  ["r11-rappels", V.rappels.question],
  ["r11-questionnaire-deja-envoye", V.questionnaire.deja],
  ["r15-portail-premiere-tabulation", "/fr/portail/mon-espace", "tab", stag],
  ["r15-portail-deuxieme-tabulation", "/fr/portail/mon-espace", "tab2", stag],
  ["r15-accueil-premiere-tabulation", "/fr", "tab"],
  ["r16-portail-pied", "/fr/portail/mon-espace", vers(".esp .ft", "end"), stag],
  ["r16-ressources-pied", "/fr/espace-ressources/connexion", vers(".esp .ft", "end")],
  ["r16-questionnaire-pied", Q, vers(".esp .ft", "end")],
  ["r16-signer-lire", A.signer.ouvert, vers('a[href*="conditions"]')],
].filter(([n]) => new RegExp(FILTRE).test(n));
const H = { 320: 640, 360: 740, 375: 740, 390: 844, 768: 1024, 1024: 800, 1200: 900, 1440: 900, 1600: 900 };
const mesurer = () => {
  const vu = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).visibility !== "hidden"; };
  // Mot coupé : un mot dont les lettres sont sur deux lignes sans tiret.
  const coupes = [];
  const seuls = [];
  const w = document.createTreeWalker(document.querySelector("main") ?? document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.data.trim() || !vu(n.parentElement) || n.parentElement.closest("script,style,noscript,.sr,.sr-only,svg")) continue;
    for (const m of n.data.matchAll(/[\p{L}\d]+/gu)) {
      const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length);
      const hauts = new Set([...g.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
      if (hauts.size > 1) coupes.push(m[0]);
    }
    for (const m of n.data.matchAll(/[:?!»]/g)) {
      if (m.index === 0 || !/\s/.test(n.data[m.index - 1])) continue;
      const av = document.createRange(); let k = m.index - 1; while (k > 0 && /\s/.test(n.data[k])) k--;
      av.setStart(n, k); av.setEnd(n, k + 1);
      const ap = document.createRange(); ap.setStart(n, m.index); ap.setEnd(n, m.index + 1);
      const a = av.getClientRects()[0], b = ap.getClientRects()[0];
      if (a && b && b.top - a.top > 8) seuls.push(n.data.slice(Math.max(0, k - 20), m.index + 1));
    }
  }
  const boite = (s) => [...document.querySelectorAll(s)].filter(vu).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  const dd = [...document.querySelectorAll(".reperes dd")].map((d) => {
    const c = d.parentElement.getBoundingClientRect();
    const t = [...d.childNodes].filter((x) => !x.classList?.contains("sr")).flatMap((x) => { const g = document.createRange(); g.selectNodeContents(x); return [...g.getClientRects(), ...(x.querySelectorAll ? [...x.querySelectorAll("svg")].map((v) => v.getBoundingClientRect()) : [])]; }).filter((r) => r.width > 2);
    return [d.textContent.slice(0, 5), getComputedStyle(d).fontSize, Math.round(Math.min(...t.map((r) => r.left)) - c.left), Math.round(c.right - Math.max(...t.map((r) => r.right)))];
  });
  const chev = [...document.querySelectorAll(".sv")].map((s) => { const g = document.createRange(); g.selectNodeContents(s.querySelector("h3")); const a = [...g.getClientRects()], l = s.querySelector(".lt").getBoundingClientRect(); return a.some((r) => r.right > l.left + 1 && r.left < l.right && r.bottom > l.top + 8 && r.top < l.bottom - 8); });
  const fig = [...document.querySelectorAll('.qc-fig,.qr-fig')].filter(vu).map((e) => { const r = e.getBoundingClientRect(); return [e.offsetWidth, e.offsetHeight, r.right <= innerWidth + 1]; });
  return { fig, deb: document.documentElement.scrollWidth - innerWidth, coupes, seuls, dd, chevauche: chev.filter(Boolean).length, ecrire: boite(".esp .ft-q a"), lire: boite('.reprise p.flex > a.underline') };
};
(async () => {
  const n = await chromium.launch();
  const taches = LARGEURS.split(",").flatMap((l) => C.map((c) => [Number(l), c]));
  const M = {};
  const un = async ([l, [nom, chemin, geste, cookies]]) => {
    const mob = l < 1000;
    const ctx = await n.newContext({ viewport: { width: l, height: H[l] ?? 900 }, deviceScaleFactor: 2, isMobile: mob, hasTouch: mob, reducedMotion: "reduce", locale: "fr-FR" });
    await ctx.route((u) => u.hostname !== "localhost", (r) => r.abort());
    if (cookies) await ctx.addCookies(cookies.map((c) => ({ ...c, url: BASE })));
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    const cle = `${nom}-${l}`;
    try {
      const r = await p.goto(BASE + chemin, { waitUntil: "load", timeout: 60000 });
      const refus = p.locator('[data-consent="declined"]').first();
      if (!/portail|questionnaire/.test(chemin) && !String(geste).startsWith("tab") && (await refus.waitFor({ state: "visible", timeout: 1500 }).then(() => 1, () => 0))) { await refus.click(); await p.waitForTimeout(200); }
      else await p.waitForTimeout(500);
      if (geste === "bas") for (let i = 0; i < 4; i++) { await p.evaluate(() => scrollTo({ top: 1e6, behavior: "instant" })); await p.waitForTimeout(150); }
      else if (geste === "tab" || geste === "tab2") { await p.keyboard.press("Tab"); if (geste === "tab2") await p.keyboard.press("Tab"); }
      else if (geste) { await geste(p); await p.waitForTimeout(150); if (/-couture|services|ecrire|local|questions/.test(nom)) await geste(p); }
      await p.waitForTimeout(250);
      M[cle] = { http: r.status(), ...(await p.evaluate(mesurer)), actif: String(geste).startsWith("tab") ? await p.evaluate(() => [document.activeElement.textContent.trim().slice(0, 40), document.activeElement.getAttribute("href")]) : undefined };
      await p.screenshot({ path: `${DOSSIER}/${cle}.jpg`, type: "jpeg", quality: 78 });
    } catch (x) { M[cle] = { echec: String(x.message).split("\n").slice(0, 3).join(" ") }; }
    console.log(cle, JSON.stringify(M[cle]).slice(0, 420));
    await ctx.close();
  };
  await Promise.all([0, 1, 2, 3].map(async () => { for (let t = taches.shift(); t; t = taches.shift()) await un(t); }));
  await n.close();
  fs.writeFileSync(`${DOSSIER}/mesures${LARGEURS === "320,390,768,1440" && FILTRE === "." ? "" : "-" + Date.now()}.json`, JSON.stringify(M, null, 1));
})();
