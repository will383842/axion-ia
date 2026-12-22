/**
 * 404 v2027 branchée dans `[locale]/not-found.tsx` : clé « erreur » éteinte = ancienne page ; nouvelle = corps de la
 * maquette et titre simple. Import dynamique seulement, statut HTTP inchangé (catch-all non touché).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { sansCommentaires } from "../../../../../tests/unit/refonte/outils/garde-valeurs";

const nouvelle = vi.hoisted(() => ({ valeur: false, appels: [] as unknown[][] }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: vi.fn(async (...a: unknown[]) => {
    nouvelle.appels.push(a);
    return nouvelle.valeur;
  }),
}));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr",
  getTranslations: async () => (cle: string) => cle,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import LocaleNotFound, { generateMetadata } from "@/app/[locale]/not-found";

const RACINE = resolve(__dirname, "../../../../..");
const lire = (f: string) => sansCommentaires(readFileSync(resolve(RACINE, f), "utf8"));

beforeEach(() => {
  nouvelle.valeur = false;
  nouvelle.appels.length = 0;
});

describe("clé « erreur » éteinte", () => {
  it("l'ancienne page est rendue, sans marqueur de refonte", async () => {
    const html = renderToStaticMarkup(await LocaleNotFound());
    expect(html).not.toContain('data-refonte="2027"');
    expect(html).toContain("notFoundTitle");
    expect(nouvelle.appels).toEqual([["erreur", "fr"]]);
  });

  it("les métadonnées de l'ancienne page sont rendues telles quelles", async () => {
    expect(await generateMetadata()).toEqual({
      title: "Page introuvable · Page not found · Axion-IA.com",
      robots: { index: false, follow: false },
      alternates: {},
    });
  });
});

describe("clé « erreur » allumée (ou aperçu admin)", () => {
  beforeEach(() => {
    nouvelle.valeur = true;
  });

  it("le corps de la maquette est rendu : un seul H1, recherche, quatre chemins", async () => {
    const html = renderToStaticMarkup(await LocaleNotFound());
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="erreur"');
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toMatch(/<form[^>]*action="\/fr\/recherche"/);
    expect(html.match(/class="err-tuile"/g)).toHaveLength(4);
    expect(html).not.toContain("notFoundTitle");
  });

  it("titre simple (la marque vient du gabarit du layout), noindex, pas de canonique", async () => {
    const m = await generateMetadata();
    expect(m.title).toBe("Page introuvable");
    expect(m.robots).toEqual({ index: false, follow: false });
    expect(m.alternates).toEqual({});
  });
});

describe("sources", () => {
  it("not-found.tsx : import dynamique seulement, ancien rendu conservé", () => {
    const src = lire("src/app/[locale]/not-found.tsx");
    expect(src.match(/pageNouvelle\("erreur", await getLocale\(\)\)/g)).toHaveLength(2);
    expect(src).toContain('await import("../maintenance/_v2027/Corps404")');
    expect(src).toContain('await import("../maintenance/_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    expect(src).toContain('t("notFoundTitle")');
  });

  it("le catch-all n'est pas touché : 404 réel par notFound(), rendu par requête", () => {
    const src = lire("src/app/[locale]/[...catchall]/page.tsx");
    expect(src).toContain("notFound();");
    expect(src).toContain('export const dynamic = "force-dynamic"');
    expect(src).not.toMatch(/_v2027|pageNouvelle/);
  });
});
