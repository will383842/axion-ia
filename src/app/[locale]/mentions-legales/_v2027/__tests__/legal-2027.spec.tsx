/**
 * Pages légales v2027 : AUCUN mot juridique changé (chaque titre et chaque corps de `legal.ts` se retrouve à
 * l'identique), ancres identiques à l'ancien gabarit, un seul H1, liens résolus, sommaire, feuille propre, aucun JS client,
 * garde des valeurs interdites sur les SOURCES du nouveau corps (le texte juridique de `legal.ts` n'est pas filtré : il fait loi).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

import { getLegal } from "@/content/legal";
import { REFONTE } from "@/lib/refonte/pages";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...r }: { href: string; children: ReactNode }) => (
    <a href={String(href)} {...r}>
      {children}
    </a>
  ),
}));

import { LegalPageTemplate } from "@/components/sections/LegalPageTemplate";
import { CorpsLegal2027, ancres } from "../CorpsLegal";

const DOSSIER = resolve(__dirname, "..");
const RACINE = resolve(__dirname, "../../../../../..");
const SLUGS = [
  "mentions-legales",
  "conditions-generales",
  "politique-confidentialite",
  "cookies",
  "reclamations",
  "reglement-interieur",
  "rgpd",
  "politique-deplacement",
] as const;

const decode = (s: string) =>
  s
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
const norm = (s: string) => s.replace(/[\s\u00a0\u202f]+/g, " ").trim();

function rendre(slug: (typeof SLUGS)[number]) {
  const p = getLegal(slug);
  const c = p.fr;
  const props = {
    isFr: true,
    title: c.title,
    ...(c.titleEm !== undefined ? { titleEm: c.titleEm } : {}),
    intro: c.intro,
    sections: c.sections,
    canonicalPath: p.pathFr,
    locale: "fr" as const,
    lastUpdated: "3 décembre 2026",
    lastUpdatedIso: "2026-12-03",
    preserveLineBreaks: slug === "conditions-generales",
    relatedLinks: [
      { href: "/conditions-generales", label: "Conditions générales" },
      { href: "/contact", label: "Contact" },
    ],
  };
  return { p, c, props, html: renderToStaticMarkup(<CorpsLegal2027 {...props} />) };
}

describe("règle d'or : aucun mot juridique changé", () => {
  for (const slug of SLUGS) {
    it(`${slug} : titre, intro, intitulés et corps de chaque rubrique repris à l'identique`, () => {
      const { c, html } = rendre(slug);
      const texte = norm(decode(html.replace(/<\/(p|h2|h1|li|summary)>/g, "$& ")));
      expect(texte).toContain(norm(c.intro));
      for (const s of c.sections) {
        expect(texte, s.title).toContain(norm(s.title));
        // chaque ligne du corps (les CGV numérotent un alinéa par ligne) se retrouve, mot pour mot
        for (const ligne of s.body.split("\n").filter((l) => l.trim() !== "")) {
          expect(texte, ligne.slice(0, 60)).toContain(norm(ligne));
        }
      }
    });

    it(`${slug} : mêmes ancres que l'ancien gabarit, un seul H1, tout le texte dans le HTML`, () => {
      const { c, props, html } = rendre(slug);
      const ancien = renderToStaticMarkup(
        <LegalPageTemplate
          isFr
          title={props.title}
          intro={props.intro}
          sections={props.sections}
        />,
      );
      const idsAncien = [...ancien.matchAll(/<section[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
      const idsNouveau = [...html.matchAll(/<section class="l-sec" id="([^"]+)"/g)].map(
        (m) => m[1],
      );
      expect(idsNouveau).toEqual(idsAncien);
      expect(idsNouveau).toEqual(ancres(c.sections));
      expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
      const voirAussi = html.includes('class="l-voir-t"') ? 1 : 0; // titre « Voir aussi » (h2 de la maquette)
      expect((html.match(/<h2[\s>]/g) ?? []).length).toBe(c.sections.length + 1 + voirAussi); // + l'appel final
      expect(html).not.toMatch(/display:\s*none/);
    });
  }

  it("les rubriques sont toutes dans le HTML, ouvertes (indexées, lisibles sans script)", () => {
    const { c, html } = rendre("conditions-generales");
    // Repliées au téléphone (comme la maquette), dépliées par la feuille dès 768 px : texte entier dans le HTML.
    expect((html.match(/<details>/g) ?? []).length).toBe(c.sections.length + 1); // + le sommaire
    expect(html).not.toMatch(/<details open/);
    expect(html).toContain('aria-label="Sommaire de la page"');
  });
});

describe("structure et liens", () => {
  it("tous les liens internes (/fr/…) correspondent à une page ou à une redirection", () => {
    for (const slug of SLUGS) {
      const { html } = rendre(slug);
      for (const m of html.matchAll(/href="(\/fr[^"#]*)"/g)) {
        const href = m[1]!.replace(/^\/fr/, "") || "/";
        expect(lienResolu(href) || href === "/", `${slug} : ${m[1]}`).toBe(true);
      }
    }
  });

  it("le JSON-LD WebPage est émis avec la date de mise à jour, et le fil d'Ariane liste Accueil puis la page", () => {
    const { html } = rendre("mentions-legales");
    expect(html).toContain('"@type":"WebPage"');
    expect(html).toContain('"dateModified":"2026-12-03"');
    expect(html).toContain('"@type":"BreadcrumbList"');
  });

  it("l'interrupteur reste éteint : clés legal, aide et aide-article à « ancienne »", () => {
    expect(REFONTE.pages.legal).toBe("ancienne");
    expect(REFONTE.pages.aide).toBe("ancienne");
    expect(REFONTE.pages["aide-article"]).toBe("ancienne");
  });
});

describe("sources", () => {
  const corps = readFileSync(resolve(DOSSIER, "CorpsLegal.tsx"), "utf8");
  it("aucun « use client », aucun prix ni valeur interdite dans le nouveau corps", () => {
    expect(corps).not.toMatch(/["']use client["']/);
    expect(trouverInterdits(sansCommentaires(corps).replace(/<[^>]+>/g, " "))).toEqual([]);
  });

  it("legal.css : le dépliage forcé en écran large est gardé par @supports (::details-content)", () => {
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/legal.css"), "utf8");
    const garde = css.indexOf("@supports selector(::details-content)");
    expect(garde).toBeGreaterThan(-1);
    for (const m of css.matchAll(/::details-content/g)) {
      if (m.index! < garde) {
        // seule mention avant la garde : le commentaire d'explication
        expect(css.lastIndexOf("/*", m.index!)).toBeGreaterThan(css.lastIndexOf("*/", m.index!));
      }
    }
    // le « − » (rubrique dépliée) n'est forcé que dans la même garde
    expect(css.slice(garde)).toMatch(/\.pl\s*\{/);
  });

  it("la feuille legal.css : tout sous .p27, aucun hex, aucun rgba", () => {
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/legal.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    const selecteurs = [...css.matchAll(/(?:^|})\s*([^{}@]+)\{/g)].map((m) => m[1]!.trim());
    for (const lot of selecteurs)
      for (const s of lot.split(",")) expect(s.trim().startsWith(".p27"), s).toBe(true);
  });

  it("le fichier de la page légale ne change pas les textes : aucune importation de legal.ts dans _v2027", () => {
    expect(corps).not.toMatch(/content\/legal/);
  });
});
