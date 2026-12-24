/**
 * Landing apporteurs v2027 : garde des valeurs interdites, argent lu des sources (commission = pricing.ts, primes =
 * primes-2027.ts), vocabulaire du lexique, liens finaux, un seul H1, FAQ visible = FAQPage, JobPosting conservé,
 * interrupteur (page.tsx : après le choix équipe, import dynamique), aucun JavaScript client, feuille sans hex.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";

import { lienResolu, pageSurDisque } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { COMMISSION_FORMATION_PAR_JOURNEE_EUR } from "@/content/pricing";
import { lireDepuis } from "@/server/calendly/choix-rendez-vous";

import * as contenu from "../contenu-2027";
import { CAPTURES } from "../captures-2027";
import { jsonLdLandingApporteurs2027 } from "../jsonld-2027";
import { PALIERS_DU_MOIS, PREMIERS_PAS } from "../primes-2027";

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

  it("« à titre indicatif » près de chaque montant : premier écran, primes, commission, FAQ (23/12/2026)", async () => {
    const html = await rendu();
    const section = (debut: string) => {
      const i = html.indexOf(debut);
      expect(i, debut).toBeGreaterThan(-1);
      return html.slice(i, html.indexOf("</section>", i));
    };
    for (const debut of ['class="lap-hero"', 'id="primes"']) {
      const bloc = section(debut);
      // Texte court (mobile) ET texte long (bureau) : la mention est visible aux deux largeurs.
      for (const classe of ["lap-m", "lap-d"]) {
        const m = bloc.match(new RegExp(`<span class="${classe}">([^<]*)</span>`));
        expect(m?.[1], `${debut} ${classe}`).toMatch(/à titre indicatif/);
      }
    }
    expect(html).toMatch(/aria-label="[^"]*€[^"]*à titre indicatif"/);
    expect(texteDe(section('id="commission"'))).toContain("à titre indicatif");
    expect(contenu.FAQ.find((f) => f.q.startsWith("Combien"))!.r).toMatch(/À titre indicatif/);
    expect(contenu.HERO.court.length).toBeLessThanOrEqual(60);
    expect(contenu.PRIMES.court.length).toBeLessThanOrEqual(60);
  });

  it("aucun montant tapé dans les sources du corps : tout vient de pricing.ts ou de primes-2027.ts", () => {
    for (const f of SOURCES) {
      expect(sansCommentaires(lire(f)), f).not.toMatch(
        /\b(?:500|150|600|700|900|2[\s\u00a0\u202f]?000|1[\s\u00a0\u202f]?[46]90)\b/,
      );
    }
  });

  it("aucun JavaScript client dans _v2027", () => {
    for (const f of [...SOURCES, "primes-2027.ts", "captures-2027.ts"]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });
});

describe("l'argent", () => {
  it("la commission rendue est celle de pricing.ts ; les primes sont celles du plan des challenges", async () => {
    const t = texteDe(await rendu());
    expect(t).toContain(
      `${COMMISSION_FORMATION_PAR_JOURNEE_EUR.toLocaleString("fr-FR")} € HT`.replace(/\s+/g, " "),
    );
    expect(PREMIERS_PAS).toEqual({ journees: 4, jours: 120, parJourneeEur: 150, maxEur: 600 });
    expect(PALIERS_DU_MOIS.map((p) => [p.journees, p.montantEur])).toEqual([
      [2, 150],
      [6, 600],
      [10, 2000],
    ]);
    expect(t).toContain(
      "600 € HT au plus, à 150 € HT par Journée, jusqu’à 4 Journées, dans vos 120 premiers jours",
    );
    expect(t).toContain("150 € HT à 2 Journées, 600 € HT à 6 Journées, 2 000 € HT à 10 Journées");
    expect(t).toContain("les mêmes paliers, chaque mois");
  });

  it("les paliers croissent ; un palier est un total, jamais une somme", async () => {
    for (let i = 1; i < PALIERS_DU_MOIS.length; i++) {
      expect(PALIERS_DU_MOIS[i]!.journees).toBeGreaterThan(PALIERS_DU_MOIS[i - 1]!.journees);
      expect(PALIERS_DU_MOIS[i]!.montantEur).toBeGreaterThan(PALIERS_DU_MOIS[i - 1]!.montantEur);
    }
    const t = texteDe(await rendu());
    expect(t).toContain("seul le plus haut palier atteint est payé");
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
    const t = texteDe(await rendu());
    expect(t).not.toMatch(/\b700\b|12 mois|\b250\b|30 ?%|15 ?%/);
  });
});

describe("vocabulaire et conformité", () => {
  it("le texte rendu ne porte aucune valeur interdite du registre ni mot proscrit du lexique", async () => {
    const t = texteDe(await rendu());
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(
      /parrain|présenter un contact|challenge|objectif|classement|performance|recrut/i,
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
      expect(lienResolu(sansLocale), h).toBe(true);
    }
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
