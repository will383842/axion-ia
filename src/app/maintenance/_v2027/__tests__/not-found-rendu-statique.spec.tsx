/**
 * @vitest-environment node
 *
 * Rendu SERVEUR de la 404 dans une page statique ou ISR, interrupteur « erreur » éteint puis allumé.
 *
 * Next résout les métadonnées avant le `setRequestLocale()` du layout. À ce moment next-intl lit la langue dans
 * `headers()`, ce qu'une page statique interdit : 500 au lieu de 404 sur `/fr/presse/jamais-existe-xyz` (CI 51100954935).
 * La doublure ci-dessous reproduit cet ordre : toute lecture de la langue avant le layout échoue.
 */
import type { Metadata } from "next";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ layoutRendu: false, erreur: "ancienne" }));

vi.mock("next-intl/server", () => {
  const lireLangue = () => {
    if (!etat.layoutRendu) {
      throw new Error("Page changed from static to dynamic at runtime, reason: headers");
    }
    return "fr";
  };
  return {
    getLocale: async () => lireLangue(),
    getTranslations: async () => {
      lireLangue();
      return (cle: string) => cle;
    },
  };
});
// Visiteur sans cookie d'aperçu.
vi.mock("next/headers", () => ({ draftMode: async () => ({ isEnabled: false }) }));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/refonte/pages", async (original) => {
  const vrai = await original<typeof import("@/lib/refonte/pages")>();
  return {
    ...vrai,
    REFONTE: {
      ...vrai.REFONTE,
      pages: {
        ...vrai.REFONTE.pages,
        get erreur() {
          return etat.erreur;
        },
      },
    },
  };
});
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

/** Module rechargé (la clé est lue à l'import) ; métadonnées résolues comme Next, constante ou fonction. */
async function charger(cle: string) {
  etat.erreur = cle;
  etat.layoutRendu = false;
  vi.resetModules();
  const page: {
    default: () => Promise<React.ReactElement>;
    metadata?: Metadata;
    generateMetadata?: () => Promise<Metadata>;
  } = await import("@/app/[locale]/not-found");
  return { ...page, meta: page.generateMetadata ? await page.generateMetadata() : page.metadata };
}

describe.each([
  {
    cle: "ancienne",
    titre: "Page introuvable · Page not found · Axion-IA.com",
    refonte: false,
  },
  { cle: "nouvelle", titre: "Page introuvable", refonte: true },
])("404 dans une page statique, clé « erreur » à « $cle »", ({ cle, titre, refonte }) => {
  it("les métadonnées se résolvent avant le layout, sans lire les en-têtes", async () => {
    const { meta } = await charger(cle);
    expect(meta?.title).toBe(titre);
    expect(meta?.robots).toEqual({ index: false, follow: false });
  });

  it("le corps se rend côté serveur, sans erreur", async () => {
    const { default: LocaleNotFound } = await charger(cle);
    etat.layoutRendu = true; // le layout a posé la langue avant de rendre ses enfants
    const html = renderToStaticMarkup(await LocaleNotFound());
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html.includes('data-refonte="2027"')).toBe(refonte);
  });
});
