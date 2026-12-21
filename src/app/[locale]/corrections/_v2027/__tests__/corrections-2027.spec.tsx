/**
 * Corrections v2027 : garde des valeurs interdites, un seul H1, FAQ visible = FAQPage (même texte, typographie comprise),
 * typographie de la maquette (U+202F avant ? ! ; ; U+00A0 avant : et » et après «), liens existants, interrupteur,
 * aucun JS client nouveau. La clé « corrections » n'est allumée nulle part : le spec rend le corps directement.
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

import * as contenu from "../contenu-2027";
import { CorpsCorrections2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

function rendu(): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="fr" messages={{}}>
      <CorpsCorrections2027 />
    </NextIntlClientProvider>,
  );
}
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');
const net = (x: string) => x.replace(/[ \t\r\n]+/g, " ").trim();

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(20);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("aucun prix, aucune durée, aucun délai de réponse ou de correction tapés", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)/);
      expect(src, f).not.toMatch(/\b\d+\s?(?:h\b|heures?|jours?|min(?:utes?)?|mois|semaines?)/i);
    }
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of [
      "Corps.tsx",
      "contenu-2027.ts",
      "jsonld-2027.ts",
      "meta-2027.ts",
      "visuels.tsx",
    ]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });

  it("title ≤ 60 caractères, description ≤ 160, « En bref » de 30 à 45 mots", () => {
    expect(contenu.TITRE_META.length).toBeLessThanOrEqual(60);
    expect(contenu.DESCRIPTION_META.length).toBeLessThanOrEqual(160);
    const mots = contenu.EN_BREF.split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(30);
    expect(mots).toBeLessThanOrEqual(45);
    expect(contenu.EN_BREF).toContain("Axion-IA.com");
  });

  it("typographie : aucune espace ordinaire avant ? ! ; : » ni après «", () => {
    const src = sansCommentaires(lire("contenu-2027.ts")).replace(/^.*mailto:.*$/m, "");
    expect(src).not.toMatch(/[^\s] [?!;:»]/);
    expect(src).not.toMatch(/« /);
    expect(src).toMatch(/\u202f[?!;]|\u00a0[:»]/);
  });
});

describe("rendu du corps", () => {
  it("un seul H1 de la fiche, marqueur data-refonte, feuilles de la page, aucun « main » imbriqué", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = net(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]));
    expect(h1).toBe("Corrections : signalez-nous une erreur");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="corrections"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/methodo-transparence.css");
    expect(html).toContain("/refonte/pages/charte-corrections.css");
  });

  it("les H2 de la FICHE-SEO, dans l'ordre", () => {
    const h2 = [...rendu().matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) =>
      net(m[1]!.replace(/<[^>]+>/g, "")),
    );
    expect(h2).toEqual([
      "Après votre signalement : 4 étapes",
      "Ce qui est une correction",
      "Une correction se voit",
      "Questions sur les corrections",
      "Vous avez repéré une erreur ?",
    ]);
  });

  it("le texte rendu ne porte aucune valeur interdite du registre", () => {
    expect(trouverInterdits(net(texteDe(rendu())))).toEqual([]);
  });

  it("mots interdits en clair : Qualiopi, certifié, garanti, offert, Grenoble, jeune entreprise, « Axion-IA » seul", () => {
    const t = net(texteDe(rendu()));
    expect(t).not.toMatch(
      /Qualiopi|certifi|garanti|offert|Grenoble|Diagnostic IA|jeune entreprise|entreprise récente/i,
    );
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("aucun délai chiffré de réponse ou de correction dans le texte rendu", () => {
    const t = net(texteDe(rendu()));
    expect(t).not.toMatch(/\b\d+\s?(?:h\b|heures?|jours?(?!\s*\w*\s*20)|ouvr)/i);
  });

  it("chaque lien interne est une page sur disque ou une redirection de next.config.ts", () => {
    const hrefs = [...rendu().matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes.length).toBeGreaterThan(3);
    for (const h of internes) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      expect(lienResolu(sansLocale), h).toBe(true);
    }
  });

  it("au plus 2 occurrences d'une même adresse dans la page", () => {
    const hrefs = [...rendu().matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const n = new Map<string, number>();
    for (const h of hrefs) n.set(h, (n.get(h) ?? 0) + 1);
    for (const [h, c] of n) expect(c, h).toBeLessThanOrEqual(2);
  });

  it("la barre des trois pages de confiance : la page courante n'est pas un lien", () => {
    const html = rendu();
    expect(html).toMatch(/<span aria-current="page">(?:<svg[\s\S]*?<\/svg>)?Corrections<\/span>/);
    expect(html).not.toContain('href="/fr/corrections"');
    for (const h of ["/fr/charte-editoriale", "/fr/transparence", "/fr/corrections"]) {
      if (h !== "/fr/corrections") expect(html, h).toContain(`href="${h}"`);
    }
  });

  it("la FAQ visible est exactement le FAQPage (4 questions, même texte)", () => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => net(texteDe(m[1]!)),
    );
    expect(visibles).toHaveLength(4);
    expect(visibles).toEqual(contenu.FAQ.map((x) => x.q));
    const faq = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => JSON.parse(m[1]!.replace(/&quot;/g, '"')))
      .flatMap((j) => (Array.isArray(j["@graph"]) ? j["@graph"] : [j]))
      .find((n: { "@type": string }) => n["@type"] === "FAQPage") as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    expect(faq.mainEntity.map((q) => q.name)).toEqual(contenu.FAQ.map((x) => x.q));
    expect(faq.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(contenu.FAQ.map((x) => x.r));
    const reponses = [
      ...html.matchAll(/<p class="p27-rep" data-faq-a="[^"]*">([\s\S]*?)<\/p>/g),
    ].map((m) => texteDe(m[1]!).trim());
    expect(reponses).toEqual(contenu.FAQ.map((x) => x.r));
    for (const x of contenu.FAQ) {
      const mots = x.r.split(/\s+/).length;
      expect(mots, x.q).toBeGreaterThanOrEqual(40);
      expect(mots, x.q).toBeLessThanOrEqual(60);
    }
    expect(html).toMatch(/<details name="faq-[a-z]+" open=""/);
  });

  it("JSON-LD : WebPage (speakable), FAQPage, BreadcrumbList ; pas d'Organization redéclarée ; date = mention de production", () => {
    const html = rendu();
    const brut = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => m[1]!)
      .join(" ");
    for (const t of ["WebPage", "FAQPage", "BreadcrumbList"])
      expect(brut, t).toContain(`"@type":"${t}"`);
    expect(brut).toContain("SpeakableSpecification");
    expect(brut).not.toContain('"@type":"Organization"');
    expect(brut).toContain(`"dateModified":"${contenu.DATE_MAJ_ISO}"`);
    expect(html).toContain(`<time dateTime="${contenu.DATE_MAJ_ISO}">`);
  });

  it("« Signaler une erreur » ouvre le message prérempli aux trois champs, deux fois, sans formulaire", () => {
    const html = rendu();
    const mails = [...html.matchAll(/href="(mailto:[^"]+)"/g)].map((m) =>
      m[1]!.replace(/&amp;/g, "&"),
    );
    expect(mails).toHaveLength(2);
    for (const m of mails) {
      expect(m).toBe(contenu.MAILTO_SIGNALER);
      expect(m.startsWith("mailto:corrections@axion-ia.com?subject=")).toBe(true);
      expect(decodeURIComponent(m)).toContain("Adresse de la page");
      expect(decodeURIComponent(m)).toContain("Source vérifiable");
    }
    expect(html).not.toMatch(/<form|<input|<textarea/);
  });

  it("l'exemple est dit fictif ; aucun délai de correction (aucune « 48 h »)", () => {
    const t = net(texteDe(rendu()));
    expect(t).toContain("Exemple fictif");
    expect(t).not.toMatch(/48|24\s?h|ouvrées/);
  });
});

describe("interrupteur et poids", () => {
  it('page.tsx : deux blocs pageNouvelle("corrections"…), import dynamique de _v2027, aucun import statique', () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("corrections"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).toContain('avecApercu("corrections"');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });

  it("l'ancien code suit les blocs, inchangé", () => {
    const src = readFileSync(PAGE, "utf8");
    expect(src).toContain("export default async function CorrectionsPage");
    expect(src).toContain("export const revalidate = 86400");
    expect(src).toContain('alternates: { fr: "/corrections", en: "/corrections" }');
  });
});
