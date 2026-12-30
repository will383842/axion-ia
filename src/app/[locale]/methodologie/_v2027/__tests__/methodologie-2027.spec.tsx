/**
 * Méthodologie v2027 : garde des valeurs interdites, faits lus du code (délai du rapport, seuil, Bras droit IA), un seul H1,
 * FAQ visible = FAQPage, HowTo sans durée ni coût, liens finaux, interrupteur, aucun JS client nouveau.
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
import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { REGLE_REMBOURSEMENT, SEUIL_REMBOURSEMENT_EUR } from "@/content/journee-ia-commun";

import * as contenu from "../contenu-2027";
import { FAQ_RETROUVEE_METHODE } from "../faq-retrouvee-2027";
import { jsonLdMethodologie2027 } from "../jsonld-2027";
import { CorpsMethodologie2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

function rendu(): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="fr" messages={{}}>
      <CorpsMethodologie2027 />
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

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(40);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("aucun prix, aucune durée, aucun délai de mise en place tapés dans le nouveau corps", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)/);
      // « sur 12 mois » (période du chiffrage des gains, registre § 2) est la seule durée permise.
      expect(src.replace(/12 mois/g, ""), f).not.toMatch(
        /\b\d+\s?(?:min(?:utes?)?|mois|semaines?|heures?)\b/i,
      );
      expect(src, f).not.toMatch(/\bP\d+[DWM]\b|totalTime|estimatedCost/);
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

  it("title ≤ 60 caractères, description ≤ 160, marque dans le titre", () => {
    expect(contenu.TITRE_META.length).toBeLessThanOrEqual(60);
    expect(contenu.DESCRIPTION_META.length).toBeLessThanOrEqual(160);
    expect(contenu.TITRE_META).toContain("Axion-IA.com");
  });

  it("« En bref » : 40 mots au plus", () => {
    expect(contenu.EN_BREF.split(/\s+/).length).toBeLessThanOrEqual(40);
  });
});

describe("faits lus du code, jamais retapés", () => {
  it("rapport : aucun délai annoncé ; seuil : celui de la règle de remboursement", () => {
    expect(contenu.TEMPS[1].detail).not.toMatch(/jours ouvrés/);
    expect(SEUIL_REMBOURSEMENT_EUR).toBe(10000);
    expect(contenu.REGLE.phrase).toMatch(
      /^Au moins 10[\s\u00a0\u202f]000 €\u00a0HT de gains identifiés par an\.$/,
    );
  });

  it("Bras droit IA : la phrase validée de bras-droit-ia.ts, mot pour mot, aucune fonction", () => {
    expect(contenu.BRAS_DROIT.phrase).toBe(BRAS_DROIT_IA.ligne);
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    expect(t).toContain(BRAS_DROIT_IA.ligne);
    expect(trouverInterdits(t)).toEqual([]);
  });

  it("l'intervenant est « un spécialiste de l'équipe », jamais le fondateur", () => {
    const t = texteDe(rendu());
    expect(t).toContain("Un spécialiste de l’équipe Axion-IA.com");
    // Le pied de production de la maquette nomme le responsable de la page (pas l'intervenant) : on l'écarte.
    const sansPied = t.replace(/Rédigé par l’équipe[\s\S]*?Qui est derrière/, "");
    expect(sansPied).not.toMatch(/Williams|Jullin/);
    expect(t).toContain("sous la responsabilité de Williams Jullin");
  });
});

describe("rendu du corps", () => {
  it("un seul H1 de la fiche, marqueur data-refonte, feuille de la page, aucun « main » imbriqué", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])
      .replace(/\s+/g, " ")
      .trim();
    expect(h1).toBe("Notre méthode : de l’audit aux gains mesurés");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="methodologie"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/methodo-transparence.css");
  });

  it("les cinq H2 de la FICHE-SEO, dans l'ordre", () => {
    const h2 = [...rendu().matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) =>
      texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(h2.slice(0, 5)).toEqual([
      "Les 4 temps de la méthode",
      "Chaque gain se calcule",
      "Le Bras droit IA, votre assistant intelligent",
      "Notre façon de travailler",
      "Questions sur la méthode",
    ]);
  });

  it("le texte rendu ne porte aucune valeur interdite du registre", () => {
    expect(trouverInterdits(texteDe(rendu()).replace(/\s+/g, " "))).toEqual([]);
  });

  it("aucun trio, aucun cas concret, aucun avis, aucun nom de modèle ou d'éditeur", () => {
    const t = texteDe(rendu());
    expect(t).not.toMatch(/cas concrets|OpenAI|GPT|Perplexity|Hetzner|ROI\b|senior|P0-/i);
  });

  it("règle de remboursement : phrase, « intégralement », condition renvoyant aux CGV art. 47.10", () => {
    const html = rendu();
    const t = texteDe(html).replace(/\s+/g, " ");
    expect(t).toContain("de gains identifiés par an.");
    expect(t).toContain("la journée est remboursée intégralement.");
    expect(html).toContain('href="/fr/conditions-generales#article-47"');
    expect(t).toContain("CGV, art. 47.10");
    expect(contenu.REGLE.presence).toBe(REGLE_REMBOURSEMENT.condition);
    expect(t).toContain(REGLE_REMBOURSEMENT.condition.replace(/\s+/g, " "));
    expect(t).not.toMatch(/garanti|satisfait ou rembours/i);
  });

  it("aucune phrase sur des données anonymisées (la page n'en promet pas)", () => {
    const t = texteDe(rendu());
    expect(t).not.toMatch(/anonymis/i);
  });

  it("le « 4 » du schéma porte sa propre case, sur la case (pas sur un frère de cercle)", () => {
    const css = readFileSync(
      resolve(process.cwd(), "public/refonte/pages/methodo-transparence.css"),
      "utf8",
    );
    expect(css).not.toMatch(/\.mt-tuile--fin\s*[+~]/);
    expect(css).toMatch(
      /\.mt-tuile--fin \.mt-tuile-fond\s*\{[^}]*fill:\s*var\(--color-pep-jaune-clair\)/,
    );
    const html = rendu();
    const fins = [
      ...html.matchAll(/<g class="mt-tuile mt-tuile--fin">([\s\S]*?<\/text>)\s*<text/g),
    ];
    expect(fins).toHaveLength(1);
    expect(texteDe(fins[0]![1]!).replace(/\s+/g, "")).toBe("4");
  });

  it("dessins de la maquette : schéma à 4 cases, une illustration par temps, le Bras droit, tous décoratifs", () => {
    const html = rendu();
    expect(html.match(/<g class="mt-tuile(?: mt-tuile--fin)?">/g)).toHaveLength(4);
    expect(html.match(/<svg class="mt-scene"/g)).toHaveLength(contenu.TEMPS.length);
    expect(html.match(/<svg class="mt-espace"/g)).toHaveLength(1);
    for (const [svg] of html.matchAll(/<svg\b[^>]*>/g)) expect(svg).toContain('aria-hidden="true"');
  });

  it("un seul appel en bas : le bandeau de nuit commun", () => {
    const html = rendu();
    expect(html.match(/class="p27-nuit"/g)).toHaveLength(1);
    expect(html).not.toContain("data-appel-final");
  });

  it("deux boutons d'appel au plus, tous vers /fr/appel nu ; l'emplacement part dans l'événement (H10)", () => {
    const html = rendu();
    const appels = [...html.matchAll(/href="(\/fr\/appel[^"]*)"/g)].map((m) => m[1]);
    expect(appels.length).toBeLessThanOrEqual(2);
    for (const a of appels) expect(a).toBe("/fr/appel");
    expect(html).toContain('plausible-event-name=Appel+clic plausible-event-depuis=methodologie"');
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

  it("liens sortants de la FICHE-SEO : Journée IA, mise en place, appel, CGV 47", () => {
    const html = rendu();
    for (const h of [
      "/fr/journee-ia",
      "/fr/implementation",
      "/fr/appel",
      "/fr/conditions-generales#article-47",
    ]) {
      expect(html, h).toContain(`href="${h}`);
    }
  });

  it("la FAQ visible est exactement le FAQPage (7 questions en haut, 1 remise en bas, même texte)", () => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(visibles).toHaveLength(8);
    // La 8e est dans le bloc replié du bas de page (refonte GEO lot 3), après le dernier écran.
    expect(html.indexOf("data-faq-retrouvee")).toBeGreaterThan(html.indexOf('id="appel-final"'));
    expect(visibles.at(-1)).toContain("Quelles sont les étapes de la méthodologie");
    const bloc = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => JSON.parse(m[1]!.replace(/&quot;/g, '"')))
      .flatMap((j) => (Array.isArray(j["@graph"]) ? j["@graph"] : [j]))
      .find((n: { "@type": string }) => n["@type"] === "FAQPage") as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    const toutes = [...contenu.FAQ, ...FAQ_RETROUVEE_METHODE];
    expect(bloc.mainEntity.map((q) => q.name)).toEqual(toutes.map((x) => x.q));
    expect(bloc.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(toutes.map((x) => x.r));
    const reponses = [
      ...html.matchAll(/<p(?: class="p27-rep")? data-faq-a="[^"]*">([\s\S]*?)<\/p>/g),
    ].map((m) => texteDe(m[1]!).replace(/\s+/g, " ").trim());
    expect(reponses).toEqual(toutes.map((x) => x.r));
  });

  it("JSON-LD : WebPage, Article, HowTo (4 étapes visibles, sans durée ni coût), FAQPage, BreadcrumbList", () => {
    const html = rendu();
    const brut = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => m[1]!)
      .join(" ");
    for (const t of ["WebPage", "Article", "HowTo", "FAQPage", "BreadcrumbList"]) {
      expect(brut, t).toContain(`"@type":"${t}"`);
    }
    expect(brut).not.toMatch(/totalTime|estimatedCost|"Organization"/);
    const howTo = jsonLdMethodologie2027()[2] as { step: { name: string }[] };
    expect(howTo.step.map((s) => s.name)).toEqual(contenu.TEMPS.map((t) => t.nom));
    const t = texteDe(html);
    for (const s of contenu.TEMPS) expect(t).toContain(s.nom);
  });
});

describe("interrupteur et poids", () => {
  it('page.tsx : deux blocs pageNouvelle("methodologie"…), import dynamique de _v2027, aucun import statique', () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("methodologie"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });

  it("aucune URL, aucun nom d'export de l'ancienne page n'est modifié : l'ancien code suit les blocs", () => {
    const src = readFileSync(PAGE, "utf8");
    expect(src).toContain("export default async function MethodologyPage");
    expect(src).toContain('path: "/methodologie"');
    expect(src).toContain("buildHowToJsonLd");
  });
});
