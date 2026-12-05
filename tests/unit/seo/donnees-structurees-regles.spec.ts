// @vitest-environment node
/**
 * Lot 17 (plan SEO/GEO équipe, 2026-12-04) — le validateur de JSON-LD est lui-même vérifié.
 *
 * Règle du lot : un test de conformité qui n'a jamais échoué ne prouve rien. Chaque règle est
 * donc d'abord exercée sur un cas FAUX connu (qui doit être refusé, avec le message attendu),
 * puis sur un cas juste (qui doit passer).
 */
import { describe, expect, it } from "vitest";
import { validerJsonLd } from "./_utils/jsonld-regles";

const CTX = { "@context": "https://schema.org" };

const FAUX: ReadonlyArray<{ nom: string; doc: unknown; attendu: RegExp }> = [
  {
    nom: "BreadcrumbList sans élément",
    doc: { ...CTX, "@type": "BreadcrumbList", itemListElement: [] },
    attendu: /itemListElement vide/,
  },
  {
    nom: "BreadcrumbList : position fausse et item manquant au milieu",
    doc: {
      ...CTX,
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 2, name: "Accueil", item: "https://axion-ia.com/fr" },
        { "@type": "ListItem", position: 2, name: "Audit" },
        { "@type": "ListItem", position: 3, name: "Flash", item: "https://axion-ia.com/fr/x" },
      ],
    },
    attendu: /position 2 au rang 1|sans item/,
  },
  {
    nom: "FAQPage dont la réponse est vide",
    doc: {
      ...CTX,
      "@type": "FAQPage",
      mainEntity: [
        { "@type": "Question", name: "Q ?", acceptedAnswer: { "@type": "Answer", text: " " } },
      ],
    },
    attendu: /sans acceptedAnswer\.text/,
  },
  {
    nom: "Course sans provider",
    doc: { ...CTX, "@type": "Course", name: "Cours", description: "Texte" },
    attendu: /Course : champ « provider »/,
  },
  {
    nom: "Event sans lieu et date non ISO",
    doc: { ...CTX, "@type": "Event", name: "Salon", startDate: "12 mars 2027" },
    attendu: /Event : champ « location »|startDate n'est pas une date ISO/,
  },
  {
    nom: "JobPosting sans lieu ni télétravail",
    doc: {
      ...CTX,
      "@type": "JobPosting",
      title: "Poste",
      description: "Texte",
      datePosted: "2026-06-01",
      hiringOrganization: { "@id": "https://axion-ia.com/#organization" },
    },
    attendu: /ni jobLocation/,
  },
  {
    nom: "VideoObject sans miniature",
    doc: { ...CTX, "@type": "VideoObject", name: "V", description: "D", uploadDate: "2026-11-02" },
    attendu: /VideoObject : champ « thumbnailUrl »/,
  },
  {
    nom: "Organization notée par elle-même (AggregateRating)",
    doc: {
      ...CTX,
      "@type": "Organization",
      name: "Axion-IA",
      aggregateRating: { "@type": "AggregateRating", ratingValue: 5, reviewCount: 12 },
    },
    attendu: /« aggregateRating » portant sur l'organisation elle-même/,
  },
  {
    nom: "LocalBusiness (ProfessionalService) avec Review sur soi-même, dans un @graph",
    doc: {
      ...CTX,
      "@graph": [
        {
          "@type": "ProfessionalService",
          name: "Axion-IA Lyon",
          url: "https://axion-ia.com/fr/x",
          review: { "@type": "Review", reviewRating: { "@type": "Rating", ratingValue: 5 } },
        },
      ],
    },
    attendu: /« review » portant sur l'organisation elle-même/,
  },
  {
    nom: "valeur undefined glissée dans le JSON",
    doc: { ...CTX, "@type": "Organization", name: "Axion-IA", url: undefined },
    attendu: /undefined|aller-retour/,
  },
  {
    nom: "racine sans @context",
    doc: { "@type": "Organization", name: "Axion-IA" },
    attendu: /sans @context/,
  },
];

describe("validateur JSON-LD : chaque règle refuse d'abord un cas faux connu", () => {
  it.each(FAUX)("refuse : $nom", ({ doc, attendu }) => {
    const erreurs = validerJsonLd(doc);
    expect(erreurs.length, "le cas faux a été accepté : la règle ne mord pas").toBeGreaterThan(0);
    expect(erreurs.join(" | ")).toMatch(attendu);
  });

  it("refuse un JSON non sérialisable (référence circulaire)", () => {
    const cycle: Record<string, unknown> = { ...CTX, "@type": "Organization", name: "A" };
    cycle.self = cycle;
    expect(validerJsonLd(cycle).join(" ")).toMatch(/non sérialisable/);
  });
});

describe("validateur JSON-LD : les cas justes passent", () => {
  it("Organization sans étoiles, avec référence @id seule", () => {
    expect(
      validerJsonLd({
        ...CTX,
        "@graph": [
          {
            "@type": "Organization",
            "@id": "https://axion-ia.com/#organization",
            name: "Axion-IA",
          },
          {
            "@type": "Service",
            name: "S",
            provider: { "@id": "https://axion-ia.com/#organization" },
          },
        ],
      }),
    ).toEqual([]);
  });

  it("Service noté : AggregateRating sur un Service n'est pas un auto-avis", () => {
    expect(
      validerJsonLd({
        ...CTX,
        "@type": "Service",
        name: "Audit",
        aggregateRating: { "@type": "AggregateRating", ratingValue: 5, reviewCount: 12 },
      }),
    ).toEqual([]);
  });

  it("BreadcrumbList : le dernier élément peut ne pas avoir d'item", () => {
    expect(
      validerJsonLd({
        ...CTX,
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Accueil", item: "https://axion-ia.com/fr" },
          { "@type": "ListItem", position: 2, name: "Audit" },
        ],
      }),
    ).toEqual([]);
  });

  it("Event, JobPosting télétravail et VideoObject complets", () => {
    expect(
      validerJsonLd([
        {
          ...CTX,
          "@type": "Event",
          name: "Journée IA",
          startDate: "2027-03-12T09:00:00+01:00",
          location: { "@type": "Place", name: "Lyon" },
        },
        {
          ...CTX,
          "@type": "JobPosting",
          title: "Apporteur",
          description: "Texte",
          datePosted: "2026-06-01",
          hiringOrganization: { "@id": "x" },
          jobLocationType: "TELECOMMUTE",
          applicantLocationRequirements: { "@type": "Country", name: "France" },
        },
        {
          ...CTX,
          "@type": "VideoObject",
          name: "V",
          description: "D",
          thumbnailUrl: ["https://axion-ia.com/a.avif"],
          uploadDate: "2026-11-02T09:00:00+01:00",
        },
      ]),
    ).toEqual([]);
  });
});
