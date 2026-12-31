// @vitest-environment node
/** Balise `<title>` d'une fiche : 60 signes au plus, marque comprise, jamais de mot coupé. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock("@/lib/knowledge/public-fetch", () => ({ fetchPublicKbBySlug: m.fetch }));
vi.mock("@/lib/knowledge/slug-history", () => ({ findRedirectFromHistory: vi.fn() }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => true,
  avecApercu: (_cle: string, meta: unknown) => meta,
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/i18n/routing", () => ({
  routing: { locales: ["fr", "en"] },
  STATIC_LOCALES: ["fr", "en"],
}));
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async () => (k: string) => k,
}));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), permanentRedirect: vi.fn() }));

import { generateMetadata } from "../page";
import { TITRE_PAGE_MAX, titreDePage } from "../titre-de-page";

const MARQUE = "Axion-IA.com";
const SUFFIXE = ` · ${MARQUE}`;

const TITRES = [
  "Part des entreprises françaises de dix salariés et plus qui utilisent l’intelligence artificielle en 2025",
  // 54 signes : avec le suffixe, 69 (le cas relevé en ligne).
  "Combien de temps une PME gagne avec un assistant vocal",
  "Automatiser la relance des factures",
  // 45 et 46 signes : juste à la limite, puis un de trop.
  "Relancer les factures impayées avec un robot.",
  "Relancer les factures impayées avec deux robots",
  "Audit IA chez Axion-IA : ce que contient le rapport remis au dirigeant après la visite des équipes",
  "Ce que contient le rapport remis au dirigeant après la visite des équipes par Axion-IA",
];

/** Le texte gardé est un début du titre qui s'arrête à la fin d'un mot. */
function finitSurUnMot(rendu: string, source: string): boolean {
  const garde = rendu.replace(SUFFIXE, "").replace(/…$/, "");
  const suite = source.replace(/Axion-IA(?!\.com)/g, MARQUE).slice(garde.length);
  return suite === "" || /^[\s.,;:]/.test(suite);
}

describe("titreDePage", () => {
  it.each(TITRES)("« %s » : 60 signes au plus, la marque une seule fois, aucun mot coupé", (t) => {
    const rendu = titreDePage(t);
    expect(rendu.length).toBeLessThanOrEqual(TITRE_PAGE_MAX);
    expect(rendu.split(MARQUE)).toHaveLength(2);
    expect(finitSurUnMot(rendu, t), rendu).toBe(true);
  });

  it("un titre court reste entier", () => {
    expect(titreDePage("Automatiser la relance des factures")).toBe(
      `Automatiser la relance des factures${SUFFIXE}`,
    );
  });
});

describe("generateMetadata d'une fiche", () => {
  beforeEach(() => m.fetch.mockReset());

  it("fiche importée : un titre écrit à la main n'est pas coupé, la marque cède la place", async () => {
    const title = "Combien de temps une PME gagne avec un assistant vocal";
    m.fetch.mockResolvedValue({ title, metaTitle: title, metaDescription: null, excerpt: title });
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "fr", slug: "kb-fact-x-001-fr" }),
    });
    expect(meta.title).toEqual({ absolute: title });
    expect(String(meta.openGraph?.title)).not.toContain("…");
  });

  it("titre long : balise complète en 60 signes au plus ; l'aperçu social garde le sien", async () => {
    const title = TITRES[0] as string;
    m.fetch.mockResolvedValue({ title, metaTitle: null, metaDescription: null, excerpt: title });
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "fr", slug: "une-fiche" }),
    });
    // `absolute` : le gabarit du site n'ajoute rien derrière.
    const { absolute } = meta.title as { absolute: string };
    expect(absolute).toBe(titreDePage(title));
    expect(absolute.length).toBeLessThanOrEqual(60);
    expect(absolute.endsWith(SUFFIXE)).toBe(true);
    expect(String(meta.openGraph?.title).length).toBeGreaterThan(absolute.length - SUFFIXE.length);
  });
});
