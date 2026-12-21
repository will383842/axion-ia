// @vitest-environment node
/**
 * /fr/equipe/williams v2027 : le cadre du socle enveloppe la fiche SANS rien changer à son contenu. Les deux gabarits
 * (fondateur v2, collaborateur) gardent leurs textes, leur JSON-LD, la transparence IA, la section équipe et les
 * infographies ; un seul H1 ; un seul BreadcrumbList. La clé est allumée ICI par un mock, jamais dans `pages.ts`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => {
  process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
  return { v2: false, nouvelle: true };
});

vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: vi.fn(async () => etat.v2),
}));
vi.mock("@/lib/equipe/fondateur/contenu-provisoire", async (orig) => ({
  ...(await orig<typeof import("@/lib/equipe/fondateur/contenu-provisoire")>()),
  lireContenuFondateur: vi.fn(async () => ({ contenu: {}, majLe: null })),
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({
  InfographiesDeLaPage: ({ chemin }: { chemin: string }) => <div data-stub-infographies={chemin} />,
}));
vi.mock("@/lib/refonte/choix", async (orig) => ({
  ...(await orig<typeof import("@/lib/refonte/choix")>()),
  pageNouvelle: async () => etat.nouvelle,
}));
vi.mock("next-intl/server", async (orig) => ({
  ...(await orig<typeof import("next-intl/server")>()),
  setRequestLocale: () => undefined,
  getLocale: async () => "fr",
  getTranslations: async () => (cle: string) => `t:${cle}`,
}));
vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) => (
    <a href={href} {...(props as object)}>
      {children}
    </a>
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children?: ReactNode }) => (
    <a href={href} {...(props as object)}>
      {children}
    </a>
  ),
  usePathname: () => "/equipe/williams",
}));

import Page, { generateMetadata } from "../../page";
import { REFONTE } from "@/lib/refonte/pages";
import { lienResolu } from "../../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../../tests/unit/refonte/outils/garde-valeurs";

const params = Promise.resolve({ locale: "fr", slug: "williams" });

async function enHtml(arbre: ReactNode): Promise<string> {
  const { prelude } = await prerenderToNodeStream(arbre);
  let html = "";
  for await (const morceau of prelude) html += String(morceau);
  return html;
}
const rendre = async (nouvelle: boolean, v2: boolean) => {
  etat.nouvelle = nouvelle;
  etat.v2 = v2;
  return enHtml(await Page({ params }));
};
/** Le contenu de la fiche sans le cadre : tout ce qui suit le fil d'Ariane du socle. */
const sansCadre = (html: string) => html.replace(/<nav class="p27-fil"[\s\S]*?<\/nav>/, "");

beforeEach(() => {
  etat.nouvelle = true;
  etat.v2 = false;
});

for (const [nom, v2] of [
  ["gabarit collaborateur (repli)", false],
  ["page fondateur v2", true],
] as const) {
  describe(`/fr/equipe/williams v2027 — ${nom}`, () => {
    it("cadre du socle, fil d'Ariane du socle, un seul H1, un seul BreadcrumbList", async () => {
      const html = await rendre(true, v2);
      expect(html).toContain('data-refonte="2027"');
      expect(html).toContain('data-page="equipe-williams"');
      expect(html).toContain('<nav class="p27-fil"');
      expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
      expect((html.match(/"@type":"BreadcrumbList"/g) ?? []).length).toBe(1);
      expect(html).toContain("data-stub-infographies=");
    });

    it("le contenu de la fiche est celui d'aujourd'hui : même texte, même JSON-LD", async () => {
      const nouveau = await rendre(true, v2);
      const ancien = await rendre(false, v2);
      expect(ancien).not.toContain('data-refonte="2027"');
      const texte = (h: string) =>
        h
          .replace(/<style[\s\S]*?<\/style>/g, " ")
          .replace(/<script[\s\S]*?<\/script>/g, " ")
          .replace(/<link[^>]*>/g, "")
          .replace(/<nav[^>]*>[\s\S]*?<\/nav>/g, " ")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ");
      // Hors fil d'Ariane (dessiné autrement) et hors sections, le texte est le même mot pour mot.
      expect(texte(sansCadre(nouveau))).toBe(texte(ancien));
      const ld = (h: string) =>
        [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(
          (m) => m[1],
        );
      expect(ld(nouveau)).toEqual(ld(ancien));
    });

    it("liens internes (/fr/…) résolus", async () => {
      const html = await rendre(true, v2);
      for (const m of html.matchAll(/href="(\/fr[^"#?]*)"/g)) {
        const href = m[1]!.replace(/^\/fr/, "") || "/";
        expect(lienResolu(href) || href === "/", m[1]).toBe(true);
      }
    });
  });
}

describe("métadonnées et sources", () => {
  it("mêmes métadonnées ; noindex seulement en aperçu (clé encore « ancienne »)", async () => {
    etat.nouvelle = true;
    const nouvelles = await generateMetadata({ params });
    etat.nouvelle = false;
    const anciennes = await generateMetadata({ params });
    const { robots, ...reste } = nouvelles;
    const { robots: _anciennesRobots, ...anciennesSansRobots } = anciennes;
    expect(robots).toEqual({ index: false, follow: false });
    expect(reste).toEqual(anciennesSansRobots);
  });

  it("l'interrupteur reste éteint dans pages.ts", () => {
    expect(REFONTE.pages["equipe-williams"]).toBe("ancienne");
  });

  it("CadreWilliams : aucun « use client », aucune valeur interdite", () => {
    const src = readFileSync(resolve(__dirname, "../CadreWilliams.tsx"), "utf8");
    expect(src).not.toMatch(/["']use client["']/);
    expect(trouverInterdits(sansCommentaires(src).replace(/<[^>]+>/g, " "))).toEqual([]);
  });
});
