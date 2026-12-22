/**
 * /fr/sous-processeurs v2027 : AUCUN fait changé (chaque sous-traitant, chaque finalité, chaque donnée, chaque
 * question de la FAQ se retrouvent à l'identique), un seul H1, toutes les fiches dans le HTML (cartes empilées, aucune
 * table à défiler), même JSON-LD, liens résolus. La clé est allumée ICI, par un mock, jamais dans `pages.ts`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { SUBPROCESSORS } from "@/content/subprocessors";
import { REFONTE } from "@/lib/refonte/pages";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

const { nouvelle } = vi.hoisted(() => ({ nouvelle: { actif: true } }));

vi.mock("next-intl/server", () => ({
  setRequestLocale: vi.fn(),
  getTranslations: async () => (cle: string) => cle,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : "/"}>{children}</a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/lib/refonte/choix", async (orig) => ({
  ...(await orig<typeof import("@/lib/refonte/choix")>()),
  pageNouvelle: async () => nouvelle.actif,
}));

import Page, { generateMetadata } from "../../page";

const DOSSIER = resolve(__dirname, "..");
const norm = (s: string) => s.replace(/[\s\u00a0\u202f]+/g, " ").trim();
const texteDe = (html: string) =>
  norm(
    html
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<\/(p|h1|h2|h3|h4|li|dt|dd|summary|span)>/g, "$& ")
      .replace(/<[^>]+>/g, "")
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&"),
  );

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));

describe("/fr/sous-processeurs v2027", () => {
  it("cadre du socle, un seul H1, toutes les fiches de la SSOT à l'identique, sans table", async () => {
    const html = await rendre();
    expect(html).toContain('data-refonte="2027"');
    expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
    expect(html).not.toMatch(/<table/);
    expect(html.replace(/<style[\s\S]*?<\/style>/g, "")).not.toMatch(
      /overflow-x|min-width:\s*\d{3,}px/,
    );
    const t = texteDe(html);
    expect(t).toContain("Sous-traitants & sous-processeurs");
    expect(html.match(/<article class="t-carte"/g)?.length).toBe(SUBPROCESSORS.length);
    for (const s of SUBPROCESSORS) {
      for (const x of [s.name, s.location, s.purposeFr, s.dataCategoriesFr, s.serversLocation])
        expect(t, `${s.name} : ${x}`).toContain(norm(x.replace(/`/g, ""))); // accents graves rendus en <code>
      if (s.documentationUrl)
        expect(html).toContain(`href="${s.documentationUrl.replace(/&/g, "&amp;")}"`);
    }
    for (const x of [
      "Comment lire cette liste",
      "Le cadre réglementaire",
      "Qu'est-ce qu'un sous-traitant (ou sous-processeur) au sens du RGPD ?",
      "Comment suis-je informé d'un changement de sous-traitant ?",
      "Transferts hors UE",
      "Décision d'adéquation",
      "Dernière mise à jour",
    ])
      expect(t, x).toContain(norm(x));
  });

  it("JSON-LD : CollectionPage, ItemList, FAQPage, un seul BreadcrumbList du même @id que la référence", async () => {
    const html = await rendre();
    for (const type of ["CollectionPage", "ItemList", "FAQPage"])
      expect(html, type).toContain(`"@type":"${type}"`);
    expect((html.match(/"@type":"BreadcrumbList"/g) ?? []).length).toBe(1);
    expect(html).toMatch(/"breadcrumb":\{"@id":"[^"]*\/fr\/sous-processeurs#breadcrumb"\}/);
    expect(html).toMatch(/"@id":"[^"]*\/fr\/sous-processeurs#breadcrumb"/);
  });

  it("liens internes résolus ; ancres du sommaire présentes", async () => {
    const html = await rendre();
    for (const m of html.matchAll(/href="(\/fr[^"#]*)"/g)) {
      const href = m[1]!.replace(/^\/fr/, "") || "/";
      expect(lienResolu(href) || href === "/", m[1]).toBe(true);
    }
    for (const m of html.matchAll(/href="#([^"]+)"/g)) expect(html, m[1]).toContain(`id="${m[1]}"`);
  });

  it("métadonnées : mêmes titre et description ; indexable une fois la clé allumée", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: "fr" }) });
    expect(JSON.stringify(meta.title)).toContain("Sous-traitants et sous-processeurs RGPD");
    expect(meta.robots).not.toEqual({ index: false, follow: false });
  });

  it("clé éteinte : ancien rendu, sans marqueur 2027", async () => {
    nouvelle.actif = false;
    const html = await rendre();
    nouvelle.actif = true;
    expect(html).not.toContain('data-refonte="2027"');
  });

  it("l'interrupteur est allumé dans pages.ts", () => {
    expect(REFONTE.pages["sous-processeurs"]).toBe("nouvelle");
  });
});

describe("sources", () => {
  it("aucun « use client », aucune valeur interdite, aucune classe bleue", () => {
    const src = readFileSync(resolve(DOSSIER, "CorpsSousProcesseurs.tsx"), "utf8");
    expect(src).not.toMatch(/["']use client["']/);
    expect(trouverInterdits(sansCommentaires(src).replace(/<[^>]+>/g, " "))).toEqual([]);
    expect(src).not.toMatch(/primary|blue/i);
  });
});
