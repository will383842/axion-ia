/**
 * Transparence IA v2027 : garde des valeurs interdites, phrases sur les données tenues par `textesPagesIa` (suivent
 * l'annonce de l'enregistrement des rendez-vous), aucune formule « conforme à l'AI Act », un seul H1, FAQ visible = FAQPage,
 * liens finaux, interrupteur, aucun JS client nouveau.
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
import { textesPagesIa } from "@/content/visio-annonce-textes";

import * as contenu from "../contenu-2027";
import { CorpsTransparence2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

function rendu(): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="fr" messages={{}}>
      <CorpsTransparence2027 />
    </NextIntlClientProvider>,
  );
}
/** Apostrophe droite des textes tenus par `visio-annonce-textes.ts` ↔ apostrophe typographique rendue. */
const apo = (x: string) => x.replace(/'/g, "’");
const texteDe = (html: string) =>
  html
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
    expect(chaines.length).toBeGreaterThan(30);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("aucun prix, aucune durée, aucun délai de correction tapés (question 1 à Williams sans réponse)", () => {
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

  it("title ≤ 60 caractères, description ≤ 160, « En bref » ≤ 40 mots", () => {
    expect(contenu.TITRE_META.length).toBeLessThanOrEqual(60);
    expect(contenu.DESCRIPTION_META.length).toBeLessThanOrEqual(160);
    expect(contenu.EN_BREF.split(/\s+/).length).toBeLessThanOrEqual(40);
  });
});

describe("rendu du corps", () => {
  it("un seul H1 de la fiche, marqueur data-refonte, feuille de la page, aucun « main » imbriqué", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])
      .replace(/\s+/g, " ")
      .trim();
    expect(h1).toBe("Transparence IA : où nous utilisons l’IA");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="transparence"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/methodo-transparence.css");
  });

  it("les H2 de la FICHE-SEO, dans l'ordre (l'étiquette du héros en tête)", () => {
    const h2 = [...rendu().matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) =>
      texteDe(m[1]!.replace(/<\/?em[^>]*>/g, ""))
        .replace(/\s+/g, " ")
        .trim(),
    );
    expect(h2.slice(0, 5)).toEqual([
      "Étiquette de transparence",
      "Qui fait quoi : l’IA ou l’équipe",
      "Vos données et vos droits",
      "Nos engagements sur l’IA",
      "Questions sur l’IA",
    ]);
  });

  it("le texte rendu ne porte aucune valeur interdite du registre", () => {
    expect(trouverInterdits(texteDe(rendu()).replace(/\s+/g, " "))).toEqual([]);
  });

  it("jamais « conforme à l'AI Act », aucun nom de modèle ou d'éditeur, aucun jargon interne, fondateur non signé", () => {
    const brut = texteDe(rendu());
    // Le pied de production de la maquette nomme le responsable de la page : le contenu éditorial reste non signé.
    const t = brut.replace(/Rédigé par l’équipe[\s\S]*?Qui est derrière/, "");
    expect(brut).toContain("sous la responsabilité de Williams Jullin");
    expect(t).not.toMatch(
      /conforme à|OpenAI|GPT|Perplexity|Sonar|Hetzner|SSOT|\bADR\b|system prompt|générateurs/i,
    );
    expect(t).not.toMatch(/article\s*(?:26|52|53)|FRIA|downstream/i);
    expect(t).not.toMatch(/Williams|Jullin/);
    expect(t).toContain("article 50");
  });

  it("la relecture humaine est dite non systématique (FAQ)", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    expect(t).toContain("n’est pas systématique");
  });

  it("les phrases sur les données personnelles viennent de textesPagesIa (suivent l'annonce des rendez-vous)", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    // Avant l'annonce : phrases de la maquette ; après : celles de `textesPagesIa`, qui basculent sans retoucher la page.
    const actif = textesPagesIa("fr").trFaqLlm !== textesPagesIa("fr", false).trFaqLlm;
    if (actif) {
      expect(t).toContain(apo(textesPagesIa("fr").trDroitsIa));
      expect(t).toContain(apo(textesPagesIa("fr").trFaqLlm));
    } else {
      expect(t).toContain(
        "Les consignes envoyées aux modèles ne contiennent aucune donnée personnelle de visiteur",
      );
    }
  });

  it("les six droits RGPD, la CNIL, « Mes données »", () => {
    const html = rendu();
    const t = texteDe(html);
    for (const d of [
      "Accès",
      "rectification",
      "effacement",
      "opposition",
      "portabilité",
      "limitation",
    ]) {
      expect(t, d).toContain(d);
    }
    expect(t).toContain("CNIL");
    expect(html).toContain('href="/fr/mes-donnees"');
  });

  it("chaque lien interne est une page sur disque ou une redirection de next.config.ts", () => {
    const hrefs = [...rendu().matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes.length).toBeGreaterThan(5);
    for (const h of internes) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      expect(lienResolu(sansLocale), h).toBe(true);
    }
  });

  it("liens sortants de la FICHE-SEO : charte, corrections, mes données, confidentialité, sous-processeurs, contact", () => {
    const html = rendu();
    for (const h of [
      "/fr/charte-editoriale",
      "/fr/corrections",
      "/fr/mes-donnees",
      "/fr/politique-confidentialite",
      "/fr/sous-processeurs",
      "/fr/contact",
    ]) {
      expect(html, h).toContain(`href="${h}"`);
    }
  });

  it("la barre des trois pages de confiance : la page courante porte aria-current (maquette)", () => {
    const html = rendu();
    expect(html).toMatch(/<a [^>]*aria-current="page"[^>]*aria-label="Transparence IA"/);
    expect(html).toContain('<span class="ct" aria-hidden="true">Transparence</span>');
  });

  it("la FAQ visible est exactement le FAQPage (4 questions, même texte)", () => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(visibles).toHaveLength(4);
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
    const reponses = [...html.matchAll(/<p data-faq-a="[^"]*">([\s\S]*?)<\/p>/g)].map((m) =>
      texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(reponses.map(apo)).toEqual(contenu.FAQ.map((x) => apo(x.r)));
  });

  it("JSON-LD : WebPage (speakable), FAQPage, BreadcrumbList ; pas d'Organization redéclarée", () => {
    const brut = [
      ...rendu().matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => m[1]!)
      .join(" ");
    for (const t of ["WebPage", "FAQPage", "BreadcrumbList"])
      expect(brut, t).toContain(`"@type":"${t}"`);
    expect(brut).toContain("SpeakableSpecification");
    expect(brut).not.toContain('"@type":"Organization"');
  });
});

describe("interrupteur et poids", () => {
  it('page.tsx : deux blocs pageNouvelle("transparence"…), import dynamique de _v2027, aucun import statique', () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("transparence"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });

  it("l'ancien code suit les blocs, inchangé", () => {
    const src = readFileSync(PAGE, "utf8");
    expect(src).toContain("export default async function TransparencePage");
    expect(src).toContain("export const revalidate = 86400");
    expect(src).toContain('alternates: { fr: "/transparence", en: "/transparency" }');
  });
});

describe("étiquette : relecture humaine", () => {
  it("dit « sur signalement » (maquette) ; la FAQ précise « quand un contrôle bloque »", () => {
    const l = contenu.ETIQUETTE.lignes.map((x) => x.texte).join(" | ");
    expect(l).toContain("Relecture humaine sur signalement");
    expect(contenu.FAQ.map((x) => x.r).join(" ")).toContain("quand un contrôle bloque");
  });
});
