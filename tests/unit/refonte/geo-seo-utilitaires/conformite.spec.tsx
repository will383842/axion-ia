/**
 * Lot GEO et SEO des pages carrières, usages et utilitaires (25/12/2026) : mêmes règles sur toutes les pages, mesurées
 * sur les métadonnées servies et le rendu réel. Relevé : `docs/refonte/audit-geo-seo-utilitaires-2026-12-25.md`.
 */
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("next-intl/server", () => ({
  setRequestLocale: vi.fn(),
  getTranslations: async () => (c: string) => c,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={`/fr${href}`}>{children}</a>
  ),
}));
vi.mock("@/components/forms/UnifiedContactForm", () => ({ UnifiedContactForm: () => <form /> }));
vi.mock("@/components/forms/JobApplicationForm", () => ({ JobApplicationForm: () => <form /> }));
vi.mock("@/components/score-ia-pme/RetraitBloc", () => ({ RetraitBloc: () => <form /> }));
vi.mock("@/components/lp/LandingViewTracker", () => ({ LandingViewTracker: () => null }));
vi.mock("@/components/recrutement/landings/SuiviClicsLanding", () => ({
  SuiviClicsLanding: () => null,
}));
vi.mock("@/components/reviews/BlocAvisCollaborateurs", () => ({
  BlocAvisCollaborateurs: () => null,
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/lib/search/site-search", () => ({
  searchSite: async () => ({ kb: [], articles: [], villes: [], services: [], total: 0 }),
}));
vi.mock("@/lib/careers/job-offers", () => ({
  listPublishedJobOffers: async () => OFFRES,
  getJobOfferBySlug: async () => null,
}));
vi.mock("@/server/qualiopi/config/referent-handicap-public", () => ({
  getReferentHandicapPublicStrict: async () => ({
    nom: "Camille Exemple",
    email: "camille@example.com",
  }),
}));
vi.mock("@/lib/refonte/choix", async (orig) => ({
  ...(await orig<typeof import("@/lib/refonte/choix")>()),
  pageNouvelle: async () => true,
  avecApercu: async (_c: unknown, m: unknown) => m,
}));
const OFFRES = [
  {
    id: "o1",
    slug: "formateur-ia",
    titleFr: "Formateur IA",
    titleEn: "",
    summaryFr: "Vous animez.",
    summaryEn: "",
    category: "conseil",
    workMode: "remote",
    city: null,
    contractLabel: "CDI",
    salaryVisible: false,
    datePosted: new Date("2026-01-01"),
    jobLocations: null,
  },
];
import { REFONTE } from "@/lib/refonte/pages";
import { PAGES, mesurer, type Mesure } from "./pages";

/** Titre ou description écrits dans `page.tsx`, hors du périmètre de ce lot (notés au relevé) : à retirer une fois corrigés. */
const META_DANS_LA_PAGE = new Set(["/carrieres/candidature-spontanee", "/accessibilite"]);
/** Pages `noindex` sans données structurées : landing d'annonce et questionnaire diffusé par lien. */
const SANS_JSONLD = new Set(["/indeed", "/questionnaire-barometre-ia-2027"]);
/** Réponse d'une seule longue phrase, ou deux phrases de plus de 62 mots : l'« En bref » garde une phrase entière. */
const BREF_D_UNE_PHRASE = new Set([
  "/faq/livrables-audit-ia",
  "/faq/site-internet-intelligent-definition",
]);
const NOINDEX = [
  "/carrieres/candidature-spontanee",
  "/recherche",
  "/indeed",
  "/questionnaire-barometre-ia-2027",
];
const MOTS_INTERDITS =
  /Diagnostic IA|garanti|\boffert|Qualiopi|certifié|Axion-IA(?!\.com)|Grenoble|\bETI\b|grands? groupes?|interlocuteur unique|temps perdu|\bpatrons?\b|\p{Extended_Pictographic}/iu;

/** Balises de /carrieres : le siège est nommé, toujours avec « France ». Textes exacts, cette page seule. */
const sansSiegeCarrieres = (chemin: string, texte: string) =>
  chemin === "/carrieres"
    ? texte
        .replace("Emploi IA à Grenoble et en France", "")
        .replace("Postes à Grenoble et partout en France", "")
    : texte;

const mesures: Mesure[] = [];
beforeAll(async () => {
  for (const p of PAGES) mesures.push(await mesurer(p));
}, 60_000);

const types = (n: Record<string, unknown>) => [n["@type"]].flat() as string[];
const pagesWeb = (m: Mesure) =>
  m.noeuds.filter((n) =>
    types(n).some((t) => ["WebPage", "CollectionPage", "ContactPage"].includes(t)),
  );
const ecarts = (f: (m: Mesure) => unknown) =>
  mesures.flatMap((m) => {
    const e = f(m);
    return e ? [`${m.chemin} : ${String(e)}`] : [];
  });

describe("pages carrières, usages et utilitaires", () => {
  it("les pages mesurées sont allumées", () => {
    expect(REFONTE.pages["cas-usage-hub"]).toBe("nouvelle");
    expect(mesures.length).toBe(PAGES.length);
    expect(mesures.length).toBeGreaterThan(120);
  });

  it("title servi de 45 à 62 caractères, unique, une seule marque", () => {
    expect(
      ecarts(
        (m) =>
          !META_DANS_LA_PAGE.has(m.chemin) &&
          (m.titre.length < 45 || m.titre.length > 62) &&
          `${m.titre.length} « ${m.titre} »`,
      ),
    ).toEqual([]);
    expect(new Set(mesures.map((m) => m.titre)).size).toBe(mesures.length);
    // « Retrouvez Axion-IA.com : … · Axion-IA.com » : choix de la page, verrouillé par son propre test.
    expect(
      ecarts(
        (m) => m.chemin !== "/retrouvez" && m.titre.split("Axion-IA.com").length !== 2 && m.titre,
      ),
    ).toEqual([]);
  });

  it("description servie de 130 à 160 caractères, unique, jamais coupée", () => {
    expect(
      ecarts(
        (m) =>
          m.chemin !== "/carrieres/candidature-spontanee" &&
          (m.description.length < 130 || m.description.length > 160 || /…$/.test(m.description)) &&
          `${m.description.length} « ${m.description} »`,
      ),
    ).toEqual([]);
    expect(new Set(mesures.map((m) => m.description)).size).toBe(mesures.length);
  });

  it("aucun mot interdit dans les titres, les descriptions et les « En bref »", () => {
    expect(
      ecarts(
        (m) =>
          sansSiegeCarrieres(m.chemin, `${m.titre} ${m.description} ${m.bref.join(" ")}`).match(
            MOTS_INTERDITS,
          )?.[0],
      ),
    ).toEqual([]);
    // Le prix de la Journée IA reste dans la réponse visible (lu de `pricing.ts`), jamais dans une balise.
    expect(ecarts((m) => `${m.titre} ${m.description}`.match(/\d\s?€/)?.[0])).toEqual([]);
  });

  it("un seul h1 ; index et noindex inchangés", () => {
    expect(ecarts((m) => m.h1.length !== 1 && m.h1.length)).toEqual([]);
    expect(mesures.filter((m) => !m.indexee).map((m) => m.chemin)).toEqual(NOINDEX);
  });

  it("pages indexées : un bloc « En bref » de deux à quatre phrases", () => {
    expect(
      ecarts(
        (m) =>
          m.indexee &&
          (m.bref.length !== 1 ||
            m.phrasesBref > 4 ||
            (m.phrasesBref < 2 && !BREF_D_UNE_PHRASE.has(m.chemin))) &&
          `${m.bref.length} bloc(s), ${m.phrasesBref} phrase(s)`,
      ),
    ).toEqual([]);
  });

  it("une page web (date, passages à lire présents dans le HTML) et un fil d'Ariane", () => {
    expect(
      ecarts((m) => {
        if (SANS_JSONLD.has(m.chemin)) return m.noeuds.length > 0 && "JSON-LD inattendu";
        const [page, ...reste] = pagesWeb(m);
        if (!page || reste.length > 0) return `${reste.length + (page ? 1 : 0)} page(s) web`;
        if (!page["dateModified"]) return "dateModified absent";
        const cibles = (page["speakable"] as { cssSelector?: string[] } | undefined)?.cssSelector;
        if (!cibles?.length) return "speakable absent";
        const doc = new DOMParser().parseFromString(m.html, "text/html");
        const vide = cibles.find((c) => !doc.querySelector(c));
        if (vide) return `speakable vise « ${vide} », absent`;
        const fils = m.noeuds.filter((n) => types(n).includes("BreadcrumbList")).length;
        return fils !== 1 && `${fils} fil(s) d'Ariane`;
      }),
    ).toEqual([]);
  });

  it("chaque nœud JSON-LD a un type (jamais de graphe imbriqué)", () => {
    expect(ecarts((m) => m.noeuds.some((n) => !n["@type"]) && "nœud sans @type")).toEqual([]);
  });

  it("une FAQPage au plus, dont chaque question et chaque réponse sont visibles", () => {
    expect(
      ecarts((m) => m.noeuds.filter((n) => types(n).includes("FAQPage")).length > 1 && "deux"),
    ).toEqual([]);
    expect(ecarts((m) => m.questionsInvisibles[0])).toEqual([]);
  });

  it("chaque image a un texte de remplacement (vide seulement si décorative)", () => {
    expect(ecarts((m) => m.imagesMuettes[0])).toEqual([]);
  });

  it("pages indexées : au moins quatre liens internes", () => {
    expect(ecarts((m) => m.indexee && m.liens.length < 4 && m.liens.length)).toEqual([]);
  });
});
