// Capture et mesure chaque écran du portail 2027. node capturer.cjs <adresses.json> <dossier images> <mesures.json> [filtre] [largeur]
// RECETTE_PORT : port du serveur (3000 : stockage coupé ; 3001 : stockage simulé et file ouverte, états `serveur: 2`).
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const [, , fAdresses, dossier, fMesures, filtre, seule] = process.argv;
const A = JSON.parse(fs.readFileSync(fAdresses, "utf8"));
const PORT = process.env.RECETTE_PORT ?? "3000";
const BASE = `http://localhost:${PORT}`;
const AXE = fs.readFileSync(process.env.AXE_JS, "utf8");
const V = JSON.parse(fs.readFileSync(process.env.VOISINES, "utf8"));
const TAILLES = { 320: { width: 320, height: 640 }, 390: { width: 390, height: 844 }, 768: { width: 768, height: 1024 }, 1440: { width: 1440, height: 900 } };
// Contrastes et envois définitifs : seulement aux deux largeurs de référence.
const REFERENCE = ["320", "390", "768", "1440"];
const EQ = JSON.parse(fs.readFileSync(process.env.EQUIPE, "utf8"));
const ouvrirE = async (p) => { if (!(await p.locator("canvas:visible").count())) await btn(p, /^Signer$/).click(); };
const btn = (p, nom) => p.locator("button:visible").filter({ hasText: nom }).first();
const pause = (p, ms = 500) => p.waitForTimeout(ms);
const alerte = (p) =>
  p
    .locator('main [role="alert"]:visible, .esp [role="alert"]:visible')
    .first()
    .waitFor({ timeout: 8000 });
const texte = (p, t) => p.getByText(t).first().waitFor({ timeout: 15000 });
const E = [];
const etat = (route, nom, chemin, gestes, plus = {}) =>
  E.push({ route, nom, chemin, gestes, http: 200, ...plus });
const C = A.cookies;
const ME = "/fr/portail/mon-espace";
const signer = async (p) => {
  await btn(p, /case à cocher|sans tracer|clavier|confirm/i)
    .click()
    .catch(() => {});
};
const tracer = async (p) => {
  const c = p.locator("canvas").first();
  // Au centre : tout en haut, l'en-tête public collant couvrirait le cadre sur un petit écran.
  await c.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const b = await c.boundingBox();
  await p.mouse.move(b.x + 30, b.y + b.height / 2);
  await p.mouse.down();
  for (let i = 1; i <= 12; i += 1)
    await p.mouse.move(b.x + 30 + i * 14, b.y + b.height / 2 + (i % 2 ? -22 : 22));
  await p.mouse.up();
};

// Accès par lien (route sans page : on capture la page d'arrivée)
etat("acces-token", "lien-valide", A.acces.valide);
etat("acces-token", "lien-invalide", A.acces.invalide);
etat("acces-token", "lien-expire", A.acces.expire);
etat("acces-token", "lien-revoque", A.acces.revoque);
etat("acces-invalide", "normal", "/fr/portail/acces-invalide");
etat("demander-acces", "vide", "/fr/portail/demander-acces");
etat(
  "demander-acces",
  "erreur-adresse-invalide",
  "/fr/portail/demander-acces",
  async (p) => {
    await p.locator("#portail-email").fill("adresse-incomplete");
    await p.locator("form button").last().click();
  },
  { bulle: "#portail-email" },
);
etat("demander-acces", "succes", "/fr/portail/demander-acces", async (p) => {
  await p.locator("#portail-email").fill("inconnu@example.test");
  await btn(p, "Recevoir").click();
  await texte(p, "Demande enregistrée");
});
// Émargement
etat("emarger", "a-signer", A.emarger.ouvert);
etat("emarger", "cadre-trace", A.emarger.ouvert, async (p) => {
  await ouvrirE(p);
});
etat("emarger", "trace-dessine", A.emarger.ouvert, async (p) => {
  await ouvrirE(p);
  await tracer(p);
});
etat("emarger", "confirmation-vide", A.emarger.ouvert, async (p) => {
  await ouvrirE(p);
  await signer(p);
  await texte(p, "Saisissez vos prénom et nom");
});
etat("emarger", "erreur-nom-different", A.emarger.ouvert, async (p) => {
  await ouvrirE(p);
  await signer(p);
  await p.locator('.reprise input[type="checkbox"]').check();
  await p.locator('.reprise input[type="text"]').fill("Une Autre Personne");
  await btn(p, "Valider ma signature").click();
  await alerte(p);
});
etat(
  "emarger",
  "succes-une-signee",
  (l) => A.emarger.envoi[l],
  async (p) => {
    await ouvrirE(p);
    await signer(p);
    await p.locator('.reprise input[type="checkbox"]').check();
    await p.locator('.reprise input[type="text"]').fill("Alix Durand-Essai");
    await btn(p, "Valider ma signature").click();
    await p.getByText(/^Signée?$/).first().waitFor({ timeout: 15000 });
  },
);
etat(
  "emarger",
  "succes-trace",
  (l) => A.emarger.trace[l],
  async (p) => {
    await ouvrirE(p);
    await tracer(p);
    for (const c of await p.locator('.reprise input[type="checkbox"]').all()) await c.check();
    await btn(p, "Valider ma signature").click();
    await p.getByText(/^Signée?$/).first().waitFor({ timeout: 15000 });
  },
  { serveur: 2 },
);
etat("emarger", "deja-tout-signe", A.emarger.signe);
etat("emarger", "demi-journees-closes", A.emarger.clos);
etat("emarger", "lien-expire", A.emarger.expire);
etat("emarger", "lien-desactive", A.emarger.revoque);
etat("emarger", "lien-invalide", A.emarger.invalide);
etat("emarger", "lien-sans-inscription", A.emarger.sansInscription);
// Présence
etat("presence", "question", A.presence.ouvert);
etat(
  "presence",
  "succes-oui",
  (l) => A.presence.envoi[l],
  async (p) => {
    await btn(p, "Je serai").click();
    await texte(p, "vous serez présent");
  },
);
etat("presence", "deja-repondu-non", A.presence.non);
etat("presence", "erreur-trop-de-tentatives", `${A.presence.ouvert}?e=trop_de_tentatives`);
etat("presence", "formation-commencee", A.presence.commencee);
etat("presence", "inscription-sortie", A.presence.sortie);
etat("presence", "lien-invalide", A.presence.invalide);
etat("presence", "lien-expire", A.presence.expire);
// Enquête entreprise
const note = (p) => p.locator('input[name="note"]').nth(3).check({ force: true });
etat("enquete", "vide", A.enquete.ouvert);
etat("enquete", "remplie", A.enquete.ouvert, async (p) => {
  await note(p);
  await p.locator("textarea").fill("Les équipes préparent leurs relances plus vite.");
});
etat(
  "enquete",
  "erreur-deja-repondu-ailleurs",
  (l) => A.enquete.concurrence[l],
  async (p) => {
    const q = await p.context().newPage();
    await q.goto(p.url());
    await q.waitForLoadState("networkidle");
    await note(q);
    await btn(q, "Envoyer").click();
    await texte(q, "Merci !");
    await q.close();
    await note(p);
    await btn(p, "Envoyer").click();
    await alerte(p);
  },
);
etat(
  "enquete",
  "succes",
  (l) => A.enquete.envoi[l],
  async (p) => {
    await note(p);
    await btn(p, "Envoyer").click();
    await texte(p, "Merci !");
  },
);
etat("enquete", "deja-repondu", A.enquete.deja);
etat("enquete", "lien-invalide", A.enquete.invalide, null, { http: 404 });
// Signature
const accord = async (p) => {
  await signer(p);
  for (const c of await p.locator('.reprise input[type="checkbox"]').all()) await c.check();
};
etat("signer", "devis-vide", A.signer.ouvert);
etat("signer", "devis-trace-dessine", A.signer.ouvert, async (p) => {
  for (const c of await p.locator('.reprise input[type="checkbox"]').all()) await c.check();
  await tracer(p);
});
etat("signer", "devis-erreur-stockage", A.signer.ouvert, async (p) => {
  for (const c of await p.locator('.reprise input[type="checkbox"]').all()) await c.check();
  await tracer(p);
  await btn(p, /^Signer le devis/).click();
  await alerte(p);
});
etat(
  "signer",
  "devis-succes",
  (l) => A.signer.envoi[l],
  async (p) => {
    await accord(p);
    await btn(p, /^Signer le devis/).click();
    await texte(p, "Votre signature est enregistrée");
  },
);
etat("signer", "devis-a-formules-vide", A.signer.formules);
etat("signer", "devis-a-formules-choisi", A.signer.formules, async (p) => {
  await p.locator('input[name="maintenance"]').first().check();
  await p.locator('input[name="periode"]').first().check();
  await texte(p, "Récapitulatif de ce que vous signez");
});
etat(
  "signer",
  "devis-a-formules-erreur-code",
  (l) => A.signer.formulesCode[l],
  async (p) => {
    await p.locator('input[name="maintenance"]').last().check();
    await texte(p, "Récapitulatif de ce que vous signez");
    await btn(p, "Recevoir mon code").click();
    await alerte(p);
  },
);
etat(
  "signer",
  "devis-a-formules-code-second-clic",
  (l) => A.signer.formulesDeux[l],
  async (p) => {
    await p.locator('input[name="maintenance"]').last().check();
    await texte(p, "Récapitulatif de ce que vous signez");
    await btn(p, "Recevoir mon code").click();
    await alerte(p);
    await pause(p, 1500);
    await btn(p, /code/i).click();
    await pause(p, 2500);
  },
);
etat(
  "signer",
  "devis-succes-trace",
  (l) => A.signer.trace[l],
  async (p) => {
    for (const c of await p.locator('.reprise input[type="checkbox"]').all()) await c.check();
    await tracer(p);
    await btn(p, /^Signer le devis/).click();
    await texte(p, "Votre signature est enregistrée");
  },
  { serveur: 2 },
);
// Le code part normalement par e-mail : ici aucun e-mail ne part, on pose un code connu dans la base LOCALE.
const codeConnu = () => {
  const { execFileSync } = require("node:child_process");
  const { createHmac } = require("node:crypto");
  const sql = (q) =>
    execFileSync("psql", [process.env.DATABASE_URL, "-Atc", q], { encoding: "utf8" });
  for (const id of sql(
    "select id from document_signature_codes where invalide_at is null and utilise_at is null",
  )
    .split("\n")
    .filter(Boolean)) {
    const h = createHmac("sha256", process.env.AUTH_SECRET)
      .update(`signature-code:${id}:123456`)
      .digest("hex");
    sql(`update document_signature_codes set code_hash='${h}' where id='${id}'`);
  }
};
const remplirFormules = async (p) => {
  await p.locator('input[name="maintenance"]').last().check();
  await texte(p, "Récapitulatif de ce que vous signez");
  await btn(p, "Recevoir mon code").click();
  await texte(p, /Code envoyé à/);
};
etat(
  "signer",
  "devis-a-formules-succes",
  (l) => A.signer.formulesSigne[l],
  async (p) => {
    await remplirFormules(p);
    codeConnu();
    await p.locator("#code-signature").fill("123456");
    await p.locator("#declaration-nom").fill("Dominique Exemple");
    await p.locator("#declaration-fonction").fill("Gérance");
    for (const c of await p.locator('.reprise input[type="checkbox"]').all())
      if (await c.isEnabled()) await c.check();
    await tracer(p);
    const [l] = [p.viewportSize().width];
    await photo(p, `signer-devis-a-formules-code-envoye-${l}.jpg`);
    await btn(p, /^Signer le devis/).click();
    await texte(p, "Votre signature est enregistrée");
  },
  { serveur: 2 },
);
etat("signer", "convention-vide", A.signer.convention);
for (const [k, nom] of [
  ["dejaSigne", "deja-signe"],
  ["annulee", "piece-annulee"],
  ["accepte", "devis-deja-accepte"],
  ["brouillon", "devis-non-emis"],
  ["sansPhoto", "devis-illisible"],
  ["refuse", "devis-refuse"],
  ["devisExpire", "devis-expire"],
  ["formulesPerimees", "devis-a-formules-perime"],
  ["expire", "lien-expire"],
  ["revoque", "lien-desactive"],
  ["invalide", "lien-invalide"],
])
  etat("signer", nom, A.signer[k]);
// Espace stagiaire
etat("mon-espace", "a-jour", ME, null, { cookie: C.vide });
etat("mon-espace", "a-jour-avec-formation", ME, null, { cookie: C.riche });
etat("mon-espace", "sans-connexion", ME);
etat("mon-espace", "acces-expire", ME, null, { cookie: C.expire });
etat("mon-espace", "positionnement-vide", ME, null, { cookie: C.positionnement });
etat(
  "mon-espace",
  "positionnement-erreur",
  ME,
  async (p) => {
    await btn(p, "Envoyer mes réponses").click();
  },
  { cookie: C.positionnement, bulle: 'input[name="pos-besoin-adaptation"]' },
);
etat(
  "mon-espace",
  "positionnement-succes",
  ME,
  async (p) => {
    await p.locator("#pos-fonction").fill("Assistanat");
    await p.locator('input[value="non"]').check();
    await btn(p, "Envoyer mes réponses").click();
    await texte(p, "Vos réponses nous permettent");
  },
  { cookie: (l) => C[`envoiPositionnement${l}`] },
);
etat(
  "mon-espace",
  "adaptation-ouverte",
  ME,
  async (p) => {
    await p.locator('input[value="oui"]').check();
    await pause(p, 1200);
  },
  { cookie: C.adaptation },
);
etat(
  "mon-espace",
  "adaptation-erreur",
  ME,
  async (p) => {
    await p.locator('input[value="oui"]').check();
    await pause(p, 1200);
    await p
      .locator("form")
      .first()
      .evaluate((f) => {
        f.noValidate = true;
      });
    await btn(p, "Envoyer mes réponses").click();
    await alerte(p);
  },
  { cookie: C.adaptation },
);
etat("mon-espace", "avis-a-chaud-vide", ME, null, { cookie: C.chaud });
etat(
  "mon-espace",
  "avis-a-chaud-erreur",
  ME,
  async (p) => {
    await btn(p, "Envoyer mon évaluation").click();
    await alerte(p);
  },
  { cookie: C.chaud },
);
etat(
  "mon-espace",
  "avis-a-chaud-succes",
  ME,
  async (p) => {
    await p.getByRole("button", { name: "Satisfaction globale : 4 sur 5" }).click();
    await btn(p, "Envoyer mon évaluation").click();
    await texte(p, "bien été enregistré");
  },
  { cookie: (l) => C[`envoiChaud${l}`] },
);
etat("mon-espace", "deux-a-faire", ME, null, { cookie: (l) => C[`deux${l}`] });
etat(
  "mon-espace",
  "deux-a-faire-un-envoye",
  ME,
  async (p) => {
    await p.getByRole("button", { name: "Satisfaction globale : 4 sur 5" }).click();
    await btn(p, "Envoyer mon évaluation").click();
    await texte(p, "bien été enregistré");
  },
  { cookie: (l) => C[`deux${l}`] },
);
etat("mon-espace", "avis-a-chaud-v1", ME, null, { cookie: C.chaudV1 });
etat("mon-espace", "avis-a-froid-vide", ME, null, { cookie: C.froid });
etat("formations", "liste", `${ME}/formations`, null, { cookie: C.riche });
etat("formations", "vide", `${ME}/formations`, null, { cookie: C.vide });
etat("documents", "liste", `${ME}/documents`, null, { cookie: C.riche });
etat("documents", "vide", `${ME}/documents`, null, { cookie: C.vide });
etat("supports", "liste", `${ME}/supports`, null, { cookie: C.riche });
etat("supports", "vide", `${ME}/supports`, null, { cookie: C.vide });
etat("mon-compte", "normal", `${ME}/mon-compte`, null, { cookie: C.riche });
const ouvrir = (p) => p.locator(".formu button").first().click();
etat("mon-compte", "adaptation-ouverte", `${ME}/mon-compte`, ouvrir, { cookie: C.riche });
etat(
  "mon-compte",
  "adaptation-erreur",
  `${ME}/mon-compte`,
  async (p) => {
    await ouvrir(p);
    await p.locator("#besoin-adaptation").fill("Des supports agrandis.");
    await p.locator("#besoin-adaptation").evaluate((e) => {
      e.form.noValidate = true;
      e.form.requestSubmit();
    });
    await alerte(p);
  },
  { cookie: C.riche },
);
etat(
  "mon-compte",
  "adaptation-succes",
  `${ME}/mon-compte`,
  async (p) => {
    await ouvrir(p);
    await p.locator('input[name="nature-du-besoin"]').first().check();
    await p.locator("#besoin-adaptation").fill("Des supports agrandis.");
    await p.locator("#besoin-adaptation").evaluate((e) => e.form.requestSubmit());
    await texte(p, "bien été pris en compte");
  },
  { cookie: (l) => C[`compte${l}`] },
);
etat("mon-compte", "adaptation-deja-declaree", `${ME}/mon-compte`, null, { cookie: C.declare });
etat(
  "mon-compte",
  "donnees-demandees",
  `${ME}/mon-compte`,
  async (p) => {
    p.on("dialog", (d) => d.accept());
    await btn(p, "Demander l’accès").click();
    await texte(p, "demande d'accès");
    await btn(p, "Demander la suppression").click();
    await texte(p, "demande de suppression");
  },
  { cookie: (l) => C[`compte${l}`] },
);
// ── Pages voisines ──
const RS = { cookie: V.sessions.formateur, nomCookie: "ressources_session" };
etat("ressources", "documents", "/fr/espace-ressources", null, RS);
etat("ressources", "documents-vide", "/fr/espace-ressources", null, {
  ...RS,
  cookie: V.sessions.vide,
});
etat("ressources", "connexion", "/fr/espace-ressources/connexion");
etat("ressources", "connexion-lien-refuse", "/fr/espace-ressources/connexion?erreur=lien_invalide");
etat("ressources", "connexion-envoyee", "/fr/espace-ressources/connexion", async (p) => {
  await p.locator('.esp input[type="email"]').first().fill("inconnu@example.test");
  await p.locator(".esp form button").last().click();
  await pause(p, 2500);
});
const CO = { cookie: V.sessions.connecte, nomCookie: V.sessions.nomConnecte };
etat("mes-ressources", "connecte", "/fr/mes-ressources", null, CO);
etat("mes-ressources", "sans-connexion", "/fr/mes-ressources");
if (process.env.RESSOURCES_VIDES) etat("mes-ressources", "vide", "/fr/mes-ressources", null, CO);
etat("ressources", "connexion-vide-envoyee", "/fr/espace-ressources/connexion", async (p) => { await p.locator(".esp form button").last().click(); await pause(p, 600); }, { bulle: "#email" });
etat("ressources", "connexion-adresse-mal-ecrite", "/fr/espace-ressources/connexion", async (p) => { await p.locator("#email").fill("adresse-incomplete"); await p.locator(".esp form button").last().click(); await pause(p, 600); }, { bulle: "#email" });
etat("demander-acces", "envoi-sans-adresse", "/fr/portail/demander-acces", async (p) => { await btn(p, "Recevoir").click(); await pause(p, 600); }, { bulle: "#portail-email" });
etat("enquete", "note-manquante", A.enquete.ouvert, async (p) => { await p.locator("textarea").first().fill("Sans note."); await btn(p, "Envoyer").click({ force: true, timeout: 3000 }).catch(() => {}); await pause(p, 600); });
for (const s of ["audit", "formations", "implementation", "sites-web-augmentes", "un-a-un"]) for (const v of ["lyon", "saint-james", "saint-pantaleon-de-larche"]) etat("ville", `${s}-${v}`, `/fr/${s}/par-ville/${v}`);
for (const [k, x] of Object.entries(EQ)) { etat("equipe", `apercu-valide-${k}`, x.long); }
etat("equipe", "apercu-invalide", EQ.elle.invalide, null, { http: 404 }); etat("equipe", "apercu-expire", EQ.elle.expire, null, { http: 404 }); etat("equipe", "apercu-chemin-direct-sans-jeton", `/fr/equipe/${EQ.elle.slug}/apercu`, null, { http: 404 });
for (const [k, u] of Object.entries(V.verifier))
  etat("verifier", k, u, null, k === "introuvable" ? { http: 404 } : {});
const Q = V.questionnaire;
const reponse = (p) => p.locator("section textarea:visible").first();
etat("questionnaire", "accueil", Q.ouvert);
etat("questionnaire", "question", Q.ouvert, async (p) => {
  await btn(p, "Commencer").click();
});
const jusquaRelecture = async (p) => {
  await btn(p, "Commencer").click();
  for (let i = 0; i < 5; i += 1) {
    if (i !== 3) await reponse(p).fill("Une réponse courte, pour la recette.");
    await btn(p, i === 4 ? "Relire" : "Suivant").click();
    await pause(p, 150);
  }
};
etat("questionnaire", "relecture", Q.ouvert, jusquaRelecture);
etat("questionnaire", "hors-ligne", Q.ouvert, async (p) => {
  await jusquaRelecture(p);
  await p.context().setOffline(true);
  await btn(p, "Envoyer mes réponses").click();
  await texte(p, "Pas de connexion");
});
etat("questionnaire", "reprise", Q.ouvert, async (p) => {
  await btn(p, "Commencer").click();
  await reponse(p).fill("Une réponse.");
  await p.reload();
  await texte(p, "Vous en étiez");
});
etat("questionnaire", "erreur-vide", `${Q.ouvert}?erreur=vide`);
etat(
  "questionnaire",
  "merci",
  (l) => Q.envoi[l],
  async (p) => {
    await jusquaRelecture(p);
    await btn(p, "Envoyer mes réponses").click();
    await texte(p, "c'est reçu");
  },
);
etat("questionnaire", "deja-envoye", Q.deja);
etat("questionnaire", "invalide", Q.invalide, null, { http: 404 });
for (const [k, u] of Object.entries(V.rappels)) etat("rappels", k, u);

if (process.env.SUPPORTS_ETEINTS)
  etat("supports", "rubrique-eteinte", `${ME}/supports`, null, { cookie: C.riche, http: 404 });

function mesurer() {
  const de = document.documentElement;
  const vu = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return (
      r.width > 2 &&
      r.height > 2 &&
      s.visibility !== "hidden" &&
      s.display !== "none" &&
      s.opacity !== "0"
    );
  };
  const MOTS = {
    "Diagnostic IA": /diagnostic\s+ia\b/gi,
    garanti: /garanti/gi,
    offert: /\boffert/gi,
    Qualiopi: /qualiopi/gi,
    certifié: /certifi[ée]/gi,
    "tiret long": /—/g,
    émoji: /(?![©®™\d#*])[\p{Extended_Pictographic}\u2605\u2606]/gu,
  };
  const zone = document.querySelector("#contenu") ?? document.querySelector("main");
  const t =
    document.body.innerText +
    "\n" +
    [...document.querySelectorAll("input,textarea")]
      .filter(vu)
      .map((e) => e.placeholder)
      .join("\n");
  const cadre = zone
    ? zone.innerText +
      "\n" +
      [...zone.querySelectorAll("input,textarea")].map((e) => e.placeholder).join("\n")
    : "";
  const cache = zone ? zone.textContent : "";
  const cherche = (x) =>
    Object.entries(MOTS).flatMap(([mot, re]) => {
      const m = [...x.matchAll(re)];
      return m.length
        ? [
            {
              mot,
              n: m.length,
              extraits: [
                ...new Set(
                  m.map((k) =>
                    x
                      .slice(Math.max(0, k.index - 35), k.index + 30)
                      .replace(/\s+/g, " ")
                      .trim(),
                  ),
                ),
              ].slice(0, 4),
            },
          ]
        : [];
    });
  const mots = cherche(t);
  const cibles = [
    ...(zone ?? document.body).querySelectorAll(
      "a[href],button,input:not([type=hidden]),select,textarea,summary",
    ),
  ]
    .filter(vu)
    .filter(
      (e) =>
        !(
          e.tagName === "A" &&
          getComputedStyle(e).display === "inline" &&
          e.closest("p,li,dd") &&
          e.closest("p,li,dd").innerText.trim().length > e.innerText.trim().length + 8
        ),
    )
    .map((e) => {
      const l = ["checkbox", "radio"].includes(e.type) ? e.closest("label") || e : e;
      const r = l.getBoundingClientRect();
      return {
        h: Math.round(r.height),
        l: Math.round(r.width),
        quoi: `${e.tagName.toLowerCase()} « ${(e.innerText || e.getAttribute("aria-label") || e.id || e.name || "").trim().replace(/\s+/g, " ").slice(0, 45)} »`,
      };
    })
    .filter((x) => x.h < 44 || x.l < 44);
  const zoneChrome = [
    ...document.querySelectorAll(".esp .hd a, .esp .hd button, .esp .ft a, .esp .tabs-m a"),
  ]
    .filter(vu)
    .map((e) => {
      const b = e.getBoundingClientRect();
      return {
        h: Math.round(b.height),
        l: Math.round(b.width),
        quoi: (e.innerText || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " "),
      };
    })
    .filter((x) => x.h < 44 || x.l < 44);
  const petits = [
    ...new Set(
      [...(zone ?? document.body).querySelectorAll("*")]
        .filter(
          (e) =>
            vu(e) &&
            [...e.childNodes].some((k) => k.nodeType === 3 && k.textContent.trim()) &&
            parseFloat(getComputedStyle(e).fontSize) < 12.9,
        )
        .map(
          (e) =>
            `${parseFloat(getComputedStyle(e).fontSize)}px « ${(e.innerText ?? e.textContent).trim().slice(0, 40)} »`,
        ),
    ),
  ].slice(0, 6);
  const polices = [
    ...new Set(
      [...(zone ?? document.body).querySelectorAll("h1,h2,p,button")]
        .filter(vu)
        .map((e) => getComputedStyle(e).fontFamily.split(",")[0].replace(/["']/g, "")),
    ),
  ];
  const boutons = [...(zone ?? document.body).querySelectorAll("button,.btn")]
    .filter(vu)
    .slice(0, 6)
    .map((e) => {
      const s = getComputedStyle(e);
      return `${e.innerText.trim().slice(0, 25)} fond ${s.backgroundColor} rayon ${s.borderRadius}`;
    });
  const lignes = [];
  for (const t of document.querySelectorAll("h1,h2,h3,h4,p,li,a,button,dt,dd,summary")) {
    if (!vu(t)) continue;
    const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); let k; let av = null;
    while ((k = w.nextNode())) for (let i = 0; i < k.data.length; i += 1) {
      const c = k.data[i]; if (/\s/.test(c)) continue;
      const g = document.createRange(); g.setStart(k, i); g.setEnd(k, i + 1); const b = g.getBoundingClientRect(); if (!b.width) continue;
      if (/[:;?!»%€]/.test(c) && av && b.top > av.bottom - 2) lignes.push(`${t.tagName} « ${t.innerText.replace(/\s+/g, " ").slice(0, 80)} » : ${c}`);
      av = b;
    }
  }
  const coupes = [...document.querySelectorAll("body *")].filter((e) => vu(e) && e.childNodes.length && [...e.childNodes].some((k) => k.nodeType === 3 && k.data.trim()) && /hidden|clip/.test(getComputedStyle(e).overflowX + getComputedStyle(e).overflowY) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3) && !/sr-only|vh/.test(e.className)).slice(0, 5).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)} « ${e.innerText.slice(0, 40)} »`);
  const alertes = [...document.querySelectorAll('[role="alert"],[aria-invalid="true"]')].filter(vu).map((e) => ({ t: e.tagName + (e.id ? "#" + e.id : ""), txt: (e.innerText || "").slice(0, 120), invalide: e.getAttribute("aria-invalid"), decrit: e.getAttribute("aria-describedby"), relie: e.id ? [...document.querySelectorAll("[aria-describedby],[aria-errormessage]")].some((x) => `${x.getAttribute("aria-describedby")} ${x.getAttribute("aria-errormessage")}`.split(" ").includes(e.id)) : false }));
  return {
    ponctuationSeule: [...new Set(lignes)].slice(0, 8), coupes, alertes, robots: [...document.querySelectorAll('meta[name="robots"]')].map((e) => e.content),
    cookiesVus: [...document.querySelectorAll("#cookie-consent-banner")].some(vu), entetePublic: [...document.querySelectorAll('[data-chrome="entete-public"]')].some(vu),
    debordement: de.scrollWidth - de.clientWidth,
    larges: [...document.querySelectorAll("body *")]
      .filter((e) => vu(e) && e.getBoundingClientRect().right > de.clientWidth + 1)
      .slice(0, 4)
      .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 50)}`),
    h1: document.querySelectorAll("h1").length,
    h1Textes: [...document.querySelectorAll("h1")].map(
      (e) => `${e.innerText.replace(/\s+/g, " ")}${vu(e) ? "" : " (caché)"}`,
    ),
    mots,
    motsCaches: cherche(cache).filter((x) => !cherche(cadre).some((y) => y.mot === x.mot)),
    v2027: !!document.querySelector(".esp"),
    titre: document.title,
    sous44: cibles,
    sous44Chassis: zoneChrome,
    accents: [
      ...new Set(
        [...document.querySelectorAll(".esp input[type=checkbox],.esp input[type=radio]")]
          .filter(vu)
          .map((e) => getComputedStyle(e).accentColor),
      ),
    ],
    phrases: [...document.querySelectorAll(".af-avant,.af-suite,.af-fini,.manque")]
      .filter(vu)
      .map((e) => e.innerText),
    petits,
    polices,
    boutons,
    hauteur: de.scrollHeight,
    imagesCassees: [...document.images]
      .filter((i) => i.complete && i.naturalWidth === 0 && vu(i))
      .map((i) => i.src),
  };
}

const clavier = async (p) => {
  const pas = []; let n = 0;
  await p.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); });
  for (let i = 0; i < 45; i += 1) {
    await p.keyboard.press("Tab");
    const x = await p.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body || e.dataset.vuFocus) return null; e.dataset.vuFocus = "1";
      const c = [e, e.closest("label"), e.parentElement].filter(Boolean);
      const ok = c.some((k) => { const s = getComputedStyle(k); return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1) || (k === e && s.boxShadow !== "none" && /rgb|color/.test(s.boxShadow)); });
      const b = e.getBoundingClientRect(); const t = c[1] ?? e; const bb = t.getBoundingClientRect();
      const d = document.elementFromPoint(bb.x + Math.min(bb.width / 2, 200), bb.y + bb.height / 2);
      const couvert = !(d && (t.contains(d) || d.contains(t)));
      return ok && !couvert ? "" : `${ok ? "" : "SANS CONTOUR "}${couvert ? "COUVERT " : ""}${e.tagName} « ${(e.ariaLabel || e.innerText || e.name || "").trim().slice(0, 40)} » ${Math.round(b.y)}`;
    });
    if (x === null) break; n += 1; if (x) pas.push(x);
  }
  return { n, fautes: pas };
};

const photo = async (p, fichier) => {
  await p.evaluate(() => scrollTo(0, 0));
  await pause(p, 200);
  const png = await p.screenshot({ fullPage: true });
  await sharp(png)
    .resize({ width: 800, withoutEnlargement: true })
    .jpeg({ quality: 58, mozjpeg: true })
    .toFile(path.join(dossier, fichier));
};

// Contraste lu à l'écran : couleur du texte (opacité comprise) contre les pixels réels du fond, texte rendu transparent.
// Complète axe-core, qui laisse « indécis » tout texte posé sur un dégradé.
const contrastesPixels = async (p) => {
  const T = await p.evaluate(() => {
    const zone = document.querySelector(".esp") ?? document.body;
    const l = [];
    for (const e of zone.querySelectorAll("*")) {
      const s = getComputedStyle(e);
      if (
        s.visibility === "hidden" ||
        e.closest("svg,.skip,canvas,option,details:not([open]) > :not(summary)")
      )
        continue;
      let o = 1;
      for (let x = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
      const note = (t, couleur, r) => {
        if (r.width > 2 && r.height > 2)
          l.push({
            t: t.trim().replace(/\s+/g, " ").slice(0, 60),
            couleur,
            o,
            x: r.x + scrollX,
            y: r.y + scrollY,
            w: r.width,
            h: r.height,
            taille: parseFloat(s.fontSize),
            gras: Number(s.fontWeight) >= 700,
            inactif: !!e.closest(":disabled"),
          });
      };
      for (const k of e.childNodes)
        if (k.nodeType === 3 && k.textContent.trim()) {
          const g = document.createRange();
          g.selectNodeContents(k);
          for (const r of [...g.getClientRects()].slice(0, 3)) note(k.textContent, s.color, r);
        }
      if (e.placeholder && !e.value)
        note(
          `[exemple] ${e.placeholder}`,
          getComputedStyle(e, "::placeholder").color,
          e.getBoundingClientRect(),
        );
    }
    const st = document.createElement("style");
    st.id = "sans-texte";
    st.textContent =
      "*,*::before,*::after,*::placeholder{color:transparent!important;-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important;transition:none!important}";
    document.head.append(st);
    return l;
  });
  const e = p.viewportSize().width <= 390 ? 2 : 1;
  const { data, info } = await sharp(await p.screenshot({ fullPage: true }))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  await p.evaluate(() => document.querySelector("#sans-texte").remove());
  const lum = (c) => {
    const [r, v, b] = c.map((x) =>
      (x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * v + 0.0722 * b;
  };
  const vus = {};
  for (const t of T) {
    const m = await p.evaluate((c) => {
      const x = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext(
        "2d",
      );
      x.fillStyle = c;
      x.fillRect(0, 0, 1, 1);
      return [...x.getImageData(0, 0, 1, 1).data];
    }, t.couleur);
    const a = (m[3] / 255) * t.o;
    let pire = 99,
      fond;
    for (let i = 1; i < 10; i += 1)
      for (const j of [0.3, 0.5, 0.7]) {
        const X = Math.round((t.x + (t.w * i) / 10) * e),
          Y = Math.round((t.y + t.h * j) * e);
        if (X < 0 || Y < 0 || X >= info.width || Y >= info.height) continue;
        const k = (Y * info.width + X) * 3;
        const f = [data[k], data[k + 1], data[k + 2]];
        const [A, B] = [lum(m.slice(0, 3).map((c, z) => c * a + f[z] * (1 - a))), lum(f)];
        const r = (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05);
        if (r < pire) ((pire = r), (fond = f));
      }
    const seuil = t.taille >= 24 || (t.taille >= 18.66 && t.gras) ? 3 : 4.5;
    if (pire < seuil)
      vus[t.t + t.couleur] ??= {
        ratio: Math.round(pire * 100) / 100,
        seuil,
        texte: t.couleur,
        opacite: t.o,
        fond: `rgb(${fond})`,
        taille: t.taille,
        quoi: t.t,
        inactif: t.inactif,
      };
  }
  return { lus: T.length, fautes: Object.values(vus) };
};

(async () => {
  fs.mkdirSync(dossier, { recursive: true });
  const mesures = {};
  const nav = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
    // Rien ne sort de la machine, redirections comprises.
    env: { ...process.env, LANGUAGE: "fr", LANG: "fr_FR.UTF-8" },
    args: [
      "--lang=fr-FR",
      "--no-proxy-server",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost",
    ],
  });
  for (const [l, taille] of Object.entries(TAILLES).filter(([x]) => !seule || x === seule))
    for (const e of E.filter((x) => (x.serveur === 2) === (PORT === "3001")).filter(
      (x) => !filtre || new RegExp(filtre).test(`${x.route}-${x.nom}`),
    )) {
      const cle = `${e.route}-${e.nom}-${l}`;
      if (typeof e.chemin === "function" && !e.chemin(l)) continue;
      if (typeof e.cookie === "function" && !e.cookie(l)) continue;
      const mobile = Number(l) <= 390;
      const ctx = await nav.newContext({
        viewport: taille,
        locale: "fr-FR",
        timezoneId: "Europe/Paris",
        reducedMotion: "reduce",
        deviceScaleFactor: mobile ? 2 : 1,
        isMobile: mobile,
        hasTouch: mobile,
      });
      await ctx.route(
        (u) => u.hostname !== "localhost",
        (r) => r.abort(),
      );
      if (e.cookie)
        await ctx.addCookies([
          {
            name: e.nomCookie ?? "portail_session",
            value: typeof e.cookie === "function" ? e.cookie(l) : e.cookie,
            url: BASE,
            httpOnly: true,
            sameSite: "Lax",
          },
        ]);
      const p = await ctx.newPage();
      const erreurs = [];
      p.on(
        "console",
        (m) =>
          m.type() === "error" &&
          !/ERR_FAILED/.test(m.text()) &&
          erreurs.push(m.text().slice(0, 250)),
      );
      p.on("pageerror", (x) => erreurs.push(`exception : ${x.message.slice(0, 250)}`));
      const m = { route: e.route, etat: e.nom, largeur: Number(l) };
      try {
        let chemin = typeof e.chemin === "function" ? e.chemin(l) : e.chemin;
        if (e.route === "acces-token") {
          // La route redirige vers l'origine canonique (axion-ia.com) : on lit la redirection et on la suit en local.
          const rep = await fetch(BASE + chemin, { redirect: "manual" });
          m.redirection = `${rep.status} ${rep.headers.get("location")}`;
          const jeton = /portail_session=([^;]+)/.exec(rep.headers.get("set-cookie") ?? "")?.[1];
          if (jeton)
            await ctx.addCookies([
              { name: "portail_session", value: jeton, url: BASE, httpOnly: true, sameSite: "Lax" },
            ]);
          chemin = new URL(rep.headers.get("location")).pathname;
        }
        const r = await p.goto(BASE + chemin, { waitUntil: "load" });
        m.http = r.status(); m.xrobots = r.headers()["x-robots-tag"] ?? null;
        if (m.http !== e.http) m.echec = `HTTP ${m.http}, attendu ${e.http}`;
        await p.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
        const refus = p.locator('[data-consent="declined"]').first();
        m.bandeau = await refus.waitFor({ state: "visible", timeout: /portail|questionnaire/.test(chemin) ? 150 : 1500 }).then(
          () => true,
          () => false,
        );
        if (m.bandeau) {
          await refus.click();
          await pause(p, 300);
        }
        if (e.gestes) {
          await e.gestes(p, l);
          await pause(p);
        }
        if (e.bulle)
          m.bulle = await p
            .locator(e.bulle)
            .first()
            .evaluate((x) => x.validationMessage);
        await p.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 700) {
            scrollTo(0, y);
            await new Promise((k) => setTimeout(k, 30));
          }
          scrollTo(0, 0);
        });
        await pause(p, 250);
      } catch (x) {
        m.echec = String(x.message).split("\n")[0].slice(0, 200);
      }
      Object.assign(m, await p.evaluate(mesurer).catch((x) => ({ echec: x.message })));
      m.arrivee = new URL(p.url()).pathname.replace(/[A-Za-z0-9_.-]{60,}/g, "<jeton>");
      m.erreurs = erreurs;
      m.fichier = `${cle}.jpg`;
      // La barre d'onglets fixe masquerait le milieu de l'image : on agrandit la fenêtre, elle se place en bas de page.
      if (
        mobile &&
        (await p
          .locator(".tabs-m")
          .isVisible()
          .catch(() => false))
      ) {
        await p.setViewportSize({
          width: Number(l),
          height: await p.evaluate(() => document.documentElement.scrollHeight),
        });
        await pause(p, 200);
      }
      await photo(p, m.fichier);
      if (!REFERENCE.includes(l)) {
        mesures[cle] = m;
        console.log(cle, m.http, m.echec ? `ÉCHEC ${m.echec}` : `déb ${m.debordement}`);
        await ctx.close();
        continue;
      }
      // Contrastes (WCAG AA) : axe-core, sur le portail seulement.
      m.contrastes = await p
        .evaluate(AXE + "\n;0")
        .then(() =>
          p.evaluate(async () => {
            const r = await window.axe.run(document.querySelector(".esp") ?? document.body, {
              runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            });
            const f = (x) =>
              x.flatMap((v) =>
                v.nodes.map((n) => {
                  const d = n.any[0]?.data ?? {};
                  return {
                    regle: v.id,
                    ratio: d.contrastRatio,
                    attendu: d.expectedContrastRatio,
                    texte: d.fgColor,
                    fond: d.bgColor,
                    taille: d.fontSize,
                    quoi: n.html
                      .replace(/<[^>]*>/g, " ")
                      .replace(/\s+/g, " ")
                      .trim()
                      .slice(0, 60),
                    ou: n.target.join(" "),
                  };
                }),
              );
            return { fautes: f(r.violations), indecis: f(r.incomplete).length };
          }),
        )
        .catch((x) => ({ echec: x.message.slice(0, 200) }));
      if (!e.gestes || e.nom === "vide") m.clavier = await clavier(p).catch((x) => String(x));
      if (l === "390" || l === "1440") m.contrastesPixels = await contrastesPixels(p).catch((x) => ({
        echec: x.message.slice(0, 200),
      }));
      mesures[cle] = m;
      console.log(
        cle,
        m.http,
        m.echec
          ? `ÉCHEC ${m.echec}`
          : `déb ${m.debordement} h1 ${m.h1} 2027 ${m.v2027} mots ${m.mots?.map((x) => x.mot).join("/")} err ${erreurs.length}`,
      );
      await ctx.close();
    }
  fs.writeFileSync(fMesures, JSON.stringify(mesures, null, 1));
  await nav.close();
})();
