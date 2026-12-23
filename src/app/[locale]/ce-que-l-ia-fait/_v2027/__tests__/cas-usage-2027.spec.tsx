/**
 * « Ce que l'IA fait pour vous » (page d'ensemble) et ses trois cas pilotes, version 2027 : garde des valeurs interdites,
 * faits lus du code (prix, règle de remboursement), un seul H1, FAQ visible = FAQPage, liens vérifiés, feuilles sans hex,
 * aucun JavaScript client, interrupteur éteint (les clés `cas-usage-hub` et `cas-usage` restent à « ancienne »).
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { REGLE_REMBOURSEMENT, SEUIL_REMBOURSEMENT_EUR } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { REFONTE } from "@/lib/refonte/pages";

import * as hubContenu from "../contenu-2027";
import { CorpsCasUsageHub2027 } from "../Corps";
import { jsonLdCasUsageHub2027 } from "../jsonld-2027";
import * as tbContenu from "../../tableaux-de-bord-sans-excel/_v2027/contenu-2027";
import { CorpsTableauDeBord2027 } from "../../tableaux-de-bord-sans-excel/_v2027/Corps";
import { jsonLdTableauDeBord2027 } from "../../tableaux-de-bord-sans-excel/_v2027/jsonld-2027";
import * as emContenu from "../../trier-les-e-mails/_v2027/contenu-2027";
import { CorpsTriEmails2027 } from "../../trier-les-e-mails/_v2027/Corps";
import { jsonLdTriEmails2027 } from "../../trier-les-e-mails/_v2027/jsonld-2027";
import * as vlContenu from "../../veille-appels-d-offres/_v2027/contenu-2027";
import { CorpsVeilleAppelsOffres2027 } from "../../veille-appels-d-offres/_v2027/Corps";
import { jsonLdVeilleAppelsOffres2027 } from "../../veille-appels-d-offres/_v2027/jsonld-2027";

const RACINE = resolve(__dirname, "../../../../../..");
const FAMILLE = resolve(__dirname, "../..");

interface Contenu {
  CHEMIN: string;
  TITRE_META: string;
  DESCRIPTION_META: string;
  H1: string;
  EN_BREF: string;
  FAQ: ReadonlyArray<{ q: string; r: string }>;
}

interface Page {
  nom: string;
  dossier: string;
  page: string;
  feuille: string;
  cle: "cas-usage-hub" | "cas-usage";
  contenu: Contenu;
  Corps: () => React.JSX.Element;
  ld: () => ReadonlyArray<Record<string, unknown>>;
  depuis: string;
}

const PAGES: Page[] = [
  {
    nom: "hub",
    dossier: resolve(FAMILLE, "_v2027"),
    page: resolve(FAMILLE, "page.tsx"),
    feuille: "cas-usage-hub",
    cle: "cas-usage-hub",
    contenu: hubContenu,
    Corps: CorpsCasUsageHub2027,
    ld: jsonLdCasUsageHub2027,
    depuis: "ce-que-l-ia-fait",
  },
  {
    nom: "tableau de bord",
    dossier: resolve(FAMILLE, "tableaux-de-bord-sans-excel/_v2027"),
    page: resolve(FAMILLE, "tableaux-de-bord-sans-excel/page.tsx"),
    feuille: "cas-usage-tableau",
    cle: "cas-usage",
    contenu: tbContenu,
    Corps: CorpsTableauDeBord2027,
    ld: jsonLdTableauDeBord2027,
    depuis: "cas-tableau-de-bord",
  },
  {
    nom: "tri des e-mails",
    dossier: resolve(FAMILLE, "trier-les-e-mails/_v2027"),
    page: resolve(FAMILLE, "trier-les-e-mails/page.tsx"),
    feuille: "cas-usage-emails",
    cle: "cas-usage",
    contenu: emContenu,
    Corps: CorpsTriEmails2027,
    ld: jsonLdTriEmails2027,
    depuis: "cas-tri-emails",
  },
  {
    nom: "veille d'appels d'offres",
    dossier: resolve(FAMILLE, "veille-appels-d-offres/_v2027"),
    page: resolve(FAMILLE, "veille-appels-d-offres/page.tsx"),
    feuille: "cas-usage-veille",
    cle: "cas-usage",
    contenu: vlContenu,
    Corps: CorpsVeilleAppelsOffres2027,
    ld: jsonLdVeilleAppelsOffres2027,
    depuis: "cas-veille-appels-offres",
  },
];

const rendu = (p: Page) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="fr" messages={{}}>
      <p.Corps />
    </NextIntlClientProvider>,
  );
const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');
const net = (t: string) => t.replace(/\s+/g, " ").trim();
const lire = (chemin: string) => readFileSync(chemin, "utf8");

const PRIX = formatTierPrice(JOURNEE_IA_TIER, "fr");
/** Le prix calculé est lu de `pricing.ts` : la garde « 1 490 écrit en dur » vise les sources, pas la valeur rendue. */
const sansPrix = (t: string) => t.split(PRIX).join("{prix}").split(net(PRIX)).join("{prix}");

describe.each(PAGES)("$nom", (p) => {
  const html = rendu(p);
  const texte = net(texteDe(html));

  it("aucune valeur interdite dans les chaînes de contenu-2027.ts ni dans le texte rendu", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(p.contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(5);
    for (const c of chaines) expect(trouverInterdits(sansPrix(c)), c).toEqual([]);
    expect(trouverInterdits(sansPrix(texte))).toEqual([]);
  });

  it("interdits publics : « Axion-IA » toujours suivi de « .com », ni Qualiopi, ni certifié, ni garanti, ni offert, ni délai de rapport", () => {
    expect(texte).not.toMatch(/Axion-IA(?!\.com)/);
    expect(texte).not.toMatch(/qualiopi|certifi|garanti|offert|grenoble|diagnostic ia/i);
    expect(texte).not.toMatch(/jours? ouvr|délai du rapport|rapport (?:remis|sous)/i);
    const src = sansCommentaires(
      ["contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts", "Corps.tsx"]
        .map((f) => lire(resolve(p.dossier, f)))
        .join("\n"),
    );
    expect(src).not.toMatch(/Axion-IA(?!\.com)/);
    expect(src).not.toMatch(/Qualiopi|certifi[ée]|garanti|offert|Grenoble|Diagnostic IA/i);
  });

  it("aucun prix tapé : le prix et le seuil viennent des sources", () => {
    for (const f of ["contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts", "Corps.tsx"]) {
      const src = sansCommentaires(lire(resolve(p.dossier, f)));
      expect(src, f).not.toMatch(/1[\s\u00a0\u202f]?490|10[\s\u00a0\u202f]?000/);
    }
    expect(texte).toContain(net(PRIX));
    expect(texte).toContain(
      "de gains identifiés par an. Sinon, la journée est remboursée intégralement.",
    );
    expect(SEUIL_REMBOURSEMENT_EUR).toBe(10000);
    expect(texte).toContain(REGLE_REMBOURSEMENT.condition);
  });

  it("aucun « use client » ni JavaScript : feuille liée, marqueur de bascule, pas de balise principale imbriquée, pas de <script> exécutable", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts"]) {
      expect(lire(resolve(p.dossier, f)), f).not.toMatch(/["']use client["']/);
    }
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain(`data-page="${p.cle}"`);
    expect(html).toContain(`/refonte/pages/${p.feuille}.css`);
    expect(html).not.toContain(["<", "main"].join(""));
    expect(html).not.toMatch(/<script(?![^>]*application\/ld\+json)/);
  });

  it("un seul H1 : celui de la maquette ; « En bref » de 30 à 45 mots, visible, qui nomme Axion-IA.com", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = net(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]));
    expect(h1).toBe(p.contenu.H1);
    const mots = p.contenu.EN_BREF.split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(30);
    expect(mots).toBeLessThanOrEqual(45);
    expect(p.contenu.EN_BREF).toContain("Axion-IA.com");
    expect(texte).toContain(net(p.contenu.EN_BREF));
  });

  it("title ≤ 60 caractères avec la marque, description ≤ 160", () => {
    expect(p.contenu.TITRE_META.length).toBeLessThanOrEqual(60);
    expect(p.contenu.TITRE_META).toContain("Axion-IA.com");
    expect(p.contenu.DESCRIPTION_META.length).toBeLessThanOrEqual(160);
  });

  it("FAQ : 4 questions, la 1re ouverte, texte visible = FAQPage mot pour mot", () => {
    const visibles = [
      ...html.matchAll(/<details[^>]*name="faq(?:-hub)?"[^>]*>[\s\S]*?<\/details>/g),
    ].map((m) => m[0]);
    expect(visibles).toHaveLength(4);
    expect(visibles[0]).toMatch(/^<details[^>]*\sopen(?:=""|\s|>)/);
    for (const v of visibles.slice(1)) expect(v).not.toMatch(/^<details[^>]*\sopen(?:=""|\s|>)/);
    const reponses = visibles.map((v) =>
      net(
        v
          .match(/<p[^>]*>([\s\S]*?)<\/p>/)![1]!
          .replace(/<[^>]+>/g, "")
          .replace(/&#x27;|&#39;/g, "’"),
      ),
    );
    const questions = visibles.map((v) =>
      net(texteDe(v.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)![1]!)),
    );
    const faq = p.ld().find((n) => n["@type"] === "FAQPage") as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    expect(faq.mainEntity.map((q) => q.name)).toEqual(p.contenu.FAQ.map((x) => x.q));
    expect(faq.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(p.contenu.FAQ.map((x) => x.r));
    expect(questions).toEqual(p.contenu.FAQ.map((x) => net(x.q)));
    expect(reponses).toEqual(p.contenu.FAQ.map((x) => net(x.r)));
    for (const x of p.contenu.FAQ) {
      const mots = x.r.split(/\s+/).length;
      expect(mots, x.q).toBeGreaterThanOrEqual(35);
      expect(mots, x.q).toBeLessThanOrEqual(65);
    }
  });

  it("JSON-LD : ni Organization ni WebSite redéclarés, FAQPage et BreadcrumbList présents, adresses en https://axion-ia.com", () => {
    const types = p.ld().map((n) => n["@type"]);
    expect(types).toContain("FAQPage");
    expect(types).toContain("BreadcrumbList");
    expect(types).not.toContain("Organization");
    expect(types).not.toContain("WebSite");
    const brut = JSON.stringify(p.ld());
    expect(brut).toContain(`"https://axion-ia.com/fr${p.contenu.CHEMIN}`);
    expect(trouverInterdits(sansPrix(brut))).toEqual([]);
    expect(brut).not.toMatch(/reviewedBy/);
  });

  it("boutons d'appel : tous vers /fr/appel nu, emplacement dans l'événement (H10), pas plus de deux dans le corps", () => {
    const appels = [...html.matchAll(/href="(\/fr\/appel[^"]*)"/g)].map((m) => m[1]);
    expect(appels.length).toBeGreaterThanOrEqual(1);
    expect(appels.length).toBeLessThanOrEqual(2);
    for (const a of appels) expect(a).toBe("/fr/appel");
    expect(
      html.split(`plausible-event-name=Appel+clic plausible-event-depuis=${p.depuis}"`),
    ).toHaveLength(appels.length + 1);
  });

  it("micro-ligne d'appel (A13) et mention de production (A12) présentes, sans signature ni pastille", () => {
    expect(texte).toContain("Un échange, en visio ou par téléphone, gratuit et sans engagement.");
    expect(texte).toContain(
      "Rédigé par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de Williams Jullin, fondateur.",
    );
    expect(html).toContain('href="/fr/equipe/williams"');
    expect(html).toMatch(/<time dateTime="2026-12-19">19 décembre 2026<\/time>/);
    expect(texte).toContain(
      "Exemple type, sur données fictives : pas encore d’essai chez un client.",
    );
    expect(texte).not.toMatch(
      /Écrite par IA|Relue|Comment cette page est-elle produite|reviewedBy/,
    );
  });

  it("chaque lien interne est une page sur disque ou une redirection de next.config.ts", () => {
    const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes.length).toBeGreaterThan(4);
    for (const h of internes) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      expect(
        lienResolu(sansLocale) ||
          existsSync(resolve(FAMILLE, sansLocale.replace(/^\/ce-que-l-ia-fait\/?/, "") || ".")),
        h,
      ).toBe(true);
    }
  });

  it("page.tsx : deux blocs pageNouvelle, import dynamique de _v2027, aucun import statique", () => {
    const src = sansCommentaires(lire(p.page));
    expect(src.match(new RegExp(`pageNouvelle\\("${p.cle}"`, "g"))).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });

  it("feuille de la page : aucun hex, aucun rgba, toutes les règles sous .p27, 8 Ko gzip au plus", () => {
    const chemin = resolve(RACINE, `public/refonte/pages/${p.feuille}.css`);
    const css = lire(chemin);
    const corps = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(corps).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(/);
    expect(gzipSync(css).length).toBeLessThanOrEqual(8 * 1024);
    expect(corps).not.toMatch(/(^|\})\s*(?:html|body)\s*[{,]/);
    expect(corps).toContain(".p27");
  });
});

describe("hub : contenu propre à la page d'ensemble", () => {
  const html = rendu(PAGES[0]!);
  const texte = net(texteDe(html));

  it("H2 de la page d'ensemble et ancre #par-fonction conservée", () => {
    const h2 = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => net(texteDe(m[1]!)));
    expect(h2).toContain("Quelles tâches l’IA prépare-t-elle ?");
    expect(html).toContain('id="par-fonction"');
  });

  it("trois cas liés, aucun lien vers un cas non publié", () => {
    for (const h of [
      "/fr/ce-que-l-ia-fait/trier-les-e-mails",
      "/fr/ce-que-l-ia-fait/veille-appels-d-offres",
      "/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel",
    ]) {
      expect(html, h).toContain(`href="${h}"`);
    }
    const cas = [...html.matchAll(/href="(\/fr\/ce-que-l-ia-fait\/[^"#?]+)"/g)].map((m) => m[1]);
    expect(new Set(cas).size).toBe(3);
  });

  it("l'essai n'est dit qu'une fois, en pied ; les noms inventés sont annoncés", () => {
    expect(texte.match(/pas encore d’essai chez un client/g)).toHaveLength(1);
    expect(texte).toContain("sont inventés");
  });
});

describe("cas : fil d'Ariane et liens vers les autres cas", () => {
  it.each(PAGES.slice(1))(
    "$nom : fil Accueil › Ce que l’IA fait pour vous › cas, bloc prix sans bouton d'appel",
    (p) => {
      const html = rendu(p);
      expect(html).toContain('href="/fr/ce-que-l-ia-fait"');
      expect(html).toContain('href="/fr"');
      expect(html).toContain('aria-current="page"');
      const ld = p.ld().find((n) => n["@type"] === "BreadcrumbList") as {
        itemListElement: { name: string }[];
      };
      expect(ld.itemListElement.map((i) => i.name).slice(0, 2)).toEqual([
        "Accueil",
        "Ce que l’IA fait pour vous",
      ]);
      expect(html).toContain('href="/fr/conditions-generales"');
      expect(net(texteDe(html))).toContain("Conditions : CGV art. 47");
    },
  );
});

describe("interrupteur : pages allumées (lot 3)", () => {
  it("les clés cas-usage-hub et cas-usage sont à « nouvelle », ensemble", () => {
    expect(REFONTE.pages["cas-usage-hub"]).toBe("nouvelle");
    expect(REFONTE.pages["cas-usage"]).toBe("nouvelle");
  });
});
