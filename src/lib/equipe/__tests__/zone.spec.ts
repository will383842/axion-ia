import { describe, expect, it } from "vitest";

import type { MembrePublic } from "../depuis-membre";
import { cheminsPublicsFiche } from "../chemins-publics";
import { membresIndexablesEquipe } from "../hub";
import {
  PLAFOND_REGION,
  PLAFOND_VILLE,
  cheminsZoneCollaborateur,
  collaborateursDeLaZone,
  enRegion,
} from "../zone";

const LONG = "x".repeat(320);

/** Un membre publié ET indexable (vraie photo consentie + trois éléments propres). */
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

describe("membresIndexablesEquipe", () => {
  it("garde toutes les fiches publiées, même sans vraie photo (jamais cachées des moteurs)", () => {
    const r = membresIndexablesEquipe([
      membre({ slug: "alice" }),
      membre({ slug: "bob", photoKind: "avatar", photoConsentAt: null }),
    ]);
    expect(r.map((m) => m.slug)).toEqual(["alice", "bob"]);
  });
});

describe("collaborateursDeLaZone", () => {
  it("région : trie par prénom, garde la fiche sans vraie photo", () => {
    const r = collaborateursDeLaZone(
      [
        membre({ slug: "zoe" }),
        membre({ slug: "alice" }),
        membre({ slug: "bob", photoKind: "avatar", photoConsentAt: null }),
        membre({ slug: "clara", departmentCode: "69" }),
      ],
      { regionSlug: "bretagne" },
    );
    expect(r.map((c) => c.slug)).toEqual(["alice", "bob", "zoe"]);
  });

  it("ville masquée : absente de la page de ville, présente sur la région", () => {
    const membres = [
      membre({ slug: "alice", citySlug: "rennes", afficherVille: true }),
      membre({ slug: "bob", citySlug: "rennes", afficherVille: false }),
    ];
    const ville = collaborateursDeLaZone(membres, { regionSlug: "bretagne", citySlug: "rennes" });
    // G9 : bob intervient dans toute la région, donc figure aussi sur la page de Rennes, mais sous la
    // phrase de zone (jamais sous sa ville personnelle) et après la personne qui est chez elle.
    expect(ville.map((c) => c.slug)).toEqual(["alice", "bob"]);
    expect(ville[0]?.zoneVoisine).toBeUndefined();
    expect(ville[1]?.zoneVoisine).toBe("Intervient dans toute la région Bretagne");
    expect(ville[1]?.lieu).not.toMatch(/rennes/i);
    const region = collaborateursDeLaZone(membres, { regionSlug: "bretagne" });
    expect(region.map((c) => c.slug)).toEqual(["alice", "bob"]);
    // Le lieu d'une fiche à ville masquée est son département, jamais la ville.
    expect(region.find((c) => c.slug === "bob")?.lieu).not.toMatch(/rennes/i);
  });

  it("G9 : un apporteur figure sur la page de chaque grande ville de sa région, pas hors région", () => {
    const n = membre({ slug: "gaelle", citySlug: "nantes", departmentCode: "44" });
    const pdl = (citySlug: string) =>
      collaborateursDeLaZone([n], { regionSlug: "pays-de-la-loire", citySlug }).map((c) => c.slug);
    for (const v of ["nantes", "angers", "le-mans", "saint-nazaire", "cholet"]) {
      expect(pdl(v), v).toEqual(["gaelle"]);
    }
    expect(collaborateursDeLaZone([n], { regionSlug: "bretagne", citySlug: "rennes" })).toEqual([]);
    expect(collaborateursDeLaZone([n], { regionSlug: "bretagne" })).toEqual([]);
  });

  it("Grenoble : présent sur AURA et sur la page de Grenoble", () => {
    const g = membre({ slug: "gaelle", citySlug: "grenoble", departmentCode: "38" });
    expect(
      collaborateursDeLaZone([g], { regionSlug: "auvergne-rhone-alpes" }).map((c) => c.slug),
    ).toEqual(["gaelle"]);
    expect(
      collaborateursDeLaZone([g], { regionSlug: "auvergne-rhone-alpes", citySlug: "grenoble" }).map(
        (c) => c.slug,
      ),
    ).toEqual(["gaelle"]);
  });

  it("plafonds : 12 sur une région, 3 sur une ville", () => {
    const beaucoup = Array.from({ length: 20 }, (_, i) =>
      membre({ slug: `p${String(i).padStart(2, "0")}`, citySlug: "rennes" }),
    );
    expect(PLAFOND_REGION).toBe(12);
    expect(PLAFOND_VILLE).toBe(3);
    expect(collaborateursDeLaZone(beaucoup, { regionSlug: "bretagne" })).toHaveLength(12);
    expect(
      collaborateursDeLaZone(beaucoup, { regionSlug: "bretagne", citySlug: "rennes" }),
    ).toHaveLength(3);
  });

  it("rend le total avant plafond pour le lien « Voir tous »", () => {
    const beaucoup = Array.from({ length: 14 }, (_, i) => membre({ slug: `q${i}` }));
    expect(
      collaborateursDeLaZone(beaucoup, { regionSlug: "bretagne" }, { avecTotal: true }).total,
    ).toBe(14);
  });
});

describe("enRegion", () => {
  it("accorde la préposition", () => {
    expect(enRegion("Bretagne")).toBe("en Bretagne");
    expect(enRegion("Hauts-de-France")).toBe("dans les Hauts-de-France");
    expect(enRegion("Grand Est")).toBe("dans le Grand Est");
    expect(enRegion("Pays de la Loire")).toBe("dans les Pays de la Loire");
    expect(enRegion("Île-de-France")).toBe("en Île-de-France");
  });
});

describe("cheminsZoneCollaborateur (purge)", () => {
  const GRANDES_BRETAGNE = [
    "/fr/implantations/bretagne/rennes",
    "/fr/implantations/bretagne/brest",
  ];
  // E2 : départements limitrophes de l'Ille-et-Vilaine (22, 44, 49, 50, 53, 56), en dernier.
  const VOISINS_35 = [
    "/fr/implantations/bretagne/departement/22",
    "/fr/implantations/pays-de-la-loire/departement/44",
    "/fr/implantations/pays-de-la-loire/departement/49",
    "/fr/implantations/normandie/departement/50",
    "/fr/implantations/pays-de-la-loire/departement/53",
    "/fr/implantations/bretagne/departement/56",
  ];

  it("région, département et grandes villes indexées quand la ville n'est pas choisie ou pas indexée", () => {
    expect(
      cheminsZoneCollaborateur({ departmentCode: "35", citySlug: "rennes", afficherVille: false }),
    ).toEqual([
      "/fr/implantations/bretagne",
      "/fr/implantations/bretagne/departement/35",
      ...GRANDES_BRETAGNE,
      ...VOISINS_35,
    ]);
    expect(
      cheminsZoneCollaborateur({ departmentCode: "35", citySlug: null, afficherVille: true }),
    ).toEqual([
      "/fr/implantations/bretagne",
      "/fr/implantations/bretagne/departement/35",
      ...GRANDES_BRETAGNE,
      ...VOISINS_35,
    ]);
    expect(
      cheminsZoneCollaborateur({
        departmentCode: "35",
        citySlug: "ville-inconnue",
        afficherVille: true,
      }),
    ).toEqual([
      "/fr/implantations/bretagne",
      "/fr/implantations/bretagne/departement/35",
      ...GRANDES_BRETAGNE,
      ...VOISINS_35,
    ]);
  });

  it("région puis ville quand la ville est choisie et indexée", () => {
    expect(
      cheminsZoneCollaborateur({ departmentCode: "35", citySlug: "rennes", afficherVille: true }),
    ).toEqual([
      "/fr/implantations/bretagne",
      "/fr/implantations/bretagne/departement/35",
      "/fr/implantations/bretagne/rennes",
      "/fr/implantations/bretagne/brest",
      ...VOISINS_35,
    ]);
  });

  it("rien si le département est inconnu ou absent", () => {
    expect(
      cheminsZoneCollaborateur({ departmentCode: "99", citySlug: "rennes", afficherVille: true }),
    ).toEqual([]);
    expect(
      cheminsZoneCollaborateur({ departmentCode: null, citySlug: null, afficherVille: true }),
    ).toEqual([]);
  });

  it("avec les chemins d'une fiche : exacts, dans l'ordre, et au plus 30", () => {
    const zone = cheminsZoneCollaborateur({
      departmentCode: "35",
      citySlug: "rennes",
      afficherVille: true,
    });
    const tous = cheminsPublicsFiche("alice", zone);
    expect(tous.slice(0, 8)).toEqual([
      "/fr/equipe/alice",
      "/fr/equipe",
      "/fr",
      "/api/og/equipe/alice",
      "/fr/equipe/williams",
      "/fr/implantations/bretagne",
      "/fr/implantations/bretagne/departement/35",
      "/fr/implantations/bretagne/rennes",
    ]);
    expect(tous.length).toBeLessThanOrEqual(30);
  });
});
