/** Lot 3 (G4) : second BreadcrumbList, géographique, sur les seules pages qui existent. */
import { describe, expect, it } from "vitest";

import { buildBreadcrumbGeographiqueJsonLd } from "../collaborateur-jsonld";

const base = { slug: "camille", nom: "Camille" };
const noms = (n: Record<string, unknown> | null) =>
  (n?.["itemListElement"] as Array<{ name: string; item: string; position: number }>) ?? [];

describe("fil d'Ariane géographique de la fiche", () => {
  it("avec ville indexée : Accueil > Implantations > Région > Département > Ville > Prénom", () => {
    const n = buildBreadcrumbGeographiqueJsonLd({ ...base, departement: "35", ville: "Rennes" }, {
      v2: { villeIndexee: { slug: "rennes", regionSlug: "bretagne" } },
    } as never);
    const l = noms(n as never);
    expect(l.map((x) => x.name)).toEqual([
      "Accueil",
      "Implantations",
      "Bretagne",
      "Ille-et-Vilaine",
      "Rennes",
      "Camille",
    ]);
    expect(l.map((x) => x.position)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(l.map((x) => new URL(x.item).pathname)).toEqual([
      "/fr",
      "/fr/implantations",
      "/fr/implantations/bretagne",
      "/fr/implantations/bretagne/departement/35",
      "/fr/implantations/bretagne/rennes",
      "/fr/equipe/camille",
    ]);
    expect(n?.["@id"]).toMatch(/#breadcrumb-geographique$/);
  });

  it("département seul (ville masquée ou page absente) : s'arrête au département", () => {
    const n = buildBreadcrumbGeographiqueJsonLd({ ...base, departement: "35" }, {
      v2: { villeIndexee: null },
    } as never);
    expect(noms(n as never).map((x) => x.name)).toEqual([
      "Accueil",
      "Implantations",
      "Bretagne",
      "Ille-et-Vilaine",
      "Camille",
    ]);
  });

  it("sans lieu (ou département inconnu) : aucun nœud", () => {
    expect(buildBreadcrumbGeographiqueJsonLd(base, {} as never)).toBeNull();
    expect(
      buildBreadcrumbGeographiqueJsonLd({ ...base, departement: "ZZ" }, {} as never),
    ).toBeNull();
  });
});
