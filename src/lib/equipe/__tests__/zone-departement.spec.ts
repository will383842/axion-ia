import { describe, expect, it } from "vitest";

import { isNoindexStubRoute } from "@/lib/seo-noindex-routes";

import { NOMS_DEPARTEMENTS } from "../departements";
import {
  codeDepartementNormal,
  departementsLimitrophes,
  tousLesCodesDepartement,
} from "../departements-limitrophes";
import type { MembrePublic } from "../depuis-membre";
import {
  PLAFOND_PROCHES,
  collaborateursDuDepartement,
  descriptionDepartement,
  phraseReponseDepartement,
  titreDepartement,
} from "../zone-departement";

const LONG = "x".repeat(320);

const membre = (p: Partial<MembrePublic> & { slug: string }): MembrePublic => ({
  category: "apporteur",
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: "Elle présente Axion-IA.com aux dirigeants.",
  bioMd: LONG,
  skills: ["a", "b", "c"],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: "https://exemple.fr",
  citySlug: null,
  afficherVille: true,
  departmentCode: "35",
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: false,
  photoKind: "reelle",
  photoUrl256: "/p/a-256.webp",
  photoUrl1024: "/p/a-1024.webp",
  photoAlt: null,
  photoConsentAt: new Date("2026-11-01"),
  linkedinConsentAt: null,
  publishedAt: new Date("2026-11-01"),
  updatedAt: new Date("2026-11-02"),
  ...p,
});

const mots = (t: string) => t.trim().split(/\s+/).length;

describe("départements limitrophes", () => {
  it("ne cite que des codes connus, sans soi-même, de façon symétrique et triée", () => {
    for (const code of tousLesCodesDepartement()) {
      const v = departementsLimitrophes(code);
      expect(v).toEqual([...new Set(v)].sort());
      expect(v).not.toContain(code);
      for (const autre of v) {
        expect(NOMS_DEPARTEMENTS).toHaveProperty(autre);
        expect(departementsLimitrophes(autre)).toContain(code);
      }
    }
  });

  it("quelques frontières connues ; l'outre-mer n'a pas de voisin", () => {
    expect(departementsLimitrophes("35")).toEqual(["22", "44", "49", "50", "53", "56"]);
    expect(departementsLimitrophes("2A")).toEqual(["2B"]);
    expect(departementsLimitrophes("971")).toEqual([]);
    expect(departementsLimitrophes("99")).toEqual([]);
    expect(departementsLimitrophes("75")).toEqual(["92", "93", "94"]);
  });

  it("cas connus : 73↔74, Ardèche sans Vaucluse, Corse fermée sur elle-même", () => {
    expect(departementsLimitrophes("73")).toContain("74");
    expect(departementsLimitrophes("74")).toEqual(["01", "73"]);
    expect(departementsLimitrophes("07")).not.toContain("84");
    expect(departementsLimitrophes("84")).not.toContain("07");
    expect(departementsLimitrophes("2A")).toEqual(["2B"]);
    expect(departementsLimitrophes("2B")).toEqual(["2A"]);
  });

  it("Vosges ↔ Territoire de Belfort (Ballon d'Alsace)", () => {
    expect(departementsLimitrophes("88")).toContain("90");
    expect(departementsLimitrophes("90")).toContain("88");
  });

  it("normalise les codes", () => {
    expect(codeDepartementNormal("2a")).toBe("2A");
    expect(codeDepartementNormal("5")).toBe("05");
    expect(codeDepartementNormal("20")).toBeNull();
  });
});

describe("collaborateursDuDepartement", () => {
  it("0 apporteur : liste vide, les plus proches (limitrophes d'abord) complètent", () => {
    const r = collaborateursDuDepartement(
      [
        membre({ slug: "anna", departmentCode: "56" }), // limitrophe
        membre({ slug: "bob", departmentCode: "29" }), // même région, non limitrophe
        membre({ slug: "carl", departmentCode: "75" }), // loin
      ],
      "35",
    );
    expect(r?.liste).toEqual([]);
    expect(r?.proches.map((c) => c.slug)).toEqual(["anna", "bob"]);
  });

  it("1 apporteur : il est listé, les proches complètent sans le répéter", () => {
    const r = collaborateursDuDepartement(
      [
        membre({ slug: "alice", departmentCode: "35" }),
        membre({ slug: "bob", departmentCode: "22" }),
      ],
      "35",
    );
    expect(r?.liste.map((c) => c.slug)).toEqual(["alice"]);
    expect(r?.proches.map((c) => c.slug)).toEqual(["bob"]);
  });

  it("3 apporteurs : tous listés, aucun proche", () => {
    const r = collaborateursDuDepartement(
      [
        membre({ slug: "cecile", departmentCode: "35" }),
        membre({ slug: "alice", departmentCode: "35" }),
        membre({ slug: "bea", departmentCode: "35" }),
        membre({ slug: "bob", departmentCode: "22" }),
      ],
      "35",
    );
    expect(r?.liste.map((c) => c.slug)).toEqual(["alice", "bea", "cecile"]);
    expect(r?.proches).toEqual([]);
  });

  it("aucun plafond sur la liste du département", () => {
    const noms = Array.from({ length: 20 }, (_, i) => `p${String.fromCharCode(97 + i)}`);
    const r = collaborateursDuDepartement(
      noms.map((slug) => membre({ slug })),
      "35",
    );
    expect(r?.liste).toHaveLength(20);
  });

  it("plafonne les proches et ne montre jamais la ville masquée", () => {
    const r = collaborateursDuDepartement(
      ["a", "b", "c", "d", "e"].map((slug) =>
        membre({
          slug,
          departmentCode: "22",
          citySlug: "rennes",
          afficherVille: false,
        }),
      ),
      "35",
    );
    expect(r?.proches).toHaveLength(PLAFOND_PROCHES);
    for (const c of r?.proches ?? []) expect(c.lieu).not.toContain("Rennes");
  });

  it("code inconnu : null", () => {
    expect(collaborateursDuDepartement([], "99")).toBeNull();
  });
});

describe("textes de la page", () => {
  it("phrase-réponse de 25 à 40 mots, sans « membre », pour 0, 1, 2 et 3 personnes", () => {
    for (const code of ["38", "75", "2A", "971"]) {
      for (const n of [0, 1, 2, 3, 12]) {
        const p = phraseReponseDepartement(code, n);
        expect(mots(p), `${code}/${n}: ${p}`).toBeGreaterThanOrEqual(25);
        expect(mots(p), `${code}/${n}: ${p}`).toBeLessThanOrEqual(40);
        expect(p).not.toMatch(/membre|Grenoble/i);
      }
    }
    expect(phraseReponseDepartement("38", 0)).toContain(
      "Un collaborateur ou une collaboratrice Axion-IA.com de la zone voisine vous répond",
    );
  });

  it("titre ≤ 60 signes et description de 140 à 158 pour chaque département", () => {
    for (const code of tousLesCodesDepartement()) {
      const t = titreDepartement(code);
      const d = descriptionDepartement(code);
      expect(t.length, t).toBeLessThanOrEqual(60);
      expect(t).toContain("Axion-IA.com");
      expect(d.length, `${code}: ${d}`).toBeGreaterThanOrEqual(140);
      expect(d.length, `${code}: ${d}`).toBeLessThanOrEqual(158);
      expect(`${t} ${d}`).not.toMatch(/membre|Grenoble/i);
    }
  });
});

describe("indexabilité de l'adresse", () => {
  it("la page d'un département n'est jamais noindex, même dans une région non indexable", () => {
    expect(isNoindexStubRoute("/fr/implantations/bretagne/departement/35")).toBe(false);
    expect(isNoindexStubRoute("/fr/implantations/corse/departement/2a")).toBe(false);
    expect(isNoindexStubRoute("/fr/implantations/guadeloupe/departement/971")).toBe(false);
  });
});
