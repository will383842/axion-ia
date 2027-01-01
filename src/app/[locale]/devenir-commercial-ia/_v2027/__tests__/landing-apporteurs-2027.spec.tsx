/**
 * Landing apporteurs v2027 : garde des valeurs interdites, argent lu de sa source (commission = pricing.ts), primes et
 * challenges du mois SANS montant ni palier, vocabulaire du lexique, liens finaux, un seul H1, FAQ visible = FAQPage, JobPosting conservé,
 * interrupteur (page.tsx : après le choix équipe, import dynamique), aucun JavaScript client, feuille sans hex.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";

import { lienResolu, pageSurDisque } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { COMMISSION_JOURNEE_IA_EUR, getCommissionById } from "@/content/pricing";
import { PAGES_OUVERTES } from "@/features/pages-apporteurs/interrupteurs";
import { lireDepuis } from "@/server/calendly/choix-rendez-vous";

import * as contenu from "../contenu-2027";
import { CAPTURES } from "../captures-2027";
import { jsonLdLandingApporteurs2027 } from "../jsonld-2027";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const SOURCES = [
  "contenu-2027.ts",
  "Corps.tsx",
  "CorpsCommun.tsx",
  "jsonld-2027.ts",
  "meta-2027.ts",
];

async function rendu(): Promise<string> {
  const { CorpsLandingApporteurs2027 } = await import("../Corps");
  return renderToStaticMarkup(CorpsLandingApporteurs2027());
}
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

describe("source du texte", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(30);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("« à titre indicatif » près de chaque montant : premier écran, commission, FAQ (23/12/2026)", async () => {
    const html = await rendu();
    const section = (debut: string) => {
      const i = html.indexOf(debut);
      expect(i, debut).toBeGreaterThan(-1);
      return html.slice(i, html.indexOf("</section>", i));
    };
    const hero = section('class="lap-hero"');
    // Texte court (mobile) ET texte long (bureau) : la mention est visible aux deux largeurs.
    for (const classe of ["lap-m", "lap-d"]) {
      const m = hero.match(new RegExp(`<span class="${classe}">([^<]*)</span>`));
      expect(m?.[1], classe).toMatch(/à titre indicatif/);
    }
    expect(html).toMatch(/aria-label="[^"]*€[^"]*à titre indicatif"/);
    expect(texteDe(section('id="commission"'))).toContain("à titre indicatif");
    expect(contenu.FAQ.find((f) => f.q.startsWith("Combien"))!.r).toMatch(/À titre indicatif/);
    expect(contenu.HERO.court.length).toBeLessThanOrEqual(60);
    expect(contenu.PRIMES.court.length).toBeLessThanOrEqual(60);
  });

  it("aucun montant tapé dans les sources du corps : tout vient de pricing.ts", () => {
    for (const f of SOURCES) {
      // « 500 fois » est un nombre de fois, pas un montant (phrase voulue par la direction).
      expect(sansCommentaires(lire(f)).replace('"500 fois"', ""), f).not.toMatch(
        /\b(?:500|150|600|700|900|2[\s\u00a0\u202f]?000|1[\s\u00a0\u202f]?[46]90)\b/,
      );
    }
  });

  it("aucun JavaScript client dans _v2027", () => {
    for (const f of [...SOURCES, "captures-2027.ts"]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });
});

describe("l'argent", () => {
  it("la commission affichée (premier écran et section commission) vient de pricing.ts", async () => {
    const html = await rendu();
    const attendu = `${COMMISSION_JOURNEE_IA_EUR.toLocaleString("fr-FR")} €`.replace(/\s+/g, " ");
    for (const debut of ['class="lap-hero"', 'id="commission"']) {
      const i = html.indexOf(debut);
      expect(i, debut).toBeGreaterThan(-1);
      const montants = texteDe(html.slice(i, html.indexOf("</section>", i))).match(
        /\d[\d ]*€(?= HT)/g,
      );
      expect(montants, debut).toEqual([attendu]);
    }
  });

  it("la section des primes ne porte ni montant ni palier : ils changent dans l'année", async () => {
    const html = await rendu();
    const i = html.indexOf('id="primes"');
    expect(i).toBeGreaterThan(-1);
    const section = html.slice(i, html.indexOf("</section>", i));
    // Le HTML brut aussi : attributs (alt, aria-label) compris.
    for (const t of [texteDe(section), section]) {
      expect(t).not.toMatch(/€|&euro;|\d[\d\s\u00a0\u202f]*(?:euros?|eur)\b/i);
      expect(t).not.toMatch(/paliers?\b|premiers[\s\u00a0]jours/i);
    }
    expect(texteDe(section)).toContain("Ils changent dans l’année.");
    // Nulle part sur la page les challenges ne sont dits mensuels.
    expect(texteDe(html)).not.toMatch(/chaque mois|d.un mois à l.autre|mensuel|du mois en cours/i);
    expect(texteDe(section)).toContain("dans l’espace apporteur, avec leur règlement");
    // Trois cartes pleines, sans aucun chiffre.
    expect(contenu.PRIMES.cartes).toHaveLength(3);
    for (const c of contenu.PRIMES.cartes) {
      for (const v of [c.titre, c.gros, c.texte]) {
        expect(v.trim()).not.toBe("");
        expect(v).not.toMatch(/\d/);
      }
    }
    // Ailleurs sur la page (FAQ comprise) : même règle pour les paliers.
    expect(texteDe(html)).not.toMatch(/palier|primes décrites|premiers jours/i);
  });

  it("jamais de prime sans Journée IA apportée ET payée ; aucun revenu promis", async () => {
    const t = texteDe(await rendu());
    expect(t).toContain("Journée IA apportée et payée");
    expect(t).toMatch(
      /Une prime n’existe que pour une Journée IA apportée par vous et payée en entier par l’entreprise/,
    );
    expect(t).toMatch(/aucun revenu n’est promis/i);
    expect(t).not.toMatch(/gain garanti|revenu garanti|assuré|sans risque/i);
  });

  it("aucun montant en dehors de la commission de la Journée IA (audit, formation, mise en place restent masqués)", async () => {
    const html = await rendu();
    const t = texteDe(html);
    expect(t).not.toMatch(/\b700\b|12 mois|\b250\b|30 ?%/);
    // Seul taux de la page : celui des frais de mise en service, deux fois (sa carte, puis la question « combien »).
    const taux = `${getCommissionById("com-integration").percent} %`;
    expect(t.match(/\d+ ?%/g)).toEqual([taux, taux]);
    // Seuls montants : la commission d'une Journée IA, et celle de dix.
    const unite = COMMISSION_JOURNEE_IA_EUR;
    const permis = [unite, 10 * unite].map((n) => texteDe(`${n.toLocaleString("fr-FR")} €`));
    for (const m of t.match(/\d[\d ]*€/g)!) expect(permis).toContain(m);
  });
});

describe("vocabulaire et conformité", () => {
  it("le texte rendu ne porte aucune valeur interdite du registre ni mot proscrit du lexique", async () => {
    const t = texteDe(await rendu());
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(
      /parrain|présenter un contact|palier|objectif|classement|performance|recrut/i,
    );
    expect(t).not.toMatch(/depuis 2023|williams/i);
  });

  it("le statut indépendant et le contrat avec SIREN sont dits", async () => {
    const t = texteDe(await rendu());
    expect(t).toContain("SIREN valide et actif");
    expect(t).toContain("ce n’est pas un contrat de travail");
    expect(t).toContain("sous leur propre statut professionnel");
  });
});

describe("rendu du corps", () => {
  it("les classes composées sont bien séparées par une espace", async () => {
    const html = await rendu();
    expect(html).toContain("p27-btn lap-btn--clair");
    expect(html).not.toMatch(/p27-btnlap|lap-duolap/);
    expect(lire("CorpsCommun.tsx")).not.toMatch(/\$\{[^}]*\?\s*"\s?lap-/);
  });

  it("un seul H1, marqueur data-refonte, aucun « main » imbriqué, feuille de la page liée", async () => {
    const html = await rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])).toContain("Présentez. Soyez payé.");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="landing-apporteurs"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/landing-apporteurs.css");
  });

  it("trois boutons vers la réservation apporteur, avec un depuis accepté par lireDepuis", async () => {
    const html = await rendu();
    const appels = [...html.matchAll(/href="(\/fr\/appel\/apporteur\?depuis=([^"]+))"/g)];
    expect(appels.map((m) => m[2]).sort()).toEqual(["bas", "haut", "mobile"]);
    for (const m of appels) expect(lireDepuis(m[2])).toBe(m[2]);
    expect(html).not.toMatch(/href="[^"]*candidature/);
  });

  it("chaque lien interne est une page sur disque ou une redirection", async () => {
    const html = await rendu();
    const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    for (const h of hrefs.filter((x) => x.startsWith("/") && !x.startsWith("//"))) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      // « /apporteur/... » est hors des routes [locale] : on vérifie la page sur disque.
      if (h.startsWith("/apporteur/")) {
        expect(pageSurDisque("src/app", h), h).toBe(true);
        continue;
      }
      // Guides : route à paramètre, la page doit être dans la liste des pages ouvertes.
      const guide = /^\/devenir-commercial-ia\/guide\/([a-z0-9-]+)$/.exec(sansLocale);
      if (guide) {
        expect(PAGES_OUVERTES, h).toContain(guide[1]);
        continue;
      }
      expect(lienResolu(sansLocale), h).toBe(true);
    }
    // Cinq liens d'entrée, plus celui des trois profils (« qui peut devenir apporteur », cité deux fois).
    const guides = hrefs.filter((h) => h.includes("/guide/"));
    expect(guides).toHaveLength(6);
    expect(new Set(guides).size).toBe(5);
    expect(hrefs).toContain("/fr/journee-ia");
    expect(hrefs).toContain("/apporteur/dossier/retrouver");
    expect(hrefs.filter((h) => /^https?:/.test(h))).toEqual([]);
  });

  it("aucune image provisoire : seulement de vraies captures, dimensions réservées et texte alternatif", async () => {
    const html = await rendu();
    expect(html).not.toMatch(/image provisoire|capture réelle à venir|Exemple - /i);
    for (const c of Object.values(CAPTURES)) {
      if (c) {
        expect(c.largeur).toBeGreaterThan(0);
        expect(c.hauteur).toBeGreaterThan(0);
        expect(c.alt.length).toBeGreaterThan(10);
      }
    }
    for (const i of [...html.matchAll(/<img [^>]*>/g)].map((m) => m[0])) {
      expect(i).toMatch(/width="\d+"/);
      expect(i).toMatch(/height="\d+"/);
      expect(i).not.toMatch(/alt=""/);
    }
  });

  it("aucune durée d'échange dans la FAQ", () => {
    for (const f of contenu.FAQ) expect(f.r, f.q).not.toMatch(/\d+\s*min/);
  });

  it("la FAQ visible est exactement le FAQPage ; le JobPosting prudent est conservé", async () => {
    const html = await rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).trim(),
    );
    expect(visibles).toEqual(contenu.FAQ.map((f) => f.q.replace(/[\u00a0\u202f]/g, " ")));
    const graphe = jsonLdLandingApporteurs2027();
    const faq = graphe[1] as { mainEntity: { name: string }[] };
    expect(faq.mainEntity).toHaveLength(visibles.length);
    const blocs = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => m[1])
      .join(" ");
    for (const t of ["WebPage", "FAQPage", "JobPosting", "BreadcrumbList"]) {
      expect(blocs, t).toContain(`"@type":"${t}"`);
    }
    expect(blocs).not.toMatch(/"salary"|baseSalary|"@type":"Offer"|AggregateRating/);
  });
});

describe("un dirigeant ou dix", () => {
  afterEach(() => {
    vi.doUnmock("@/content/recrutement/commission-publique");
    vi.resetModules();
  });
  const analyser = (html: string) => new DOMParser().parseFromString(html, "text/html");
  const net = (e: Element | null) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();
  const montant = (n: number) => `${n.toLocaleString("fr-FR").replace(/\s/g, " ")} € HT`;

  it("montants égaux à la source ; celui de dix vaut dix fois celui d'un", async () => {
    const doc = analyser(await rendu());
    const lu = (id: string) => net(doc.querySelector(`[data-carte="${id}"] .lap-ud-n`));
    expect(lu("un")).toBe(montant(COMMISSION_JOURNEE_IA_EUR));
    expect(lu("dix")).toBe(montant(10 * COMMISSION_JOURNEE_IA_EUR));
    expect(lu("mise-en-service")).toBe(`${getCommissionById("com-integration").percent} %`);
  });

  it("condition de paiement et « à titre indicatif » DANS chaque carte", async () => {
    const doc = analyser(await rendu());
    const cartes = [...doc.querySelectorAll("#un-ou-dix [data-carte]")];
    expect(cartes.map((c) => c.getAttribute("data-carte"))).toEqual([
      "un",
      "dix",
      "mise-en-service",
    ]);
    for (const c of cartes) {
      expect(net(c)).toContain("À titre indicatif, selon votre contrat");
      expect(c.querySelector("svg")).not.toBeNull();
    }
    expect(net(cartes[0]!)).toContain("par Journée IA payée par le client");
    expect(net(cartes[1]!)).toContain("pour dix Journées IA payées par les clients");
    expect(net(cartes[2]!)).toContain("frais de mise en service, une fois payés par le client");
    const section = net(doc.querySelector("#un-ou-dix"));
    expect(section).toContain("Connaître un dirigeant ne suffit pas");
    expect(section).toContain("Une fois par an ou 500 fois : c’est vous qui choisissez.");
  });

  it("ordre de la page : accroche, primes, trois profils illustrés, puis les étapes", async () => {
    const doc = analyser(await rendu());
    const ids = [...doc.querySelectorAll("section[id]")].map((s) => s.id);
    expect(ids.slice(0, 4)).toEqual(["un-ou-dix", "primes", "profils", "comment"]);
    const profils = [...doc.querySelectorAll("#profils li")];
    expect(profils).toHaveLength(3);
    for (const p of profils) expect(p.querySelector("svg")).not.toBeNull();
    expect(doc.querySelector("#profils a")?.getAttribute("href")).toBe(
      "/fr/devenir-commercial-ia/guide/qui-peut-devenir-apporteur-d-affaires",
    );
  });

  it("interrupteur éteint : aucun euro, aucun pourcentage, une phrase de repli par carte", async () => {
    vi.resetModules();
    vi.doMock("@/content/recrutement/commission-publique", async (original) => ({
      ...(await original<object>()),
      COMMISSIONS_PUBLIQUES_AFFICHEES: false,
    }));
    const html = await rendu();
    expect(texteDe(html)).not.toMatch(/\d\s*(?:€|euros?|%)/i);
    const section = analyser(html).querySelector("#un-ou-dix")!;
    expect(section.outerHTML).not.toMatch(/€|%/);
    const cartes = [...section.querySelectorAll("[data-carte]")];
    expect(cartes).toHaveLength(2);
    for (const c of cartes) {
      expect(net(c)).toMatch(/Journées? IA payées? par/);
      expect(net(c)).toContain("Montant détaillé dans votre contrat");
    }
  });
});

describe("fichiers des captures", () => {
  it("chaque capture posée existe et ses dimensions déclarées sont celles du fichier", async () => {
    const PUBLIC = resolve(__dirname, "../../../../../../public");
    for (const c of Object.values(CAPTURES)) {
      if (!c) continue;
      // `metadata()` lève si le fichier n'existe pas.
      const { width, height } = await sharp(resolve(PUBLIC, `.${c.src}`)).metadata();
      expect({ src: c.src, largeur: width, hauteur: height }).toEqual({
        src: c.src,
        largeur: c.largeur,
        hauteur: c.hauteur,
      });
    }
  });
});

describe("interrupteur dans page.tsx", () => {
  const src = sansCommentaires(readFileSync(PAGE, "utf8"));
  it("le choix « Rejoindre l'équipe » passe d'abord ; la nouvelle landing vient après, en import dynamique", () => {
    const equipe = src.indexOf("interrupteurEquipeActif(CLES_EQUIPE.pageRejoindre)");
    const rendu2027 = src.indexOf('pageNouvelle("landing-apporteurs", locale)');
    expect(equipe).toBeGreaterThan(-1);
    expect(rendu2027).toBeGreaterThan(equipe);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/from\s+["']\.\/_v2027/);
  });
});

describe("feuille CSS", () => {
  const css = readFileSync(
    resolve(__dirname, "../../../../../../public/refonte/pages/landing-apporteurs.css"),
    "utf8",
  ).replace(/\/\*[\s\S]*?\*\//g, "");
  it("aucun hex, aucun rgba ; toutes les règles sous .p27", () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    const selecteurs = [...css.matchAll(/(?:^|})\s*([^{}@]+)\{/g)].map((m) => m[1]!.trim());
    for (const s of selecteurs) {
      for (const part of s.split(",")) expect(part.trim().startsWith(".p27"), part).toBe(true);
    }
  });
});
