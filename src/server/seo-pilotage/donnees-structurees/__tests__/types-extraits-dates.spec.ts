// @vitest-environment node
/** P-dc-1 (reste) : types Speakable / SoftwareApplication / Dataset / Review, extraits, dates. */
import { describe, expect, it } from "vitest";
import { typeGoogle } from "../types-google";
import { validerHtml } from "../valider-html";

const ld = (json: unknown, head = ""): string =>
  `<html><head>${head}<script type="application/ld+json">${JSON.stringify(json)}</script></head></html>`;
const regles = (h: string, o = {}) => validerHtml(h, o).constats.map((c) => c.regle);
const MAINTENANT = new Date("2026-12-23T12:00:00Z");

describe("types Google ajoutés", () => {
  it.each(["SpeakableSpecification", "SoftwareApplication", "Dataset", "Review"])(
    "%s est classé, avec sa page de documentation",
    (type) => {
      expect(typeGoogle(type)?.urlDoc).toMatch(
        /^https:\/\/developers\.google\.com\/search\/docs\//,
      );
    },
  );

  it("Speakable : restreint, cssSelector ou xpath", () => {
    expect(typeGoogle("SpeakableSpecification")).toMatchObject({
      statut: "restreint",
      afficheParGoogle: false,
    });
    expect(regles(ld({ "@type": "SpeakableSpecification" }))).toContain("champ-requis");
    expect(regles(ld({ "@type": "SpeakableSpecification", cssSelector: ["h1"] }))).toEqual([]);
  });

  it("SoftwareApplication sans prix ni note : inéligible voulu (avertissement, pas erreur)", () => {
    const r = validerHtml(ld({ "@type": "SoftwareApplication", name: "Outil" }));
    expect(r.verdict).toBe("avertissement");
    expect(r.constats.map((c) => c.regle)).toContain("ineligible");
  });

  it("Dataset : name et description requis, description de 50 à 5 000 caractères", () => {
    expect(regles(ld({ "@type": "Dataset", name: "n" }))).toContain("champ-requis");
    expect(regles(ld({ "@type": "Dataset", name: "n", description: "courte" }))).toContain(
      "longueur",
    );
    expect(regles(ld({ "@type": "Dataset", name: "n", description: "x".repeat(60) }))).toEqual([]);
  });

  it("Review : auteur, objet noté, et note ou date", () => {
    const base = { "@type": "Review", author: { name: "A" }, itemReviewed: { name: "B" } };
    expect(regles(ld({ "@type": "Review" }))).toContain("champ-requis");
    expect(regles(ld(base))).toContain("champ-requis");
    expect(regles(ld({ ...base, datePublished: "2026-12-01" }))).toEqual([]);
    expect(regles(ld({ ...base, reviewRating: { ratingValue: 5 } }))).toEqual([]);
  });
});

describe("directives d'extrait", () => {
  const meta = (nom: string, contenu: string) => `<meta name="${nom}" content="${contenu}"/>`;
  const page = (m: string) => ld({ "@type": "WebPage" }, m);

  it.each(["nosnippet", "max-snippet:0", "max-snippet:50", "noarchive", "nocache"])(
    "page indexable avec %s = erreur (robots et googlebot)",
    (directive) => {
      for (const nom of ["robots", "googlebot"]) {
        expect(regles(page(meta(nom, `index, follow, ${directive}`)))).toContain("extrait-bride");
      }
    },
  );

  it("max-snippet:-1 et une page noindex ne sont pas signalés", () => {
    expect(regles(page(meta("googlebot", "index, follow, max-snippet:-1")))).toEqual([]);
    expect(regles(page(meta("robots", "noindex, nofollow, nocache")))).toEqual([]);
  });
});

describe("aucune date future", () => {
  const article = (date: string) =>
    ld({ "@type": "WebPage", mainEntity: { "@type": "Article", dateModified: date } });

  it("une date publiée ou modifiée dans le futur = erreur, même imbriquée", () => {
    expect(regles(article("2027-03-01"), { maintenant: MAINTENANT })).toContain("date-future");
  });

  it("le jour même et le lendemain (fuseaux) passent", () => {
    for (const d of ["2026-12-23", "2026-12-24T00:30:00+01:00"]) {
      expect(regles(article(d), { maintenant: MAINTENANT })).toEqual([]);
    }
  });

  it("un événement ou une fin de validité futurs sont normaux", () => {
    const h = ld({ "@type": "WebPage", startDate: "2027-05-01", validThrough: "2027-05-01" });
    expect(regles(h, { maintenant: MAINTENANT })).toEqual([]);
  });
});
