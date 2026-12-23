// @vitest-environment node
/**
 * G9 (C10) — Validation des données structurées des pages clés : accueil, article, guide,
 * page ville, page équipe. Le test parse le JSON-LD tel que la page le sérialise
 * (`JSON.stringify` → `JSON.parse`, comme dans la balise <script>) et vérifie les champs
 * REQUIS ou recommandés par Google pour chaque type.
 */
import { describe, expect, it } from "vitest";

import { jsonLdAccueil } from "@/app/[locale]/_accueil/jsonld";
import {
  buildArticleJsonLd,
  buildBlogPostingJsonLd,
  buildHowToJsonLd,
} from "@/lib/seo-content-gen-factories";
import { buildVilleServiceJsonLdGraph } from "@/lib/seo/ville-service-jsonld";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { validerHtml } from "@/server/seo-pilotage/donnees-structurees";
import { estIndexable, fichePublique, ficheDepuisWilliams } from "@/lib/equipe";

type Noeud = Record<string, unknown>;

/** Ce que voit un robot : le nœud sérialisé puis relu. */
function parse(n: unknown): Noeud {
  return JSON.parse(JSON.stringify(n)) as Noeud;
}

/** Aplatit les `@graph` et les listes en nœuds typés. */
function noeuds(entree: unknown): Noeud[] {
  const liste = Array.isArray(entree) ? entree : [entree];
  return liste.flatMap((n) => {
    const o = parse(n);
    return Array.isArray(o["@graph"]) ? (o["@graph"] as Noeud[]) : [o];
  });
}

const types = (n: Noeud): string[] =>
  Array.isArray(n["@type"]) ? (n["@type"] as string[]) : [String(n["@type"])];
const trouver = (ns: Noeud[], t: string): Noeud => {
  const n = ns.find((x) => types(x).includes(t));
  if (!n)
    throw new Error(
      `nœud ${t} absent (présents : ${ns.map((x) => types(x).join("/")).join(", ")})`,
    );
  return n;
};
const plein = (v: unknown): boolean =>
  v !== undefined &&
  v !== null &&
  !(typeof v === "string" && v.trim() === "") &&
  !(Array.isArray(v) && v.length === 0);

function exiger(n: Noeud, champs: string[], etiquette: string): void {
  for (const c of champs) expect(plein(n[c]), `${etiquette}.${c}`).toBe(true);
}

/** Champs requis Google par type (documentation « Search Central », données structurées). */
function verifierGoogle(ns: Noeud[], etiquette: string): void {
  for (const n of ns) {
    const t = types(n);
    if (t.some((x) => ["Article", "BlogPosting", "NewsArticle", "TechArticle"].includes(x))) {
      exiger(
        n,
        ["headline", "datePublished", "dateModified", "author", "image"],
        `${etiquette}:Article`,
      );
      expect(String(n.headline).length, `${etiquette} headline ≤ 110`).toBeLessThanOrEqual(110);
    }
    if (t.includes("HowTo")) {
      exiger(n, ["name", "step"], `${etiquette}:HowTo`);
      for (const s of n.step as Noeud[]) exiger(s, ["name", "text"], `${etiquette}:HowToStep`);
    }
    if (t.includes("FAQPage")) {
      exiger(n, ["mainEntity"], `${etiquette}:FAQPage`);
      for (const q of n.mainEntity as Noeud[]) {
        exiger(q, ["name", "acceptedAnswer"], `${etiquette}:Question`);
        exiger(q.acceptedAnswer as Noeud, ["text"], `${etiquette}:Answer`);
      }
    }
    if (t.includes("BreadcrumbList")) {
      exiger(n, ["itemListElement"], `${etiquette}:BreadcrumbList`);
      (n.itemListElement as Noeud[]).forEach((e, i) => {
        expect(e.position, `${etiquette}:Breadcrumb position`).toBe(i + 1);
        exiger(e, ["name"], `${etiquette}:ListItem`);
      });
    }
    if (t.includes("Service")) exiger(n, ["name", "provider"], `${etiquette}:Service`);
    if (t.includes("Person")) exiger(n, ["name"], `${etiquette}:Person`);
    if (t.includes("WebPage") || t.includes("ProfilePage"))
      exiger(n, ["name", "url"], `${etiquette}:WebPage`);
    // Un prix, s'il est émis, est un nombre positif avec une devise (jamais de montant inventé).
    const offre = n.offers as Noeud | undefined;
    if (offre && offre.price !== undefined) {
      expect(Number(offre.price), `${etiquette}:price`).toBeGreaterThan(0);
      exiger(offre, ["priceCurrency"], `${etiquette}:Offer`);
    }
  }
}

const ENTREE_ARTICLE = {
  title: "Comment l'IA aide une PME à gagner du temps",
  description: "Un exemple concret.",
  slug: "ia-pme-gagner-du-temps",
  locale: "fr" as const,
  publishedAt: "2026-11-01T08:00:00.000Z",
  updatedAt: "2026-11-15T08:00:00.000Z",
  imageUrl: "https://axion-ia.com/images/exemple.webp",
  imageAlt: "Exemple",
  auteur: {
    "@type": "Person",
    name: "Williams Jullin",
    url: "https://axion-ia.com/fr/equipe/williams",
  },
};

describe("G9 — JSON-LD des pages clés : champs requis par Google", () => {
  it("accueil : WebPage, Service (Journée IA) et FAQPage complets", () => {
    const ns = noeuds(jsonLdAccueil());
    trouver(ns, "WebPage");
    trouver(ns, "Service");
    trouver(ns, "FAQPage");
    verifierGoogle(ns, "accueil");
  });

  it("accueil : le validateur du HTML servi ne trouve aucune erreur (FAQPage = avertissement seul)", () => {
    const html = `<script type="application/ld+json">${JSON.stringify(jsonLdAccueil())}</script>`;
    const r = validerHtml(html);
    expect(r.constats.filter((c) => c.gravite === "erreur")).toEqual([]);
  });

  it("article : Article et BlogPosting complets", () => {
    for (const n of [buildArticleJsonLd(ENTREE_ARTICLE), buildBlogPostingJsonLd(ENTREE_ARTICLE)]) {
      verifierGoogle(noeuds(n), "article");
    }
  });

  it("guide : HowTo complet, et Article de repli", () => {
    const howTo = buildHowToJsonLd({
      name: "Écrire un cahier des charges IA",
      description: "Les étapes.",
      slug: "cahier-des-charges-ia",
      locale: "fr",
      publishedAt: "2026-11-01T08:00:00.000Z",
      updatedAt: "2026-11-15T08:00:00.000Z",
      steps: [
        { name: "Cadrer", text: "Décrire le besoin." },
        { name: "Choisir", text: "Comparer les outils." },
      ],
    });
    const ns = noeuds(howTo);
    trouver(ns, "HowTo");
    verifierGoogle(ns, "guide");
    verifierGoogle(
      noeuds(buildArticleJsonLd({ ...ENTREE_ARTICLE, urlSegment: "guides" })),
      "guide",
    );
  });

  it("page ville : Service, FAQPage, fil d'Ariane complets, aucun prix en dehors de Offer valide", () => {
    const graphe = buildVilleServiceJsonLdGraph({
      locale: "fr",
      isFr: true,
      service: "audit",
      serviceNameFr: "Audit IA",
      serviceNameEn: "AI audit",
      serviceCanonical: "/audit",
      servicePathFr: "/audit/par-ville",
      ville: {
        slug: "lyon",
        nameFr: "Lyon",
        region: "auvergne-rhone-alpes",
        geo: { lat: 45.76, lon: 4.83 },
      },
      region: { slug: "auvergne-rhone-alpes", nameFr: "Auvergne-Rhône-Alpes" },
      hero: "Audit IA à Lyon pour les PME.",
      directAnswer: "Audit IA à Lyon.",
      faqItems: [{ question: "Combien de temps ?", answer: "Une journée." }],
      methodologySteps: [
        { step: "a", detail: "a" },
        { step: "b", detail: "b" },
        { step: "c", detail: "c" },
      ],
      nearbyVilles: [],
    } as Parameters<typeof buildVilleServiceJsonLdGraph>[0]);
    const ns = noeuds(graphe);
    trouver(ns, "Service");
    verifierGoogle(ns, "ville");
  });

  it("page équipe : Person, ProfilePage, BreadcrumbList complets", () => {
    const { fiche, contenu } = ficheDepuisWilliams();
    const publique = fichePublique(fiche);
    if (!publique) throw new Error("fiche refusée");
    const ns = noeuds(
      buildGrapheCollaborateur(publique, contenu, { indexable: estIndexable(fiche) }),
    );
    trouver(ns, "Person");
    trouver(ns, "ProfilePage");
    trouver(ns, "BreadcrumbList");
    verifierGoogle(ns, "equipe");
  });
});
