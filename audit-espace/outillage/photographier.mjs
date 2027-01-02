// Photographies de l'espace (bac à sable LOCAL). Usage : node photographier.mjs <comptes.json> <part> <parts> [filtre]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { ENTREPRISES } from "./entreprises.json.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const sharp = require("sharp");
const [comptesF, part = "0", parts = "1", filtre = ""] = process.argv.slice(2);
const C = JSON.parse(readFileSync(comptesF, "utf8"));
C.mort = { lien: C.actif.lien.slice(0, -6) + "AAAAAA" };
const BASE = "http://localhost:3000";
const SORTIE = join(import.meta.dirname, "..", "images");
mkdirSync(SORTIE, { recursive: true });
const clic =
  (nom, role = "button") =>
  async (p) => {
    await p
      .getByRole(role, { name: nom })
      .filter({ visible: true })
      .first()
      .click({ timeout: 8000 });
    await p.waitForLoadState("networkidle").catch(() => {});
  };
const chercher = (texte) => async (p) => {
  await p.locator('input[name="texte"]').fill(texte);
  await clic("Chercher")(p);
};
const suite =
  (...l) =>
  async (p, t) => {
    for (const f of l) await f(p, t);
  };
const ouvrirTout = async (p) =>
  p.evaluate(() => document.querySelectorAll("main details").forEach((d) => (d.open = true)));
// [rang-page, état, compte, chemin, geste, principale (320 px), seulement ("tel" | "pc")]
const P = [
  ["01-accueil", "premier-jour", "premierjour", "", , 1],
  ["01-accueil", "trois-mois", "troismois", ""],
  ["01-accueil", "actif", "actif", "", , 1],
  ["01-accueil", "ancien-contrat", "ancien", ""],
  ["02-plus", "ouvert", "actif", "", clic("Plus"), 1, "tel"],
  [
    "02-deconnexion",
    "question",
    "actif",
    "",
    async (p, t) => {
      if (t) await clic("Plus")(p);
      await p
        .locator("summary", { hasText: "Se déconnecter" })
        .filter({ visible: true })
        .first()
        .click();
    },
  ],
  ["03-entreprises", "vide", "premierjour", "/entreprises", , 1],
  ["03-entreprises", "actif", "actif", "/entreprises", , 1],
  ["03-entreprises", "ancien-contrat", "ancien", "/entreprises"],
  ["03-entreprises", "tout-deplie", "actif", "/entreprises", ouvrirTout],
  ["03-entreprises", "filtre-suivre", "actif", "/entreprises?etat=suivre"],
  ["03-entreprises", "filtre-protegees", "actif", "/entreprises?etat=protegees"],
  ["03-entreprises", "filtre-terminees", "actif", "/entreprises?etat=terminees"],
  ["04-declarer", "par-le-menu", "premierjour", "/entreprises#declarer", , 1],
  ["05-trouver", "depart", "actif", "/entreprises/trouver", , 1],
  ["05-trouver", "resultats", "actif", "/entreprises/trouver", chercher("Menuiserie"), 1],
  [
    "05-trouver",
    "fiche",
    "actif",
    "/entreprises/trouver",
    suite(chercher("Traiteur"), clic(/Voir la fiche/)),
    1,
  ],
  ["05-trouver", "rien-trouve", "actif", "/entreprises/trouver", chercher("zzzzz")],
  ["05-trouver", "trop-court", "actif", "/entreprises/trouver", chercher("a")],
  ["05-trouver", "ancien-contrat-refuse", "ancien", "/entreprises/trouver"],
  ["06-carnet", "vide", "premierjour", "/entreprises?vue=carnet", , 1],
  ["06-carnet", "rempli", "actif", "/entreprises?vue=carnet", , 1],
  ["06-carnet", "tout-deplie", "actif", "/entreprises?vue=carnet", ouvrirTout],
  ["06-carnet", "ancien-contrat", "ancien", "/entreprises?vue=carnet"],
  ["07-echanges", "vide", "premierjour", "/entreprises/echanges"],
  ["07-echanges", "actif", "actif", "/entreprises/echanges", , 1],
  ["08-commissions", "vide", "premierjour", "/mes-commissions", , 1],
  ["08-commissions", "actif", "actif", "/mes-commissions", , 1],
  ["08-commissions", "tout-deplie", "actif", "/mes-commissions", ouvrirTout],
  ["08-commissions", "ancien-contrat", "ancien", "/mes-commissions"],
  ["09-grille-commissions", "actif", "actif", "/commissions"],
  ["10-factures", "vide", "premierjour", "/factures"],
  ["10-factures", "actif", "actif", "/factures", , 1],
  ["11-mon-annee", "vide", "premierjour", "/stats"],
  ["11-mon-annee", "actif", "actif", "/stats", , 1],
  ["12-challenge", "premier-jour", "premierjour", "/challenge", , 1],
  ["12-challenge", "actif", "actif", "/challenge", , 1],
  ["12-challenge", "ancien-contrat", "ancien", "/challenge"],
  ["13-reglements", "liste", "actif", "/challenge/reglements"],
  [
    "13-reglement",
    "ouvert",
    "actif",
    "/challenge",
    async (p) => {
      await p.locator('main a[href*="/challenge/reglement/"]').first().click();
      await p.waitForURL(/reglement\//);
    },
  ],
  ["14-supports", "accueil", "actif", "/supports", , 1],
  ["14-supports", "premier-jour", "premierjour", "/supports"],
  ["15-journee-ia", "actif", "actif", "/supports?vue=journee-ia", , 1],
  ["16-kit-reseaux", "actif", "actif", "/supports/kit-reseaux"],
  ["16-kit-reseaux", "sans-page", "premierjour", "/supports/kit-reseaux"],
  ["17-outils", "actif", "actif", "/outils", , 1],
  ["17-outils", "premier-jour", "premierjour", "/outils"],
  ["18-ma-page", "premier-jour", "premierjour", "/ma-page", , 1],
  ["18-ma-page", "publiee", "actif", "/ma-page", , 1],
  ["18-ma-page-retirer", "actif", "actif", "/ma-page/retirer"],
  ["18-ma-page-demandes", "actif", "actif", "/ma-page/demandes-contact"],
  ["18-ma-page-sur-le-site", "premier-jour", "premierjour", "/ma-page/sur-le-site"],
  ["19-demandes", "vide", "premierjour", "/demandes"],
  ["19-demandes", "actif", "actif", "/demandes"],
  ["20-mon-compte", "actif", "actif", "/documents", , 1],
  ["20-mon-compte", "premier-jour", "premierjour", "/documents"],
  ["20-mon-compte", "tout-deplie", "actif", "/documents", ouvrirTout],
  ["20-mon-compte", "ancien-contrat", "ancien", "/documents"],
  ["21-photo", "sans-photo", "premierjour", "/photo", , 1],
  ["21-photo", "recentes", "actif", "/photo/recentes"],
  ["22-aide", "formulaire", "actif", "/aide", , 1],
  ["22-aide", "premier-jour", "premierjour", "/aide"],
  ["23-avenant", "ancien-contrat", "ancien", "/avenant"],
  ["23-avenant-page", "actif", "actif", "/avenant-page"],
  ["23-avenant-appel", "ancien-contrat", "ancien", "/avenant-appel"],
  [
    "24-lien-mort",
    "erreur",
    null,
    "/apporteur/dossier/00000000-0000-4000-8000-000000000000/lien-faux",
    ,
    1,
  ],
  ["24-page-inconnue", "erreur", "actif", "/cette-page-n-existe-pas"],
  ["25-retrouver", "formulaire", null, "/apporteur/dossier/retrouver", , 1],
  ...[
    ["tiroir-premiere-rencontre", "?tiroir=premiere-rencontre", 1],
    ["tiroir-probleme", "?tiroir=probleme", 1],
    ["tiroir-offre", "?tiroir=offre"],
    ["flyer-marges", "?support=marges", 1],
    ["carte-de-visite", "?support=carte"],
    ["association", "?public=association"],
    ["guide-dossier-media", "?guide=dossier-media"],
    ["guide-facebook", "?guide=facebook-page"],
    ["guide-medias", "?guide=medias"],
    ["guide-publications", "?guide=publications"],
    ["guide-se-developper", "?guide=se-developper"],
    ["guide-textes-medias", "?guide=textes-medias"],
  ].map(([nom, q, principale]) => [
    `14-supports-${nom}`,
    "actif",
    "actif",
    `/supports${q}`,
    ,
    principale,
  ]),
];
// Reprises et confirmations : passe à part (PASSE=gestes), elle écrit dans deux comptes inventés déjà photographiés.
const ouvrir = (nom) => async (p) =>
  p.locator("summary", { hasText: nom }).filter({ visible: true }).first().click();
const remplir = (o) => async (p) => {
  for (const [n, v] of Object.entries(o)) {
    const c = p.locator(`main [name="${n}"]`).filter({ visible: true }).first();
    if (v === true) await c.check();
    else if (n === "sujet") await c.selectOption({ index: 1 });
    else await c.fill(v);
  }
};
const fiche = async (p) => {
  await clic(/Voir la fiche/)(p);
  await p.waitForURL(/vue=fiche/, { timeout: 15000 });
  await p.waitForTimeout(1500);
};
const LIBRE = ENTREPRISES[55],
  LIBRE2 = ENTREPRISES[56];
const declaration = (e) => ({
  siret: e.siret,
  denomination: e.denomination,
  adresseRue: "12 rue de l'Exemple",
  adresseCodePostal: e.cp,
  adresseVille: e.ville,
  personnePrenom: "Camille",
  personneNomFamille: "Exemplaire",
  personneFonction: "Gérante",
  personneEmail: `c.${e.siren}@exemple.invalid`,
  dateContact: "2027-01-01",
  prevenue: true,
});
const ouvrirDeclaration = async (p) => {
  if (!(await p.locator('main [name="adresseRue"]').filter({ visible: true }).count()))
    await p
      .locator("main")
      .getByRole("button", { name: "Déclarer une entreprise" })
      .first()
      .click();
};
const SUITE = [
  ["18-ma-page-v2", "premier-jour", "premierjour", "/ma-page", , 1],
  ["18-ma-page-v2", "publiee", "actif", "/ma-page", , 1],
  ["18-ma-page-demandes", "actif", "actif", "/ma-page/demandes-contact"],
  ["18-ma-page-v2", "retirer", "actif", "/ma-page/retirer"],
  ["04-declarer", "par-le-menu", "actif", "/entreprises#declarer", , 1],
];
// La grille réelle est réservée à l'espace : ses chiffres sont masqués sur les photos (dépôt public).
const masquer = async (p) =>
  p.evaluate(() => {
    const w = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode())
      n.textContent = n.textContent.replace(
        /\d[\d\s\u00a0\u202f,]*(?=[\s\u00a0\u202f]*(€|%))/g,
        "•••",
      );
  });
const GRILLE = [["09-grille-commissions", "actif", "actif", "/commissions", masquer]];
const PANNE = [
  ["05-trouver", "annuaire-en-panne", "actif", "/entreprises/trouver", chercher("Garage")],
];
const GESTES = [
  ["05-trouver", "fiche", "actif", "/entreprises/trouver", suite(chercher("Traiteur"), fiche), 1],
  ["22-aide", "formulaire", "actif", "/aide", ouvrir("Poser une question"), 1],
  ["24-lien-mort", "erreur", "mort", "", , 1],
  ["04-declarer", "ouvert", "actif", "/entreprises", ouvrirDeclaration, 1],
  [
    "04-verifier",
    "disponible",
    "actif",
    "/entreprises",
    suite(ouvrir("Vérifier une entreprise"), async (p) => {
      const c = p.locator('main [name="siret"]').filter({ visible: true }).last();
      await c.fill(LIBRE.siret);
      await clic("Vérifier")(p);
      await p.waitForTimeout(2500);
    }),
  ],
  [
    "06-carnet",
    "contact-ajoute",
    "G",
    "/entreprises?vue=carnet",
    suite(
      ouvrir("Ajouter un contact"),
      remplir({
        entreprise: "Paysages Exemple",
        ville: "Lyon",
        prenom: "Camille",
        nom: "Exemplaire",
        email: "camille@exemple.invalid",
        telephone: "0639980111",
      }),
      clic("Enregistrer"),
      async (p) => p.waitForTimeout(1500),
    ),
  ],
  [
    "06-carnet",
    "transmettre",
    "actif",
    "/entreprises?vue=carnet",
    async (p) => {
      await p.locator("main summary", { hasText: "Menuiserie" }).first().click();
      await p
        .locator("main summary", { hasText: /ransmettre/ })
        .filter({ visible: true })
        .first()
        .click();
    },
    1,
  ],
  [
    "22-aide",
    "message-envoye",
    "G",
    "/aide",
    suite(
      ouvrir("Poser une question"),
      remplir({ sujet: "1", message: "Bonjour, ceci est un essai." }),
      clic("Envoyer mon message"),
      async (p) => p.waitForTimeout(2000),
    ),
  ],
  [
    "04-declarer",
    "erreur-siret",
    "G",
    "/entreprises",
    async (p) => {
      await ouvrirDeclaration(p);
      await remplir({ ...declaration(LIBRE), siret: "12345678901234" })(p);
      await clic("Déclarer cette entreprise")(p);
      await p.waitForTimeout(2000);
    },
  ],
  [
    "04-declarer",
    "envoyee",
    "G",
    "/entreprises",
    async (p, t) => {
      await ouvrirDeclaration(p);
      await remplir(declaration(t ? LIBRE2 : LIBRE))(p);
      await clic("Déclarer cette entreprise")(p);
      await p.waitForTimeout(4000);
    },
  ],
  ["03-entreprises", "apres-declaration", "G", "/entreprises"],
];
const liste = (
  { gestes: GESTES, suite: SUITE, panne: PANNE, grille: GRILLE }[process.env.PASSE] ?? P
)
  .filter((x) => `${x[0]}-${x[1]}`.match(filtre))
  .filter((_, i) => i % +parts === +part);
const nav = await chromium.launch({
  executablePath: "/opt/pw-browsers/chromium",
  args: ["--no-sandbox"],
});
const index = [];
for (const [suffixe, l, h] of [
  ["pc", 1440, 900],
  ["tel", 390, 844],
  ["320", 320, 640],
]) {
  const tel = suffixe !== "pc";
  const ctx = await nav.newContext({
    viewport: { width: l, height: h },
    isMobile: tel,
    hasTouch: tel,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    reducedMotion: "reduce",
  });
  await ctx.addInitScript(() => {
    try {
      document.addEventListener("DOMContentLoaded", () => {
        const s = document.createElement("style");
        s.textContent = "nextjs-portal{display:none!important}";
        document.head.append(s);
      });
    } catch {}
  });
  for (const [page, etat, compte, chemin, geste, principale, seul] of liste) {
    if (suffixe === "320" && !principale) continue;
    if (seul && (seul === "tel") !== tel) continue;
    const p = await ctx.newPage();
    const nom = `${page}-${etat}-${suffixe}`;
    const err = [];
    p.on("pageerror", (e) => err.push(e.message.slice(0, 160)));
    const fiche = {
      nom,
      page,
      etat,
      format: suffixe,
      chemin: compte
        ? `/apporteur/dossier/[id]/[jeton]${chemin}`
        : chemin.replace(/0000.*/, "[id]/[lien faux]"),
      fichier: `images/${nom}.webp`,
    };
    try {
      const r = await p.goto(
        BASE +
          (compte ? C[compte === "G" ? (tel ? "troismois" : "premierjour") : compte].lien : "") +
          chemin,
        {
          waitUntil: "load",
          timeout: 60000,
        },
      );
      fiche.statut = r?.status();
      const refus = p.getByRole("button", { name: /tout refuser|refuser|continuer sans/i }).first();
      if (await refus.isVisible().catch(() => false)) await refus.click().catch(() => {});
      if (geste)
        try {
          await geste(p, tel);
        } catch (e) {
          fiche.geste = `échec : ${e.message.split("\n")[0].slice(0, 120)}`;
        }
      await p.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      // Charge les images différées, puis remonte.
      await p.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 700) {
          scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 40));
        }
        scrollTo(0, 0);
        await document.fonts.ready;
      });
      await p.waitForTimeout(250);
      fiche.mesures = await p.evaluate(() => {
        const vis = (e) => {
          const r = e.getBoundingClientRect();
          return (
            r.width > 1 &&
            r.height > 1 &&
            getComputedStyle(e).visibility !== "hidden" &&
            !e.closest(".sr-only")
          );
        };
        const W = document.documentElement.clientWidth;
        const petits = {};
        const polices = new Set();
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const e = n.parentElement;
          if (!n.textContent.trim() || !vis(e) || e.closest("script,style,svg,noscript")) continue;
          const s = getComputedStyle(e);
          polices.add(s.fontFamily.split(",")[0]);
          const t = parseFloat(s.fontSize);
          if (t < 18) (petits[t] ??= []).push(n.textContent.trim().slice(0, 40));
        }
        const cibles = [
          ...document.querySelectorAll("a,button,input:not([type=hidden]),select,summary,textarea"),
        ]
          .filter(vis)
          .filter((e) => e.getBoundingClientRect().height < 47.5)
          .map(
            (e) =>
              `${(e.innerText || e.getAttribute("aria-label") || e.name || e.type || "").trim().slice(0, 30)} (${Math.round(e.getBoundingClientRect().height)} px)`,
          );
        return {
          titre: document.querySelector("h1")?.innerText,
          h1: document.querySelectorAll("h1").length,
          hauteur: document.documentElement.scrollHeight,
          deborde: document.documentElement.scrollWidth - W,
          largeurUtile: Math.round(
            document.querySelector("main")?.getBoundingClientRect().width ?? 0,
          ),
          polices: [...polices],
          textesSous18: Object.fromEntries(
            Object.entries(petits).map(([k, v]) => [k, [v.length, ...new Set(v)].slice(0, 7)]),
          ),
          ciblesSous48: [...new Set(cibles)].slice(0, 15),
          mots: (document.querySelector("main")?.innerText ?? "").split(/\s+/).length,
        };
      });
      if (err.length) fiche.erreurs = err;
      // Téléphone : la fenêtre prend la hauteur de la page, la barre du bas se pose donc en bas de la photo.
      if (tel && !page.startsWith("02-")) {
        await p.setViewportSize({ width: l, height: Math.min(12000, fiche.mesures.hauteur) });
        await p.waitForTimeout(150);
      }
      const png = await p.screenshot({ fullPage: true, animations: "disabled" });
      let q = 62,
        info,
        img = sharp(png);
      const m = await img.metadata();
      if (m.height > 16000) img = img.resize({ height: 16000 });
      do {
        info = await img
          .clone()
          .webp({ quality: q })
          .toFile(join(SORTIE, `${nom}.webp`));
        q -= 12;
      } while (info.size > 150000 && q > 10);
      fiche.octets = info.size;
      // Découpes lisibles pour les inspecteurs (jamais versionnées).
      if (process.env.TUILES)
        for (let y = 0, k = 1; y < m.height; y += 1500, k++)
          await sharp(png)
            .extract({ left: 0, top: y, width: m.width, height: Math.min(1500, m.height - y) })
            .webp({ quality: 80 })
            .toFile(join(process.env.TUILES, `${nom}--${k}.webp`));
    } catch (e) {
      fiche.echec = e.message.split("\n")[0].slice(0, 200);
    }
    index.push(fiche);
    console.log(
      nom,
      fiche.statut ?? "",
      fiche.geste ?? "",
      fiche.echec ?? "",
      fiche.mesures?.deborde > 0 ? `DEBORDE ${fiche.mesures.deborde}` : "",
    );
    await p.close();
  }
  await ctx.close();
}
await nav.close();
writeFileSync(
  process.env.INDEX_PART ?? join(SORTIE, `../index-${part}.json`),
  JSON.stringify(index),
);
