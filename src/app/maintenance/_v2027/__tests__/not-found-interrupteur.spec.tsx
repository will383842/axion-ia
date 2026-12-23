/**
 * 404 v2027 branchée dans `[locale]/not-found.tsx` : clé « erreur » éteinte = ancienne page ; nouvelle = corps de la
 * maquette et titre simple. Interrupteur par clé seule (constante de build) : aucune lecture de la locale ni de
 * l'aperçu admin, car la page est rendue à l'intérieur de routes statiques. Statut HTTP inchangé (catch-all non touché).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { sansCommentaires } from "../../../../../tests/unit/refonte/outils/garde-valeurs";

const etat = vi.hoisted(() => ({ valeur: "ancienne" as "ancienne" | "nouvelle" }));
vi.mock("@/lib/refonte/pages", async (importOriginal) => {
  const m = await importOriginal<typeof import("@/lib/refonte/pages")>();
  const pages = new Proxy(m.REFONTE.pages, {
    get: (cible, cle, recepteur) =>
      cle === "erreur" ? etat.valeur : Reflect.get(cible, cle, recepteur),
  });
  return { ...m, REFONTE: { ...m.REFONTE, pages } };
});
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string) => cle,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const RACINE = resolve(__dirname, "../../../../..");
const lire = (f: string) => sansCommentaires(readFileSync(resolve(RACINE, f), "utf8"));

/** La clé est lue une fois, au chargement du module : on le recharge pour chaque valeur. */
async function charger(valeur: "ancienne" | "nouvelle") {
  etat.valeur = valeur;
  vi.resetModules();
  return import("@/app/[locale]/not-found");
}

describe("clé « erreur » éteinte", () => {
  it("l'ancienne page est rendue, sans marqueur de refonte", async () => {
    const { default: LocaleNotFound } = await charger("ancienne");
    const html = renderToStaticMarkup(await LocaleNotFound());
    expect(html).not.toContain('data-refonte="2027"');
    expect(html).toContain("notFoundTitle");
  });

  it("les métadonnées de l'ancienne page : titre sans la marque (le gabarit du layout l'ajoute), noindex", async () => {
    const { metadata } = await charger("ancienne");
    expect(metadata).toEqual({
      title: "Page introuvable",
      robots: { index: false, follow: false },
      alternates: {},
    });
  });
});

describe("clé « erreur » allumée", () => {
  it("le corps de la maquette est rendu : un seul H1, recherche, quatre chemins", async () => {
    const { default: LocaleNotFound } = await charger("nouvelle");
    const html = renderToStaticMarkup(await LocaleNotFound());
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="erreur"');
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toMatch(/<form[^>]*action="\/fr\/recherche"/);
    expect(html.match(/class="err-tuile[ "]/g)).toHaveLength(4);
    expect(html).not.toContain("notFoundTitle");
  });

  it("titre simple (la marque vient du gabarit du layout), noindex, pas de canonique", async () => {
    const { metadata } = await charger("nouvelle");
    expect(metadata.title).toBe("Page introuvable");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toEqual({});
  });
});

describe("sources", () => {
  it("not-found.tsx : clé seule, aucune lecture dynamique, ancien rendu conservé", () => {
    const src = lire("src/app/[locale]/not-found.tsx");
    expect(src).toContain('(REFONTE.pages.erreur as ChoixRefonte) === "nouvelle"');
    // Une lecture de la locale ou de l'aperçu ici a rendu 500 au lieu de 404 dans une route statique.
    expect(src).not.toMatch(/getLocale|pageNouvelle|generateMetadata|cookies\(|headers\(/);
    expect(src).toContain('await import("../maintenance/_v2027/Corps404")');
    // Seul `meta-2027` (des chaînes, aucun composant) est importé statiquement.
    const statiques = src.match(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027[^"']*["']/gm) ?? [];
    expect(statiques).toHaveLength(1);
    expect(statiques[0]).toContain("../maintenance/_v2027/meta-2027");
    expect(src).toContain('t("notFoundTitle")');
  });

  it("le catch-all n'est pas touché : 404 réel par notFound(), rendu par requête", () => {
    const src = lire("src/app/[locale]/[...catchall]/page.tsx");
    expect(src).toContain("notFound();");
    expect(src).toContain('export const dynamic = "force-dynamic"');
    expect(src).not.toMatch(/_v2027|pageNouvelle/);
  });
});
