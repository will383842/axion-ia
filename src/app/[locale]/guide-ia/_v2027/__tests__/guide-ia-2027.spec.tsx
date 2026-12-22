/**
 * Guide IA entreprise v2027 : garde des valeurs interdites, faits du guide lus des sources, liens sur disque,
 * un seul H1, FAQ visible = FAQPage, formulaires réutilisés tels quels, interrupteur (page.tsx), aucun JS client nouveau.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { GUIDE_IA_PAGES } from "@/content/guide-ia";
import { textesPageGuide } from "@/content/guide-ia-page";
import { PREMIER_CONTACT } from "@/content/offre";

import * as contenu from "../contenu-2027";
import { jsonLdGuideIa2027 } from "../jsonld-2027";
import { CorpsGuideIa2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const T = textesPageGuide("fr");

const rendu = (): string =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="fr" messages={{}}>
      <CorpsGuideIa2027 />
    </NextIntlClientProvider>,
  );
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(40);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("aucun prix ni durée tapés dans les sources du nouveau corps", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)\b/);
      expect(src, f).not.toMatch(/\b\d+\s?min(?:utes?)?\b/i);
    }
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts"]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });
});

describe("faits du guide : lus dans la source, jamais retapés", () => {
  it("40 pages = le PDF, titre et description conservés", () => {
    expect(contenu.PAGES).toBe(GUIDE_IA_PAGES);
    expect(contenu.TITRE_META).toBe(T.meta.title);
    expect(contenu.DESCRIPTION_META).toBe(T.meta.description);
    expect(T.hero.titre).toBe(`Guide IA entreprise · ${GUIDE_IA_PAGES} pages`);
  });

  it("13 outils (4 + 9), 7 parties au sommaire (4 + 3), 4 aperçus, 4 parcours, 6 questions", () => {
    expect(contenu.OUTILS).toHaveLength(13);
    expect(contenu.OUTILS_VISIBLES).toHaveLength(4);
    expect(contenu.OUTILS_AUTRES).toHaveLength(9);
    expect(contenu.CHAPITRES).toHaveLength(7);
    expect(contenu.CHAPITRES_VISIBLES).toHaveLength(4);
    expect(contenu.CHAPITRES_AUTRES).toHaveLength(3);
    expect(contenu.APERCUS).toHaveLength(4);
    expect(contenu.PROFILS).toHaveLength(4);
    expect(contenu.FAQ_VISIBLES).toHaveLength(6);
  });
});

describe("rendu du corps", () => {
  it("un seul H1 « Guide IA entreprise : où l’IA vous fait gagner », marqueur data-refonte, aucun « main » imbriqué", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])
      .replace(/\s+/g, " ")
      .trim();
    expect(h1).toBe("Guide IA entreprise : où l’IA vous fait gagner");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="guide-ia"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/guide-ia.css");
  });

  it("le texte rendu ne porte aucune valeur interdite, ni « Score IA TPE-PME », ni durée de lecture", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(/TPE-PME|45 minutes|1 h 30|2 h\b|30 minutes/i);
    expect(t).toContain("Le Score IA");
  });

  it("le premier échange est celui de la maquette (aucune durée) : « gratuit et sans engagement »", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ").toLowerCase();
    expect(t).toContain("un échange, en visio ou par téléphone, gratuit et sans engagement");
    expect(t).not.toMatch(/\d+\s?(?:min|minutes|h)\b/);
    expect(PREMIER_CONTACT.length).toBeGreaterThan(10);
  });

  it("les deux formulaires et la barre du bas sont les îlots existants (mêmes attributs)", () => {
    const html = rendu();
    expect(html.match(/data-formulaire-guide/g)).toHaveLength(2);
    expect(html).toContain('id="recevoir"');
    expect(html).toContain('id="recevoir-bas"');
    expect(html).toContain('id="barre-guide"');
    expect(html).toContain('href="#recevoir"');
  });

  it("quatre pages d'aperçu et la couverture : dimensions réservées, texte alternatif, pas de déformation", () => {
    const html = rendu();
    const imgs = [...html.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
    expect(imgs).toHaveLength(6);
    for (const i of imgs) {
      expect(i, i).toMatch(/width="720"/);
      expect(i, i).toMatch(/height="1019"/);
      expect(i, i).toMatch(/alt="/);
    }
    expect(imgs.filter((i) => /alt=""/.test(i))).toHaveLength(0);
  });

  it("chaque lien interne est une page sur disque ou une redirection de next.config.ts", () => {
    const hrefs = [...rendu().matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes.length).toBeGreaterThan(5);
    for (const h of internes) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      expect(lienResolu(sansLocale), h).toBe(true);
    }
    const externes = hrefs.filter((h) => /^https?:/.test(h));
    expect(externes).toEqual([
      "https://www.insee.fr/fr/statistiques/9025878",
      "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
    ]);
  });

  it("un seul bouton d'appel, vers /fr/appel nu ; l'emplacement part dans l'événement (H10)", () => {
    const html = rendu();
    const appels = [...html.matchAll(/href="(\/fr\/appel[^"]*)"/g)].map((m) => m[1]);
    expect(appels).toEqual(["/fr/appel"]);
    expect(html).toContain('plausible-event-name=Appel+clic plausible-event-depuis=guide-ia"');
  });

  it("la FAQ visible est exactement le FAQPage (6 questions, même texte)", () => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(visibles).toHaveLength(6);
    const faq = jsonLdGuideIa2027()[2] as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    const sansEspaces = (x: string) => x.replace(/\s+/g, "");
    expect(faq.mainEntity.map((q) => sansEspaces(q.name))).toEqual(visibles.map(sansEspaces));
    const reponses = [...html.matchAll(/<p data-faq-a="[^"]*">([\s\S]*?)<\/p>/g)].map((m) =>
      texteDe(m[1]!),
    );
    expect(reponses.map(sansEspaces)).toEqual(
      faq.mainEntity.map((q) => sansEspaces(q.acceptedAnswer.text)),
    );
  });

  it("JSON-LD dans le HTML : WebPage, CreativeWork (40 pages, 7 chapitres, gratuit), FAQPage, fil d'Ariane", () => {
    const html = rendu();
    const types = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => m[1]!)
      .join(" ");
    for (const t of ["WebPage", "CreativeWork", "FAQPage", "BreadcrumbList"]) {
      expect(types, t).toContain(`"@type":"${t}"`);
    }
    expect(types).toContain(`"numberOfPages":${GUIDE_IA_PAGES}`);
    expect(types).toContain('"price":"0"');
    expect(types.match(/"@type":"Chapter"/g)).toHaveLength(7);
    expect(types).not.toMatch(/aggregateRating|"review"/);
  });
});

describe("métadonnées et interrupteur", () => {
  it('page.tsx : deux blocs pageNouvelle("guide-ia"…), import dynamique de _v2027, aucun import statique', () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("guide-ia"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });

  it("les métadonnées gardent le hreflang anglais de l'ancienne page", () => {
    expect(lire("meta-2027.ts")).toContain('en: "/ai-guide"');
    expect(sansCommentaires(readFileSync(PAGE, "utf8"))).toContain('en: "/ai-guide"');
  });
});
