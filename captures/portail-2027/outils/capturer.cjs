// Capture et mesure chaque écran du portail 2027. node capturer.cjs <adresses.json> <dossier images> <mesures.json> [filtre]
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const [, , fAdresses, dossier, fMesures, filtre] = process.argv;
const A = JSON.parse(fs.readFileSync(fAdresses, "utf8"));
const BASE = "http://localhost:3000";
const TAILLES = { 390: { width: 390, height: 844 }, 1440: { width: 1440, height: 900 } };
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
  await c.scrollIntoViewIfNeeded();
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
  await btn(p, /^Signer$/).click();
});
etat("emarger", "trace-dessine", A.emarger.ouvert, async (p) => {
  await btn(p, /^Signer$/).click();
  await tracer(p);
});
etat("emarger", "confirmation-vide", A.emarger.ouvert, async (p) => {
  await btn(p, /^Signer$/).click();
  await signer(p);
  await texte(p, "Saisissez vos prénom et nom");
});
etat("emarger", "erreur-nom-different", A.emarger.ouvert, async (p) => {
  await btn(p, /^Signer$/).click();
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
    await btn(p, /^Signer$/).click();
    await signer(p);
    await p.locator('.reprise input[type="checkbox"]').check();
    await p.locator('.reprise input[type="text"]').fill("Alix Durand-Essai");
    await btn(p, "Valider ma signature").click();
    await p.getByText("Signé", { exact: true }).first().waitFor({ timeout: 15000 });
  },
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
const note = (p) => p.locator('input[name="note"]').nth(3).check();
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
    .filter((x) => Math.min(x.h, x.l) < 44);
  const petits = [
    ...new Set(
      [...(zone ?? document.body).querySelectorAll("*")]
        .filter(
          (e) =>
            vu(e) &&
            [...e.childNodes].some((k) => k.nodeType === 3 && k.textContent.trim()) &&
            parseFloat(getComputedStyle(e).fontSize) < 14,
        )
        .map(
          (e) =>
            `${parseFloat(getComputedStyle(e).fontSize)}px « ${e.innerText.trim().slice(0, 40)} »`,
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
  return {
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
    sous44: cibles.slice(0, 12),
    petits,
    polices,
    boutons,
    hauteur: de.scrollHeight,
    imagesCassees: [...document.images]
      .filter((i) => i.complete && i.naturalWidth === 0 && vu(i))
      .map((i) => i.src),
  };
}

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
  for (const [l, taille] of Object.entries(TAILLES))
    for (const e of E.filter((x) => !filtre || new RegExp(filtre).test(`${x.route}-${x.nom}`))) {
      const cle = `${e.route}-${e.nom}-${l}`;
      const mobile = l === "390";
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
            name: "portail_session",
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
        m.http = r.status();
        if (m.http !== e.http) m.echec = `HTTP ${m.http}, attendu ${e.http}`;
        await p.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
        const refus = p.locator('[data-consent="declined"]').first();
        m.bandeau = await refus.waitFor({ state: "visible", timeout: 2500 }).then(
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
          width: 390,
          height: await p.evaluate(() => document.documentElement.scrollHeight),
        });
        await pause(p, 200);
      }
      const png = await p.screenshot({ fullPage: true });
      await sharp(png)
        .resize({ width: 800, withoutEnlargement: true })
        .jpeg({ quality: 70, mozjpeg: true })
        .toFile(path.join(dossier, m.fichier));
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
