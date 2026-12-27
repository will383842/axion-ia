// R15 : un seul lien visible « Aller au contenu » par page, et Entrée mène au contenu. node evitement.cjs <port>
const { chromium } = require("playwright"); const fs = require("node:fs"); const T = process.env.DONNEES;
const A = JSON.parse(fs.readFileSync(`${T}/adresses.json`)), V = JSON.parse(fs.readFileSync(`${T}/voisines.json`));
const B = `http://localhost:${process.argv[2]}`;
(async () => { const n = await chromium.launch();
  for (const l of [390, 1440]) await Promise.all([["/fr"], ["/fr/journee-ia"], ["/fr/audit"], ["/fr/contact"], ["/fr/blog"], ["/fr/equipe"], ["/fr/audit/par-ville/lyon"], ["/fr/verifier-attestation/" + "x".repeat(20)], ["/fr/espace-ressources/connexion"], ["/fr/espace-ressources", "ressources_session", V.sessions.formateur], ["/fr/mes-ressources", V.sessions.nomConnecte, V.sessions.connecte], ["/fr/portail/demander-acces"], ["/fr/portail/mon-espace", "portail_session", A.cookies.riche], ["/fr/portail/mon-espace/documents", "portail_session", A.cookies.riche]].map(async ([u, nom, val]) => {
    const c = await n.newContext({ viewport: { width: l, height: 900 }, locale: "fr-FR", reducedMotion: "reduce" }); await c.route((x) => x.hostname !== "localhost", (r) => r.abort());
    if (nom) await c.addCookies([{ name: nom, value: val, url: B }]); const p = await c.newPage(); const r = await p.goto(B + u, { waitUntil: "load" }); await p.waitForTimeout(900);
    const liens = await p.evaluate(() => [...document.querySelectorAll("a")].filter((a) => a.textContent.trim() === "Aller au contenu" && getComputedStyle(a).display !== "none").length);
    await p.keyboard.press("Tab"); await p.waitForTimeout(150);
    const f = await p.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(), s = getComputedStyle(a); return [a.textContent.trim().slice(0, 20), a.getAttribute("href"), Math.round(r.width) + "x" + Math.round(r.height), "marge " + s.paddingLeft, r.top >= 0 && r.left >= 0]; });
    await p.keyboard.press("Enter"); await p.waitForTimeout(400); const cible = f[1]?.slice(1); await p.keyboard.press("Tab");
    const ap = await p.evaluate((id) => { const c = document.getElementById(id), a = document.activeElement; return { hash: location.hash, dansLaCible: !!c && (c.contains(a) || !!(c.compareDocumentPosition(a) & 4)), suivant: (a.textContent.trim() || a.getAttribute("aria-label") || a.tagName).slice(0, 30), haut: c && Math.round(c.getBoundingClientRect().top) }; }, cible);
    console.log(l, u.slice(0, 40), new URL(p.url()).pathname.slice(0, 40), r.status(), "liens", liens, JSON.stringify(f), JSON.stringify(ap)); await c.close(); }));
  await n.close(); })();
