// @vitest-environment node
/**
 * H11 : les pages services × villes déclarent Service + BreadcrumbList DANS le HTML servi,
 * sans note ni avis inventé. Validation structurelle (schema.org) du graphe émis.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { buildVilleServiceJsonLdGraph } from "@/lib/seo/ville-service-jsonld";

const graphe = buildVilleServiceJsonLdGraph({
  locale: "fr",
  isFr: true,
  service: "audit",
  serviceNameFr: "Audit IA",
  serviceNameEn: "AI audit",
  serviceCanonical: "/audit",
  servicePathFr: "/audit/par-ville",
  ville: {
    nameFr: "Lyon",
    slug: "lyon",
    geo: { lat: 45.76, lon: 4.83 },
    region: "auvergne-rhone-alpes",
  },
  region: { nameFr: "Auvergne-Rhône-Alpes", slug: "auvergne-rhone-alpes" },
  hero: "Un audit de votre activité à Lyon.",
  faqItems: [{ question: "Combien de temps ?", answer: "Une journée." }],
  methodologySteps: [],
  nearbyVilles: [],
} as Parameters<typeof buildVilleServiceJsonLdGraph>[0]);

type Noeud = Record<string, unknown>;
const parType = (t: string) => graphe.filter((n) => n["@type"] === t);

describe("pages services × villes : JSON-LD", () => {
  it("un Service avec nom, description, fournisseur et zone desservie (ville)", () => {
    const [service] = parType("Service") as Noeud[];
    expect(service).toBeDefined();
    expect(service!["name"]).toBe("Audit IA à Lyon · Axion-IA.com");
    expect(typeof service!["description"]).toBe("string");
    expect(service!["provider"]).toBeDefined();
    const zones = JSON.stringify(service!["areaServed"]);
    expect(zones).toContain("Lyon");
    expect(zones).toContain("France");
  });

  it("un BreadcrumbList valide : positions 1..n consécutives, noms et URL absolues, feuille = la page", () => {
    const [fil] = parType("BreadcrumbList") as Noeud[];
    expect(fil).toBeDefined();
    const items = fil!["itemListElement"] as Noeud[];
    expect(items.length).toBeGreaterThanOrEqual(3);
    items.forEach((it, i) => {
      expect(it["@type"]).toBe("ListItem");
      expect(it["position"]).toBe(i + 1);
      expect(it["name"]).toBeTruthy();
      expect(it["item"]).toMatch(/^https?:\/\//);
    });
    expect(items[items.length - 1]!["item"]).toMatch(/\/fr\/audit\/par-ville\/lyon$/);
  });

  it("aucune étoile ni avis inventé : ni AggregateRating, ni Review, ni ratingValue", () => {
    const texte = JSON.stringify(graphe);
    expect(texte).not.toMatch(/AggregateRating|"Review"|ratingValue|reviewCount|bestRating/);
  });

  it("le HTML servi contient le script ld+json avec Service et BreadcrumbList (pas de report après hydratation)", () => {
    const html = renderToStaticMarkup(<JsonLdGraph schemas={graphe} />);
    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain('"@type":"Service"');
    expect(html).toContain('"@type":"BreadcrumbList"');
  });

  it("le gabarit ne diffère plus le JSON-LD (inline)", () => {
    const src = readFileSync(
      join(process.cwd(), "src", "components", "sections", "VilleServicePageTemplate.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/strategy\s*=\s*["']?(afterInteractive|lazyOnload)/);
    expect(src).toMatch(/<JsonLdGraph schemas=\{jsonLdSchemas\} \/>/);
  });
});

describe("pages services × villes : nœuds propres", () => {
  const etapes = [1, 2, 3].map((n) => ({ step: `Étape ${n}`, detail: "Détail." }));
  const construire = (service: string, serviceNameFr: string) =>
    buildVilleServiceJsonLdGraph({
      locale: "fr",
      isFr: true,
      service,
      serviceNameFr,
      serviceNameEn: "English name",
      serviceCanonical: "/audit",
      servicePathFr: "/audit/par-ville",
      ville: {
        nameFr: "Lyon",
        slug: "lyon",
        geo: { lat: 45.76, lon: 4.83 },
        region: "auvergne-rhone-alpes",
      },
      region: { nameFr: "Auvergne-Rhône-Alpes", slug: "auvergne-rhone-alpes" },
      hero: "Un audit de votre activité à Lyon.",
      faqItems: [],
      methodologySteps: etapes,
      nearbyVilles: [{ ville: { nameFr: "Vienne", slug: "vienne" } }],
    } as unknown as Parameters<typeof buildVilleServiceJsonLdGraph>[0]) as ReadonlyArray<Noeud>;

  it.each([
    ["audit", "Audit IA", "l’audit IA"],
    ["interventions", "Formation IA en entreprise", "la formation IA en entreprise"],
    ["implementation", "Implémentation IA opérationnelle", "l’implémentation IA opérationnelle"],
    ["un-a-un", "Accompagnement IA 1-to-1 dirigeant", "l’accompagnement IA 1-to-1 dirigeant"],
    [
      "sites-web-augmentes",
      "Création de site web & SaaS augmentés par l'IA",
      "la création de site web & SaaS augmentés par l'IA",
    ],
  ])("%s : types présents, serviceType en français, noms accordés", (cle, nom, avecArticle) => {
    const g = construire(cle, nom);
    for (const n of g) expect(n["@type"], JSON.stringify(n)).toBeTruthy();
    expect(g.find((n) => n["@type"] === "Service")!["serviceType"]).toBe(nom);
    expect(g.find((n) => n["@type"] === "HowTo")!["name"]).toBe(
      `Comment se déroule ${avecArticle} à Lyon avec Axion-IA.com`,
    );
    expect(g.find((n) => n["@type"] === "ItemList")!["name"]).toBe(
      `Villes proches couvertes pour ${avecArticle}`,
    );
  });
});
