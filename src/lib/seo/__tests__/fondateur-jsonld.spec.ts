// F1 (lot L3) : JSON-LD de la page fondateur v8 — un seul `@graph`, aucun fait inventé.
import { describe, expect, it } from "vitest";

import { FOUNDER, FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";
import { faqFondateurV8 } from "@/content/equipe/fondateur-v8";
import { buildGrapheFondateur, dateModifieeFondateur } from "../fondateur-jsonld";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

const DATE = "2026-12-08T00:00:00.000Z";
const faq = faqFondateurV8({ financementPublic: false });
const graphe = buildGrapheFondateur({ contenu: {}, faq, dateModified: DATE });
const noeud = (type: string) => graphe.find((n) => n["@type"] === type) as Record<string, unknown>;

/** Toute valeur vide (chaîne, tableau, objet) quelque part dans l'arbre. */
function vides(v: unknown, chemin = "$"): string[] {
  if (v === null || v === undefined || v === "") return [chemin];
  if (Array.isArray(v))
    return v.length === 0 ? [chemin] : v.flatMap((x, i) => vides(x, `${chemin}[${i}]`));
  if (typeof v === "object") {
    const e = Object.entries(v as Record<string, unknown>);
    return e.length === 0 ? [chemin] : e.flatMap(([k, x]) => vides(x, `${chemin}.${k}`));
  }
  return [];
}

describe("graphe fondateur v8", () => {
  it("cinq nœuds, chacun une fois : Person, ProfilePage, Organization, BreadcrumbList, FAQPage", () => {
    expect(graphe.map((n) => n["@type"])).toEqual([
      "Person",
      "ProfilePage",
      "Organization",
      "BreadcrumbList",
      "FAQPage",
    ]);
  });

  it("Person : @id canonique, jobTitle de brand.ts, sameAs réels", () => {
    const p = noeud("Person");
    expect(p["@id"]).toBe(FOUNDER_PERSON_ID);
    expect(p.jobTitle).toBe("Fondateur & CEO d'Axion-IA.com");
    expect(p.sameAs).toEqual([...FOUNDER.profilsSociaux]);
    expect(p.name).toBe("Williams Jullin");
  });

  it("portrait : crédit « Axion-IA.com », droits réservés (licence = mentions légales, acquisition = contact)", () => {
    const image = noeud("Person").image as Record<string, unknown>;
    expect(image.creditText).toBe("Axion-IA.com");
    expect(image.license).toBe(urlLicenceDesImages());
    expect(image.acquireLicensePage).toBe(urlContactLicenceImages());
    expect(JSON.stringify(image)).not.toMatch(/creativecommons/i);
  });

  it("aucun award, alumniOf, telephone, address, et aucun « formateur » dans l'occupation", () => {
    const json = JSON.stringify(graphe);
    for (const cle of ["award", "alumniOf", "telephone", "address", "birthDate", "hasCredential"]) {
      expect(json).not.toContain(`"${cle}"`);
    }
    expect(JSON.stringify(noeud("Person").hasOccupation)).not.toMatch(/formateur/i);
  });

  it("aucune valeur vide nulle part (un champ vide = absent)", () => {
    expect(vides(graphe)).toEqual([]);
  });

  it("aucun fait biographique chiffré (ni « 30 ans », ni « 2023 »)", () => {
    const json = JSON.stringify(graphe);
    expect(json).not.toMatch(/30 ans|trente ans|2023/);
  });

  it("ProfilePage : mainEntity et about = Person, dateModified = date visible", () => {
    const pp = noeud("ProfilePage");
    expect(pp.mainEntity).toEqual({ "@id": FOUNDER_PERSON_ID });
    expect(pp.about).toEqual({ "@id": FOUNDER_PERSON_ID });
    expect(pp.dateModified).toBe(DATE);
    expect(pp.url).toBe(founderUrl());
  });

  it("Organization : référence, founder = Person, LinkedIn entreprise axion-ia-france", () => {
    const o = noeud("Organization");
    expect(o.founder).toEqual({ "@id": FOUNDER_PERSON_ID });
    expect(o.sameAs).toEqual(["https://www.linkedin.com/company/axion-ia-france"]);
  });

  it("BreadcrumbList : Accueil › Équipe › Williams Jullin", () => {
    const items = noeud("BreadcrumbList").itemListElement as Array<{ name: string }>;
    expect(items.map((i) => i.name)).toEqual(["Accueil", "Équipe", "Williams Jullin"]);
  });

  it("FAQPage = les 4 Q/R, mot pour mot ; la Q/R financement seulement si les deux drapeaux", () => {
    const f = noeud("FAQPage").mainEntity as Array<{
      name: string;
      acceptedAnswer: { text: string };
    }>;
    expect(f.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(
      faq.map((q) => [q.question, q.reponse]),
    );
    expect(faqFondateurV8({ financementPublic: true })).toHaveLength(5);
    expect(faq).toHaveLength(4);
  });

  it("contenus fournis : sameAsPlus ajouté sans doublon ; certification en cours jamais déclarée", () => {
    const g = buildGrapheFondateur({
      contenu: {
        sameAsPlus: ["https://www.youtube.com/@exemple", FOUNDER.linkedin],
        certifications: [
          { nom: "OBTENUE", statut: "obtenue" },
          { nom: "EN-COURS", statut: "en_cours" },
        ],
      },
      faq,
      dateModified: DATE,
    });
    const p = g[0] as Record<string, unknown>;
    expect(p.sameAs).toEqual([...FOUNDER.profilsSociaux, "https://www.youtube.com/@exemple"]);
    expect(JSON.stringify(p.hasCredential)).toContain("OBTENUE");
    expect(JSON.stringify(p)).not.toContain("EN-COURS");
  });
});

describe("dateModifieeFondateur", () => {
  it("prend la plus récente, ignore null", () => {
    expect(
      dateModifieeFondateur(["2026-11-28T00:00:00.000Z", null, new Date("2026-12-10T08:00:00Z")]),
    ).toBe("2026-12-10T08:00:00.000Z");
  });
});
