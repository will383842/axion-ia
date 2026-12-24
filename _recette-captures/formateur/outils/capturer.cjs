// Capture et mesure chaque page × état × largeur. node capturer.cjs <adresses.json> <dossier> <mesures.json> [filtre]
const { chromium } = require("playwright");
const fs = require("node:fs");
const [, , fAdresses, dossier, fMesures, filtre] = process.argv;
const A = JSON.parse(fs.readFileSync(fAdresses, "utf8"));
const BASE = "http://localhost:3000";
const LARGEURS = { pc: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const btn = (p, nom) => p.locator("button:visible, a.p27-btn:visible").filter({ hasText: nom }).first();
const pause = (p, ms = 600) => p.waitForTimeout(ms);

const E = []; // [nom, chemin (ou fonction de la largeur), statut attendu, gestes, { formateur }]
const etat = (nom, chemin, statut = 200, gestes, plus = {}) => E.push({ nom, chemin, statut, gestes, ...plus });

// Mission par lien
etat("mission-01-normal", A.mission.normale);
etat("mission-02-refus-ouvert", A.mission.normale, 200, async (p) => { await btn(p, "Je ne suis pas disponible").click(); await p.locator("#mission-motif").fill("Déjà engagé ces jours-là."); await p.locator("fieldset button").first().click(); });
etat("mission-03-salarie-motif-demande", A.mission.salarie);
etat("mission-04-salarie-motif-ouvert", A.mission.salarie, 200, async (p) => { await btn(p, "Je refuse").click(); });
etat("mission-05-delai-depasse", A.mission.depassee, 200, async (p) => { await p.locator("#mission-message").fill("Je suis disponible sur ces dates."); });
etat("mission-06-deja-refusee", A.mission.refusee);
etat("mission-07-lien-expire", A.mission.expire);
etat("mission-08-lien-invalide", A.mission.invalide);
// Le clic réel (base locale) ne se fait qu'une fois : en PC il accepte, en mobile on relit l'état accepté.
etat("mission-09-acceptee", A.mission.accepter.pc, 200, async (p, l) => { if (l === "pc") { await btn(p, "J'accepte").click(); await pause(p, 3000); } });
// Formation
const F = { formateur: true };
etat("session-01-en-cours", A.session.enCours, 200, null, F);
etat("session-02-signature-stagiaire", A.session.enCours, 200, async (p) => { await btn(p, "Faire signer").click(); await p.waitForTimeout(400); }, F);
etat("session-03-contresignature", A.session.enCours, 200, async (p) => { await btn(p, "Contresigner cette demi-journée").click(); }, F);
etat("session-04-a-venir-mission-en-attente", A.session.aVenir, 200, null, F);
etat("session-05-a-distance-sans-participant", A.session.distance, 200, null, F);
etat("session-06-formation-d-un-autre", A.session.autrui, 404, null, F);
etat("session-07-sans-connexion", A.session.enCours);
// Accompagnement
etat("seance-01-complet-cartographie", A.seance.complet, 200, null, F);
for (const [k, t] of [["02-optimisations", "Optimisations"], ["03-plan", "Plan"], ["04-comptes-rendus", "Comptes-rendus"], ["05-journal", "Journal"]])
  etat(`seance-${k}`, A.seance.complet, 200, async (p) => { await p.locator("button:visible").filter({ hasText: new RegExp(`^${t}`) }).first().click(); }, F);
etat("seance-06-enregistre", A.seance.complet, 200, async (p) => { await btn(p, /^Enregistrer/).click(); await pause(p, 2500); }, F);
etat("seance-07-vide", A.seance.vide, 200, null, F);
etat("seance-08-seance-d-un-autre", A.seance.autrui, 404, null, F);
// Questionnaire
const Q = async (p, reponses) => {
  await btn(p, /Commencer|Reprendre/).click();
  for (let i = 0; i < 4; i += 1) {
    if (reponses) await p.locator("textarea:visible").fill(`Réponse fictive numéro ${i + 1}, pour la recette.`);
    await p.locator(".q-etape button").last().click();
    await pause(p, 200);
  }
};
etat("questionnaire-01-accueil", A.questionnaire.ouvert);
etat("questionnaire-02-question-vide", A.questionnaire.ouvert, 200, async (p) => { await btn(p, "Commencer").click(); });
etat("questionnaire-03-question-puces-remplie", A.questionnaire.ouvert, 200, async (p) => { await btn(p, "Commencer").click(); await p.locator(".q-etape button").last().click(); await p.locator('[role="group"] button').first().click(); await p.locator('[role="group"] button').nth(2).click(); await p.locator("textarea:visible").fill("Et un logiciel de comptabilité."); await pause(p, 1800); });
etat("questionnaire-04-relecture", A.questionnaire.ouvert, 200, (p) => Q(p, true));
etat("questionnaire-05-erreur-aucune-reponse", `${A.questionnaire.ouvert}?erreur=vide`);
etat("questionnaire-06-erreur-trop-d-envois", `${A.questionnaire.ouvert}?erreur=trop`);
etat("questionnaire-07-merci", (l) => A.questionnaire.envoi[l], 200, async (p) => { await Q(p, true); await btn(p, "Envoyer mes réponses").click(); await p.waitForURL(/envoye=1/); }, { unique: true });
etat("questionnaire-08-deja-envoye", A.questionnaire.deja);
etat("questionnaire-09-lien-invalide", A.questionnaire.invalide, 404);
etat("questionnaire-10-clos", A.questionnaire.clos, 404);
etat("questionnaire-11-sans-javascript", A.questionnaire.ouvert, 200, null, { sansJs: true });
// Rappels (« essai=1 » : l'action n'écrit jamais rien)
etat("rappels-01-normal", A.rappels.normal);
etat("rappels-02-arretes", `${A.rappels.normal}?essai=1`, 200, async (p) => { await p.locator("form button").first().click(); await p.waitForURL(/fait=1/); });
etat("rappels-03-erreur-panne", `${A.rappels.normal}?erreur=panne`);
etat("rappels-04-erreur-trop", `${A.rappels.normal}?erreur=trop`);
etat("rappels-05-lien-invalide", A.rappels.invalide, 404);
// Annuler
etat("annuler-01-visio", A.annuler.visio);
etat("annuler-02-telephone", A.annuler.telephone);
etat("annuler-03-sur-place", A.annuler.surPlace);
etat("annuler-04-annule", (l) => A.annuler.envoi[l], 200, async (p) => { await btn(p, "Oui, annuler").click(); await p.waitForURL(/fait=1|deja=1|echec=/); }, { unique: true });
etat("annuler-05-agenda-muet", A.annuler.muet, 200, async (p) => { await btn(p, "Oui, annuler").click(); await p.waitForURL(/echec=/); });
etat("annuler-06-deja-annule", A.annuler.dejaAnnule);
etat("annuler-07-lien-expire", A.annuler.expire);
etat("annuler-08-lien-invalide", A.annuler.invalide);
etat("annuler-09-mauvais-geste", A.annuler.mauvaisGeste);
etat("annuler-10-introuvable", A.annuler.introuvable);
etat("annuler-11-sans-lien", "/fr/appel/annuler", 404);
// Reporter
const creneau = async (p, minutes) => {
  const h = await p.locator('a[href*="debut="]').evaluateAll((l) => l.map((a) => a.getAttribute("href")));
  const lien = h.find((x) => new Date(new URL(x, "http://l").searchParams.get("debut")).getUTCMinutes() === minutes && Date.parse(new URL(x, "http://l").searchParams.get("debut")) > Date.now() + 4 * 86400000);
  if (!lien) throw new Error("aucun créneau affiché");
  await p.goto(BASE + lien);
};
etat("reporter-01-choisir", A.reporter.visio);
etat("reporter-02-confirmer", A.reporter.visio, 200, (p) => creneau(p, 0));
etat("reporter-03-deplace", (l) => A.reporter.envoi[l], 200, async (p) => { await creneau(p, 0); await btn(p, "Confirmer ce nouvel horaire").click(); await p.waitForURL(/fait=1|echec=/); }, { unique: true });
etat("reporter-04-creneau-pris", A.reporter.visio, 200, async (p) => { await creneau(p, 30); await btn(p, "Confirmer ce nouvel horaire").click(); await p.waitForURL(/echec=/); });
etat("reporter-05-calendrier-indisponible", A.reporter.sansCalendrier);
etat("reporter-06-sur-place", A.reporter.surPlace);
etat("reporter-07-deja-annule", A.reporter.dejaAnnule);
etat("reporter-08-lien-expire", A.reporter.expire);
etat("reporter-09-lien-invalide", A.reporter.invalide);
etat("reporter-10-mauvais-geste", A.reporter.mauvaisGeste);
etat("reporter-11-introuvable", A.reporter.introuvable);
etat("reporter-12-sans-lien", "/fr/appel/reporter", 404);

function mesurer() {
  const de = document.documentElement;
  const MOTS = { "Diagnostic IA": /diagnostic ia\b/i, garanti: /garanti/i, offert: /\boffert/i, Qualiopi: /qualiopi/i, "certifié": /certifi[ée]/i, "Axion-IA sans .com": /axion[- ]?ia(?!\.com| SAS)/i, Grenoble: /grenoble/i, ETI: /\bETI\b/, "grands groupes": /grands groupes/i, "interlocuteur unique": /interlocuteur unique|un seul interlocuteur/i, "boîte 53": /bo[iî]te 53/i, "prix public": /prix publics?|tarifs publics?/i, "vrais dossiers / cas": /vrais (dossiers|cas)/i, patron: /\bpatron/i, "start-up": /start-?up/i, "Tour France IA": /tour (de )?france ia/i, "nombre de personnes": /\b\d+\s+(personnes|collaborat|experts|formateurs|membres)/i, "date de création": /(depuis|cré[ée]+ en|fondée? en)\s+20\d\d/i };
  const zone = (sel) => [...document.querySelectorAll(sel)].map((e) => e.innerText).join("\n");
  const cadre = `${zone("body > header, header.p27-hd, [data-site-header]")}\n${zone("footer")}`;
  const texte = document.body.innerText;
  const mots = Object.entries(MOTS).flatMap(([nom, re]) => {
    const m = re.exec(texte);
    if (!m) return [];
    const ligne = texte.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, " ");
    return [{ mot: nom, extrait: ligne, cadre: re.test(cadre) }];
  });
  const vus = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== "hidden" && s.opacity !== "0" && e.offsetParent !== null && !/Aller au contenu/.test(e.textContent ?? ""); };
  const cibles = [...document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,summary")].filter(vus)
    // Lien au fil d'une phrase : exempté par WCAG 2.5.8.
    .filter((e) => !(e.tagName === "A" && getComputedStyle(e).display === "inline" && e.closest("p,li,dd") && e.closest("p,li,dd").innerText.trim().length > e.innerText.trim().length + 8))
    .map((e) => { const l = ["checkbox", "radio"].includes(e.type) ? e.closest("label") || e : e; const r = l.getBoundingClientRect(); return { l: Math.round(r.width), h: Math.round(r.height), quoi: `${e.tagName.toLowerCase()} « ${(e.innerText || e.getAttribute("aria-label") || e.placeholder || e.id || e.name || "").trim().replace(/\s+/g, " ").slice(0, 40)} »`, pied: !!e.closest("footer"), tete: !!e.closest("header") && !e.closest(".p27 .fv, .fd-hero") }; });
  const min = (x) => Math.min(x.l, x.h);
  cibles.sort((x, y) => min(x) - min(y));
  const larges = [...document.querySelectorAll("body *")].filter((e) => vus(e) && e.getBoundingClientRect().right > de.clientWidth + 1).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 60)}`);
  const coupes = [...document.querySelectorAll("main *, .p27 *")].filter((e) => vus(e) && e.children.length === 0 && e.scrollWidth > e.clientWidth + 2 && ["hidden", "clip"].includes(getComputedStyle(e).overflowX) && !["TEXTAREA", "INPUT"].includes(e.tagName)).slice(0, 4).map((e) => e.innerText?.slice(0, 50));
  const petits = [...new Set([...document.querySelectorAll(".p27 *, main *")].filter((e) => vus(e) && !e.closest("footer") && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => `${parseFloat(getComputedStyle(e).fontSize)}px « ${e.innerText.trim().slice(0, 30)} »`))].slice(0, 6);
  return {
    debordement: de.scrollWidth - de.clientWidth, larges, coupes, petits,
    h1: [...document.querySelectorAll("h1")].filter(vus).map((e) => e.innerText.replace(/\s+/g, " ")), h1Total: document.querySelectorAll("h1").length,
    imagesCassees: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute("src")).map((i) => i.src),
    plusPetite: cibles[0] ?? null, sous44: cibles.filter((x) => min(x) < 44 && !x.pied && !x.tete).slice(0, 12), sous24: cibles.filter((x) => min(x) < 24).length,
    refonte: !!document.querySelector('[data-refonte="2027"]'), page: document.querySelector("[data-page]")?.getAttribute("data-page") ?? null, robots: document.querySelector('meta[name="robots"]')?.content ?? null, titre: document.title, mots,
  };
}

(async () => {
  fs.mkdirSync(dossier, { recursive: true });
  const mesures = fs.existsSync(fMesures) ? JSON.parse(fs.readFileSync(fMesures, "utf8")) : {};
  const nav = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const e of E.filter((x) => !filtre || new RegExp(filtre).test(x.nom))) for (const [l, taille] of Object.entries(LARGEURS)) {
    const cle = `${e.nom}__${l}`;
    const ctx = await nav.newContext({ viewport: taille, locale: "fr-FR", timezoneId: "Europe/Paris", reducedMotion: "reduce", javaScriptEnabled: !e.sansJs, ...(l === "mobile" ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
    const externes = new Set();
    await ctx.route((u) => !["localhost"].includes(u.hostname), (r) => { externes.add(new URL(r.request().url()).hostname); return r.abort(); });
    if (e.formateur) await ctx.addCookies([{ name: "formateur_session", value: A.cookie, url: BASE, httpOnly: true, sameSite: "Lax" }]);
    const p = await ctx.newPage();
    const console_ = [];
    p.on("console", (m) => m.type() === "error" && console_.push(m.text().slice(0, 300)));
    p.on("pageerror", (x) => console_.push(`exception : ${x.message.slice(0, 300)}`));
    const reponsesKo = [];
    p.on("response", (r) => r.status() >= 400 && reponsesKo.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname.replace(/[A-Za-z0-9_-]{43,}(\.[A-Za-z0-9_-]+)?/g, "<jeton>")}`));
    const m = { nom: e.nom, largeur: l, attendu: e.statut };
    try {
      const chemin = typeof e.chemin === "function" ? e.chemin(l) : e.chemin;
      const r = await p.goto(BASE + chemin, { waitUntil: "load" });
      m.http = r.status();
      await p.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      if (!e.sansJs) {
        const refus = p.locator('[data-consent="declined"]');
        m.bandeau = await refus.waitFor({ state: "visible", timeout: 1500 }).then(() => true, () => false);
        if (m.bandeau) { await refus.click(); await pause(p, 300); }
      }
      if (e.gestes) { await e.gestes(p, l); await pause(p); }
      {
        // Sans JavaScript, les minuteries de la page ne tournent pas : on mesure sans défiler.
        if (!e.sansJs) await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); });
        await pause(p, 300);
        Object.assign(m, await p.evaluate(mesurer));
      }
      m.url = new URL(p.url()).pathname.replace(/[A-Za-z0-9_-]{60,}(\.[A-Za-z0-9_-]+)?/, "<jeton>");
    } catch (x) { m.echec = String(x.message).slice(0, 400); }
    m.console = console_; m.reponsesKo = reponsesKo; m.externesBloques = [...externes];
    m.fichier = `${cle}.jpg`;
    await p.screenshot({ path: `${dossier}/${m.fichier}`, fullPage: true, type: "jpeg", quality: 70 }).catch((x) => (m.echec = `${m.echec ?? ""} capture : ${x.message}`));
    mesures[cle] = m;
    fs.writeFileSync(fMesures, JSON.stringify(mesures, null, 1));
    console.log(cle, m.http, m.echec ? `ÉCHEC ${m.echec.split("\n")[0]}` : `déb ${m.debordement} h1 ${m.h1Total} min ${m.plusPetite && Math.min(m.plusPetite.l, m.plusPetite.h)} err ${console_.length}`);
    await ctx.close();
  }
  await nav.close();
})();
