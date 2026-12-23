/**
 * Tableau SEO ancien / nouveau par route (hub + 13 pages), produit par script. Ne fait rien sans la variable
 * `TABLEAU_SEO_SORTIE` (chemin du fichier Markdown à écrire) :
 *   TABLEAU_SEO_SORTIE=/tmp/tableau.md npx vitest run "src/app/[locale]/sites-web-augmentes/_v2027/__tests__/tableau-seo.spec.tsx"
 * « Ancien » = `src/content/sites-web.ts` et le `page.tsx` actuel ; « nouveau » = `_v2027/`.
 */
import { writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { getSitesWeb } from "@/content/sites-web";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

import {
  HUB_DESCRIPTION_META,
  HUB_H1,
  HUB_TITRE_META,
  PAGES,
  SLUGS_GABARIT,
  faqHub,
} from "../contenu-2027";
import { jsonLdHub2027, jsonLdPage2027 } from "../jsonld-2027";

const sortie = process.env["TABLEAU_SEO_SORTIE"];
const types = (ld: ReadonlyArray<unknown>) =>
  ld.map((n) => String((n as { "@type"?: unknown })["@type"])).join(" + ");
const h1 = (h: { avant: string; accent: string; apres: string }) =>
  `${h.avant}${h.accent}${h.apres}`.replace(/\s+/g, " ").trim();
const liens = (html: string) =>
  new Set([...html.matchAll(/href="(\/fr[^"]*)"/g)].map((m) => m[1]!)).size;
const h2 = (html: string) =>
  [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)]
    .map((m) => m[1]!.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "’"))
    .join(" · ");

describe.skipIf(!sortie)("tableau SEO", () => {
  it("écrit le tableau ancien / nouveau", async () => {
    const { CorpsHub2027, CorpsGabarit2027 } = await import("../Corps");
    const l: string[] = [
      "| Route | Title | Description | H1 ancien → nouveau | H2 (nouveau) | FAQ ancien → nouveau | JSON-LD nouveau | Liens /fr distincts |",
      "|---|---|---|---|---|---|---|---|",
    ];
    const { carteHubSites } = await import("../CarteHubSites");
    const hub = renderToStaticMarkup(<CorpsHub2027 carte={await carteHubSites()} />);
    l.push(
      `| /fr/sites-web-augmentes | inchangé : ${HUB_TITRE_META} | **réécrite** (mot-clé principal, FICHE-SEO § A) : ${HUB_DESCRIPTION_META} | identique : ${h1(HUB_H1)} | ${h2(hub)} | ancienne FAQ du composant → ${faqHub().length} | ${types(jsonLdHub2027())} | ${liens(hub)} |`,
    );
    for (const slug of SLUGS_GABARIT) {
      const html = renderToStaticMarkup(<CorpsGabarit2027 slug={slug} />);
      const a = getSitesWeb(slug).fr;
      const ancienH1 = `${a.title} ${a.titleEm ?? ""} ${a.titleTail ?? ""}`
        .replace(/\s+/g, " ")
        .trim();
      l.push(
        `| /fr/sites-web-augmentes/${slug} | inchangé | inchangée | ${ancienH1} → ${h1(PAGES[slug].h1)} | ${h2(html)} | ${a.faqs.length} → ${PAGES[slug].faq.length} | ${types(jsonLdPage2027(PAGES[slug]))} | ${liens(html)} |`,
      );
    }
    writeFileSync(sortie!, l.join("\n") + "\n");
    expect(l.length).toBe(16);
  });
});
