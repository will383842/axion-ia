// @vitest-environment node
/**
 * G4 — Liens internes vers les pages commerciales, bloc discret.
 * Garde : trois liens, ancres variées d'une page à l'autre, jamais de prix, jamais de
 * préchargement de `/appel` (H2), mots interdits par la charte absents.
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    prefetch,
    children,
    className,
  }: {
    href: string;
    prefetch?: boolean;
    children: ReactNode;
    className?: string;
  }) =>
    createElement(
      "a",
      { href, className, "data-prefetch": prefetch === false ? "false" : "defaut" },
      children,
    ),
}));
vi.mock("@/components/layout/Container", () => ({
  Container: ({ children }: { children: ReactNode }) => createElement("div", null, children),
}));

import { LiensCommerciaux } from "../LiensCommerciaux";
import { toutesLesTournures, tournurePour } from "@/content/liens-commerciaux";

const rendre = (contexte: "article" | "guide" | "ville", slug: string) =>
  renderToStaticMarkup(createElement(LiensCommerciaux, { contexte, slug, depuis: contexte }));

describe("G4 — LiensCommerciaux", () => {
  it("pose trois liens : Journée IA, une page d'offre, le rendez-vous", () => {
    const html = rendre("article", "un-article");
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toHaveLength(3);
    expect(hrefs[0]).toBe("/journee-ia");
    expect(hrefs[2]).toMatch(/^\/appel\?rdv=diagnostic&amp;depuis=liens-article$/);
  });

  it("le lien vers /appel n'est jamais préchargé (H2), les autres gardent le défaut", () => {
    const html = rendre("guide", "un-guide");
    expect(html).toMatch(/href="\/appel[^"]*" class="[^"]*" data-prefetch="false"/);
    expect((html.match(/data-prefetch="false"/g) ?? []).length).toBe(1);
  });

  it("les ancres varient selon le slug (trois tournures par contexte)", () => {
    const ancres = new Set<string>();
    for (let i = 0; i < 60; i += 1) ancres.add(tournurePour("article", `slug-${i}`).journee.ancre);
    expect(ancres.size).toBe(3);
    // Stable : même slug, même tournure.
    expect(tournurePour("ville", "audit-lyon")).toBe(tournurePour("ville", "audit-lyon"));
  });

  it("aucun prix, aucun mot proscrit par la charte, aucune ancre vague", () => {
    for (const t of toutesLesTournures()) {
      const texte = [t.intro, t.journee.ancre, t.offre.ancre, t.rdv.ancre, ...t.liaisons].join(" ");
      expect(texte, texte).not.toMatch(/\d|€|euro/i);
      expect(texte, texte).not.toMatch(
        /grenoble|indépendant|aucun gain garanti|cliquez|en savoir plus/i,
      );
    }
  });

  it("les pages villes parlent de « partout en France »", () => {
    expect(rendre("ville", "audit-lyon").replace(/&#x27;|’/g, "'")).toMatch(
      /partout en France|chez vous|de votre secteur/,
    );
  });

  it("les trois pages branchent le bloc", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of [
      "src/app/[locale]/blog/[slug]/page.tsx",
      "src/app/[locale]/guides/[slug]/page.tsx",
      "src/components/sections/VilleServicePageTemplate.tsx",
    ]) {
      expect(readFileSync(f, "utf8"), f).toContain("<LiensCommerciaux");
    }
  });
});
