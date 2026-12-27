// Recette des écarts de maquette. node ecarts.cjs <adresses.json> <voisines.json> <dossier images> <mesures.json> <mode:allumee|eteinte|base> <port> [largeurs]
// Jamais de consentement donné : le bandeau cookies est donc dans son pire cas (affiché partout où il peut l'être).
const { chromium } = require("playwright");
const fs = require("node:fs");
const [, , fA, fV, dossier, fM, mode, port, larg] = process.argv;
const A = JSON.parse(fs.readFileSync(fA)), V = JSON.parse(fs.readFileSync(fV));
const BASE = `http://localhost:${port}`;
const T = { 320: 640, 390: 844, 768: 1024, 1024: 768, 1440: 900 };
const ALLUMEE = mode === "allumee";
const btn = (p, nom) => p.locator("button:visible").filter({ hasText: nom }).first();
// Part du cadre de signature vraiment atteignable, à chaque position de défilement utile.
const cadre = (p) =>
  p.evaluate(async () => {
    const c = document.querySelector("canvas");
    const r = {};
    for (const block of ["start", "center", "end"]) {
      c.scrollIntoView({ block, behavior: "instant" });
      await new Promise((f) => setTimeout(f, 150));
      const b = c.getBoundingClientRect();
      let ok = 0, n = 0;
      const par = new Set();
      for (let i = 1; i < 20; i += 1)
        for (let j = 1; j < 20; j += 1) {
          const x = b.left + (b.width * i) / 20, y = b.top + (b.height * j) / 20;
          if (y < 0 || y >= innerHeight) continue;
          n += 1;
          const e = document.elementFromPoint(x, y);
          if (e === c) ok += 1;
          else par.add((e?.closest("[data-chrome],[id=cookie-consent-banner]") ?? e)?.outerHTML.slice(0, 60));
        }
      r[block] = { atteint: Math.round((100 * ok) / n), par: [...par].slice(0, 2) };
    }
    window.scrollTo(0, 0);
    return r;
  });
const mesurer = (p) =>
  p.evaluate(() => {
    const vu = (e) => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 1 && b.height > 1; };
    const petites = [...document.querySelectorAll(".esp :is(button,a,label:has(input))")].filter(vu).map((e) => ({ t: (e.textContent || e.ariaLabel || "").trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width) })).filter((x) => x.h < 44 || x.w < 24);
    return {
      debordement: document.documentElement.scrollWidth - innerWidth,
      h1: [...document.querySelectorAll("h1")].filter(vu).map((e) => e.textContent.trim()),
      entetePublic: [...document.querySelectorAll('[data-chrome="entete-public"]')].some(vu),
      cookies: [...document.querySelectorAll("#cookie-consent-banner")].some(vu),
      collants: [...document.querySelectorAll("body *")].filter((e) => ["fixed", "sticky"].includes(getComputedStyle(e).position) && vu(e)).map((e) => e.className?.toString().slice(0, 50)),
      etiquettes: [...document.querySelectorAll(".tag")].filter(vu).map((e) => e.textContent.trim()),
      quitter: [...document.querySelectorAll(".quit")].some(vu),
      logo: !!document.querySelector('.esp a.logo[href="/fr"]'),
      petites,
      paddingBas: getComputedStyle(document.body).paddingBottom,
    };
  });
const clavier = async (p, n = 9) => {
  const pas = [];
  for (let i = 0; i < n; i += 1) {
    await p.keyboard.press("Tab");
    pas.push(await p.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body) return null;
      const c = e.matches("input[type=radio]") && e.closest(".note-r") ? e.closest("label") : e;
      const s = getComputedStyle(c), b = c.getBoundingClientRect();
      const d = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return `${(e.ariaLabel || e.textContent || e.name || e.tagName).trim().slice(0, 32)} | contour ${s.outlineStyle === "none" ? "NON" : s.outlineWidth} | ${d && (c.contains(d) || d.contains(c)) ? "visible" : "COUVERT"}`;
    }));
  }
  return pas;
};
const E = [];
const etat = (nom, chemin, gestes, plus = {}) => E.push({ nom, chemin, gestes, ...plus });
const acces = async (p) => { await p.locator("#portail-email").fill("inconnu@example.test"); await btn(p, "Recevoir").click(); await p.getByText("Demande enregistrée").waitFor(); };
const lien = async (p) => { await p.locator("#email").fill("inconnu@example.test"); await btn(p, "Recevoir").click(); await p.getByText("Si un accès correspond").waitFor(); };
const foyer = (p) => p.evaluate(() => `${document.activeElement.tagName}#${document.activeElement.id} ${document.activeElement.textContent.slice(0, 30)}`);
const ouvrir = async (p) => { if (!ALLUMEE) await btn(p, /^Signer$/).click(); };
etat("demander-acces", "/fr/portail/demander-acces", null, { clavier: true });
etat("demander-acces-envoye", "/fr/portail/demander-acces", async (p, m) => { await acces(p); m.foyer = await foyer(p); });
if (ALLUMEE) etat("demander-acces-autre-adresse", "/fr/portail/demander-acces", async (p, m) => { await acces(p); await p.keyboard.press("Tab"); m.tabVers = await foyer(p); await p.keyboard.press("Enter"); await p.locator("#portail-email").waitFor(); m.foyer = await foyer(p); m.champ = await p.locator("#portail-email").inputValue(); });
etat("emarger", A.emarger.mixte, async (p, m) => { await ouvrir(p); m.cadre = await cadre(p); }, { clavier: true });
etat("emarger-fermee", A.emarger.clos);
etat("emarger-toutes-signees", A.emarger.signe);
if (mode !== "base") etat("emarger-signature-faite", (l) => A.emarger[ALLUMEE ? "envoi" : "trace"][l], async (p, m) => {
  await ouvrir(p); await btn(p, /sans tracer/).click();
  await p.locator('main input[type="checkbox"]').check(); await p.locator('main input[type="text"]').fill("Alix Durand-Essai");
  const corps = p.waitForRequest((r) => r.method() === "POST" && r.url().includes("/emarger/"));
  await btn(p, "Valider ma signature").click(); m.envoi = Object.keys(JSON.parse((await corps).postData())[0]).sort();
  await p.getByText(ALLUMEE ? "Signée" : "Signé", { exact: true }).first().waitFor({ timeout: 20000 }); await p.waitForTimeout(400);
});
etat("enquete", A.enquete.ouvert, null, { clavier: true });
etat("enquete-note-choisie", A.enquete.ouvert, async (p, m) => {
  await p.locator('input[name="note"]').first().focus(); await p.keyboard.press("Space"); for (let i = 0; i < 3; i += 1) await p.keyboard.press("ArrowRight");
  m.note = await p.locator('input[name="note"]:checked').getAttribute("value");
  m.boites = await p.locator('label:has(input[name="note"])').evaluateAll((x) => x.map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); }));
});
if (mode !== "base") etat("enquete-envoyee", (l) => A.enquete[ALLUMEE ? "envoi" : "concurrence"][l], async (p, m) => {
  await p.locator('input[name="note"]').nth(3).check({ force: true });
  const corps = p.waitForRequest((r) => r.method() === "POST" && r.url().includes("/enquete/"));
  await btn(p, "Envoyer").click(); const d = JSON.parse((await corps).postData())[0]; m.envoi = { cles: Object.keys(d).sort(), note: d.noteGlobale }; await p.getByText("Merci !").waitFor();
});
etat("signer", A.signer.ouvert, async (p, m) => { m.cadre = await cadre(p); }, { clavier: true });
etat("presence", A.presence.ouvert);
etat("acces-invalide", "/fr/portail/acces-invalide");
etat("mon-espace", "/fr/portail/mon-espace", null, { cookie: A.cookies.riche, clavier: true });
etat("ressources-connexion", "/fr/espace-ressources/connexion", null, { clavier: true });
etat("ressources-connexion-refusee", "/fr/espace-ressources/connexion?erreur=lien_invalide");
etat("ressources-lien-parti", "/fr/espace-ressources/connexion", async (p, m) => { await lien(p); m.foyer = await foyer(p).catch(() => null); });
if (mode !== "base") etat("ressources-autre-adresse", "/fr/espace-ressources/connexion", async (p, m) => { await lien(p); await btn(p, "Saisir une autre adresse").click(); m.foyer = await foyer(p); m.champ = await p.locator("#email").inputValue(); await lien(p); m.second = await p.locator("h1:visible").textContent(); });
etat("mes-ressources", "/fr/mes-ressources", null, { cookie: V.sessions.connecte, nomCookie: V.sessions.nomConnecte });
(async () => {
  const nav = await chromium.launch(); const M = {};
  const traiter = async (l) => {
    for (const e of E) {
      const ctx = await nav.newContext({ viewport: { width: +l, height: T[l] }, deviceScaleFactor: 2, locale: "fr-FR", reducedMotion: "reduce", hasTouch: +l < 1000 });
      if (e.cookie) await ctx.addCookies([{ name: e.nomCookie ?? process.env.COOKIE_PORTAIL, value: e.cookie, url: BASE }]);
      const p = await ctx.newPage(); const m = { erreurs: [] };
      p.on("pageerror", (x) => m.erreurs.push(String(x).slice(0, 160)));
      p.on("console", (x) => x.type() === "error" && /hydrat/i.test(x.text()) && m.erreurs.push(x.text().slice(0, 160)));
      try {
        const chemin = typeof e.chemin === "function" ? e.chemin(l) : e.chemin;
        m.http = (await p.goto(BASE + chemin, { waitUntil: "load" })).status();
        await p.waitForTimeout(1200);
        if (e.clavier) { m.clavier = await clavier(p); await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); }); }
        if (e.gestes) await e.gestes(p, m);
        Object.assign(m, await mesurer(p));
        await p.screenshot({ path: `${dossier}/${mode}-${e.nom}-${l}.jpg`, fullPage: true, type: "jpeg", quality: 72 });
        m.html = mode === "allumee" ? undefined : await p.evaluate(() => (document.querySelector(".portail-layout") ?? document.querySelector("main")).outerHTML.replace(/\/_next\/[^"')\s]+/g, ""));
      } catch (x) { m.echec = String(x).slice(0, 300); await p.screenshot({ path: `${dossier}/ECHEC-${mode}-${e.nom}-${l}.jpg`, type: "jpeg" }).catch(() => {}); }
      M[`${e.nom}-${l}`] = m; await ctx.close();
    }
  };
  await Promise.all((larg ?? "320 390 768 1024 1440").split(" ").map(traiter));
  await nav.close(); fs.writeFileSync(fM, JSON.stringify(M, null, 1));
  console.log(Object.keys(M).length, "écrans,", Object.values(M).filter((m) => m.echec).length, "échecs");
})();
