/**
 * Audit GEO du 22/12/2026, S11 : la raison sociale ne s'écrit que dans les mentions légales, les CGV et les contrats.
 * Sur l'accueil, À propos, la salle de presse et le hub des implantations, le texte VISIBLE et le FAQPage disent
 * « Axion-IA.com ». Le test lit le rendu réel de chaque corps (`renderToStaticMarkup`), pas les sources.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// La base rendrait la vraie raison sociale : le test la pose en dur pour prouver qu'elle ne sort plus à l'écran.
const RAISON_SOCIALE = "AXION IA SAS";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireEquipeAccueil: async () => [],
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));
vi.mock("@/components/home/DerniersArticlesBlog", () => ({ DerniersArticlesBlog: () => null }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={`/fr${href}`}>{children}</a>
  ),
}));
vi.mock("@/server/press/queries", () => ({
  getPressGalleryImages: async () => [],
  getPublishedPressMedia: async () => [],
  getPublishedPressDossier: async () => null,
  getPublishedPressReleases: async () => [],
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string) => cle,
}));
vi.mock("@/lib/legal-identity", () => ({
  resolveLegalIdentity: async () => ({
    legalName: "AXION IA SAS",
    rcsVille: "Grenoble",
    siren: "000000000",
    addressCity: "Grenoble",
  }),
}));
vi.mock("@/server/observatoire/snapshot", () => ({ readLatestSnapshot: async () => null }));
vi.mock("@/server/press/media-coverage-queries", () => ({
  getPublishedMediaCoverage: async () => [],
}));
vi.mock("@/components/forms/UnifiedContactForm", () => ({
  UnifiedContactForm: () => <form data-formulaire-presse />,
}));

/** Texte lu par un visiteur : sans feuilles de style ni scripts (le JSON-LD est contrôlé à part). */
const texteVisible = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

/** Nœuds FAQPage du rendu : ce que lisent les moteurs et les IA. */
function faqPages(html: string): string {
  return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1]!)
    .filter((j) => j.includes("FAQPage"))
    .join("\n");
}

const PAGES: ReadonlyArray<{ nom: string; rendre: () => Promise<string> }> = [
  {
    nom: "/fr (accueil)",
    rendre: async () => {
      const { CorpsAccueil2027 } = await import("@/app/[locale]/_v2027/Corps");
      return renderToStaticMarkup(await CorpsAccueil2027());
    },
  },
  {
    nom: "/fr/a-propos",
    rendre: async () => {
      const { CorpsAPropos2027 } = await import("@/app/[locale]/a-propos/_v2027/Corps");
      return renderToStaticMarkup(await CorpsAPropos2027());
    },
  },
  {
    nom: "/fr/presse",
    rendre: async () => {
      const { CorpsPresse2027 } = await import("@/app/[locale]/presse/_v2027/Corps");
      return renderToStaticMarkup(await CorpsPresse2027());
    },
  },
  {
    nom: "/fr/implantations",
    rendre: async () => {
      const { CorpsHub2027 } = await import("@/app/[locale]/implantations/_v2027/CorpsHub");
      return renderToStaticMarkup(await CorpsHub2027());
    },
  },
];

describe("S11 : « Axion-IA.com » à l'écran, la raison sociale seulement dans les pages légales", () => {
  for (const p of PAGES) {
    it(`${p.nom} : ni le texte visible ni le FAQPage ne portent la raison sociale`, async () => {
      const html = await p.rendre();
      const texte = texteVisible(html);
      expect(texte.length).toBeGreaterThan(500);
      expect(texte).not.toMatch(/AXION IA SAS/i);
      expect(texte).not.toContain(RAISON_SOCIALE);
      expect(texte).toContain("Axion-IA.com");
      expect(faqPages(html)).not.toMatch(/AXION IA SAS/i);
    });
  }

  it("accueil : « Qui est derrière Axion-IA.com ? » nomme la marque et le fondateur", async () => {
    const texte = texteVisible(await PAGES[0]!.rendre());
    expect(texte).toContain(
      "Axion-IA.com est une entreprise française fondée par Williams Jullin.",
    );
  });

  it("à propos : la réponse renvoie aux mentions légales pour la raison sociale", async () => {
    const texte = texteVisible(await PAGES[1]!.rendre());
    expect(texte).toContain(
      "Axion-IA.com est une société française ; sa raison sociale et ses coordonnées légales figurent dans les mentions légales.",
    );
  });

  it("presse : le fait clé dit « Axion-IA.com » et la ligne « Raison sociale » lie les mentions légales", async () => {
    const html = await PAGES[2]!.rendre();
    const bloc = html.match(/<dl class="pr-legal"[\s\S]*?<\/dl>/)?.[0] ?? "";
    expect(bloc).toContain("Raison sociale");
    expect(bloc).toMatch(
      /<a [^>]*href="\/fr\/mentions-legales"[^>]*>Voir les mentions légales<\/a>/,
    );
    expect(texteVisible(html)).toContain("Raison sociale, numéro et siège :");
  });

  it("implantations : le pied du hub garde Grenoble et « partout en France », sans raison sociale", async () => {
    const pied = (await PAGES[3]!.rendre()).match(/<p class="imh-legal">([^<]*)<\/p>/)?.[1] ?? "";
    expect(pied).toBe(
      "Axion-IA.com · siège social à Grenoble (38) · interventions partout en France.",
    );
  });
});
