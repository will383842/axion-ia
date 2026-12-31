/**
 * Lot GEO et SEO des pages de confiance et de ressources (25/12/2026) : mêmes règles sur toutes les pages, mesurées
 * sur les métadonnées servies et le rendu réel. Relevé : `docs/refonte/audit-geo-seo-confiance-2026-12-25.md`.
 */
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Les formulaires importent des actions serveur qui ouvriraient une file Redis : inutile ici.
vi.hoisted(() => {
  process.env["BULLMQ_DISABLED"] = "true";
  // Une seule adresse de site pour toutes les fabriques de JSON-LD, comme en production.
  process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
});
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://axion-ia.com" } }));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("next-intl/server", () => ({
  setRequestLocale: vi.fn(),
  getLocale: async () => "fr",
  getTranslations: async () => (cle: string) => cle,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={`/fr${href}`}>{children}</a>
  ),
}));
vi.mock("@/lib/prisma", async () => (await import("./base")).fausseBase());

import type { PublicReview } from "@/server/reviews/queries";
import { analyser, mesurer, pagesDuLot, type Mesure } from "./pages";

/** Description écrite dans `page.tsx` ou dans `src/content`, hors du périmètre de ce lot (notée au relevé). */
const DESCRIPTION_HORS_LOT = new Set(["/livres", "/glossaire/jailbreak"]);
/** Fiches lues en base : titre et description viennent de la fiche elle-même, pas du gabarit. */
const LUES_EN_BASE = new Set(["/connaissances/fiche-1", "/actualites/breve-1"]);
/**
 * Une fiche de connaissance importée met sa première phrase en « En bref », les suivantes en « points clés ».
 * `/appel` (31/12/2026) : page allégée, une seule phrase d'introduction au texte fixé.
 */
const BREF_D_UNE_PHRASE = new Set(["/connaissances/fiche-1", "/appel"]);
/** Une page noindex ne porte ni `speakable`, ni « En bref » réécrit pour ce lot. */
const NOINDEX = new Set(["/avis", "/avis/charte", "/avis/deposer", "/livres", "/livres/le-second"]);
/** `speakable` déjà présent avant ce lot, dans un fichier hors du lot (`avis/deposer/_v2027/CorpsDeposer.tsx`). */
const SPEAKABLE_ANTERIEUR = ["/avis/deposer"];
const MOTS_INTERDITS =
  /Diagnostic IA|garanti|\boffert|Qualiopi|certifié|Axion-IA(?!\.com)|Grenoble|\bETI\b|grands? groupes?|interlocuteur unique|un seul interlocuteur|prix publics|bo[iî]te 53|animée par Williams|toutes? (les )?tailles|\d+\s?min(utes)?\b|jours ouvrés|tarifs transparents|vrais dossiers|temps perdu|\bpatrons?\b|\p{Extended_Pictographic}/iu;

const mesures: Mesure[] = [];
beforeAll(async () => {
  for (const p of await pagesDuLot()) mesures.push(await mesurer(p));
}, 120_000);

const types = (n: Record<string, unknown>) => [n["@type"]].flat() as string[];
const PAGE_WEB = ["WebPage", "CollectionPage", "ContactPage", "AboutPage"];
const indexees = () => mesures.filter((m) => !NOINDEX.has(m.chemin));
const ecarts = (f: (m: Mesure) => unknown, liste: readonly Mesure[] = mesures) =>
  liste.flatMap((m) => {
    const e = f(m);
    return e ? [`${m.chemin} : ${String(e)}`] : [];
  });

/** Une seule page web (date, passages à lire présents dans le HTML), un seul fil d'Ariane, aucun nœud sans type. */
function ecartJsonLd(m: Mesure): string | false {
  const [page, ...reste] = m.noeuds.filter((n) => types(n).some((t) => PAGE_WEB.includes(t)));
  if (!page || reste.length > 0) return `${reste.length + (page ? 1 : 0)} page(s) web`;
  if (!page["dateModified"]) return "dateModified absent";
  const cibles = (page["speakable"] as { cssSelector?: string[] } | undefined)?.cssSelector ?? [];
  if (!cibles.includes("[data-en-bref]")) return "speakable ne vise pas « En bref »";
  const doc = new DOMParser().parseFromString(m.html, "text/html");
  const vide = cibles.find((c) => !doc.querySelector(c));
  if (vide) return `speakable vise « ${vide} », absent`;
  if (m.noeuds.some((n) => !n["@type"])) return "nœud sans @type (graphe imbriqué)";
  const fils = m.noeuds.filter((n) => types(n).includes("BreadcrumbList")).length;
  return fils !== 1 && `${fils} fil(s) d'Ariane`;
}

describe("pages de confiance et de ressources", () => {
  it("toutes les pages du lot sont mesurées, fiches comprises", () => {
    expect(mesures.length).toBeGreaterThan(150);
    expect(new Set(mesures.map((m) => m.chemin)).size).toBe(mesures.length);
  });

  it("title servi de 45 à 62 caractères, unique", () => {
    expect(
      ecarts(
        (m) =>
          !LUES_EN_BASE.has(m.chemin) &&
          (m.titre.length < 45 || m.titre.length > 62) &&
          `${m.titre.length} « ${m.titre} »`,
      ),
    ).toEqual([]);
    expect(new Set(mesures.map((m) => m.titre)).size).toBe(mesures.length);
  });

  it("description servie de 130 à 160 caractères, unique, jamais coupée", () => {
    expect(
      ecarts(
        (m) =>
          !DESCRIPTION_HORS_LOT.has(m.chemin) &&
          !LUES_EN_BASE.has(m.chemin) &&
          (m.description.length < 130 || m.description.length > 160 || /…$/.test(m.description)) &&
          `${m.description.length} « ${m.description} »`,
      ),
    ).toEqual([]);
    expect(new Set(mesures.map((m) => m.description)).size).toBe(mesures.length);
  });

  it("aucun mot interdit dans les titres, les descriptions et les « En bref »", () => {
    expect(
      ecarts((m) => `${m.titre} ${m.description} ${m.bref.join(" ")}`.match(MOTS_INTERDITS)?.[0]),
    ).toEqual([]);
  });

  it("un seul h1 ; index et noindex inchangés", () => {
    expect(ecarts((m) => m.h1.length !== 1 && m.h1.length)).toEqual([]);
    expect(ecarts((m) => m.indexee === NOINDEX.has(m.chemin) && `index = ${m.indexee}`)).toEqual(
      [],
    );
  });

  it("un bloc « En bref » de deux à quatre phrases", () => {
    expect(
      ecarts(
        (m) =>
          (m.bref.length !== 1 ||
            m.phrasesBref > 4 ||
            (m.phrasesBref < 2 && !BREF_D_UNE_PHRASE.has(m.chemin))) &&
          `${m.bref.length} bloc(s), ${m.phrasesBref} phrase(s)`,
        indexees(),
      ),
    ).toEqual([]);
  });

  it("JSON-LD : une page web datée, ses passages à lire, un fil d'Ariane", () => {
    expect(ecarts(ecartJsonLd, indexees())).toEqual([]);
  });

  it("aucune page noindex ne porte `speakable`, à aucun niveau du JSON-LD", () => {
    const fermees = mesures.filter((m) => NOINDEX.has(m.chemin));
    expect(fermees).toHaveLength(NOINDEX.size);
    // Texte brut des blocs : @graph et nœuds imbriqués compris.
    const blocs = (m: Mesure) =>
      [...m.html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
        .map((s) => s[1]!)
        .join(" ");
    expect(fermees.filter((m) => blocs(m).includes('"speakable"')).map((m) => m.chemin)).toEqual(
      SPEAKABLE_ANTERIEUR,
    );
  });

  it("pages d'aide : la page web a le même @id que le `mainEntityOfPage` de l'article", () => {
    const aides = mesures.filter((m) => /^\/centre-aide\/(?!categorie\/)/.test(m.chemin));
    expect(aides.length).toBeGreaterThan(0);
    expect(
      ecarts((m) => {
        const page = m.noeuds.find((n) => types(n).includes("WebPage"))?.["@id"];
        const article = m.noeuds.find((n) => types(n).includes("Article"));
        const cite = (article?.["mainEntityOfPage"] as { "@id"?: string } | undefined)?.["@id"];
        return (!page || page !== cite) && `${String(page)} / ${String(cite)}`;
      }, aides),
    ).toEqual([]);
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

  it("au moins quatre liens internes", () => {
    expect(ecarts((m) => m.liens.length < 4 && m.liens.length)).toEqual([]);
  });

  it("la fiche d'un livre pas encore en vente n'a aucun lien d'achat", () => {
    expect(mesures.find((m) => m.chemin === "/livres/le-second")?.html).not.toMatch(/amazon/i);
  });
});

describe("avis publiés (pages fermées tant qu'il n'y a pas trois avis)", () => {
  const avis = [1, 2, 3].map(
    (i) =>
      ({
        id: `r${i}`,
        slug: `avis-${i}`,
        rating: 4,
        title: `Titre d'exemple ${i}`,
        comment: `Commentaire d'exemple numéro ${i}.`,
        authorFirstName: "Sami",
        authorLastInitial: "M.",
        origine: "formulaire",
        entrepriseAffichee: false,
        publishedAt: new Date("2026-11-02T12:00:00Z"),
        createdAt: new Date("2026-11-01T12:00:00Z"),
        offre: "audit",
      }) as unknown as PublicReview,
  );

  it("hub, facette et fiche : une page web datée, un fil, « En bref »", async () => {
    const { CorpsHub2027 } = await import("../../../../src/app/[locale]/avis/_v2027/CorpsHub");
    const { CorpsFacette2027 } =
      await import("../../../../src/app/[locale]/avis/_v2027/CorpsFacette");
    const { CorpsFiche2027 } = await import("../../../../src/app/[locale]/avis/_v2027/CorpsFiche");
    const pages = [
      await analyser(
        "/avis (publiés)",
        {},
        <CorpsHub2027
          avis={avis}
          total={3}
          totalPublies={3}
          page={1}
          pages={1}
          agg={null}
          services={[]}
          secteurs={[]}
          villes={[]}
          departements={[]}
          filtres={{}}
        />,
      ),
      await analyser(
        "/avis/ville/lyon",
        {},
        <CorpsFacette2027
          etiquette="Avis par ville"
          titre={{ avant: "Avis clients à ", accent: "Lyon" }}
          intro="Les retours d’expérience de clients à Lyon."
          nom="Lyon"
          chemin="/avis/ville/lyon"
          avis={avis}
          total={3}
        />,
      ),
      await analyser(
        "/avis/avis-1",
        {},
        <CorpsFiche2027
          r={avis[0]!}
          slug="avis-1"
          ville={null}
          contexte={null}
          facettes={[]}
          similaires={[]}
        />,
      ),
    ];
    expect(ecarts(ecartJsonLd, pages)).toEqual([]);
    // Facette : une phrase au téléphone, une autre à l'ordinateur (balisage verrouillé par `avis-2027.spec.tsx`).
    const [hub, facette, fiche] = pages;
    expect(ecarts((m) => m.phrasesBref < 2 && m.bref[0], [hub!, fiche!])).toEqual([]);
    expect(facette!.bref).toHaveLength(1);
    expect(ecarts((m) => m.h1.length !== 1 && m.h1.length, pages)).toEqual([]);
  });
});
