import { describe, expect, it } from "vitest";

import type { PointCarteMembre } from "../collaborateurs";
import { provisoiresDuDepartement } from "../provisoires-departement";

const point = (p: Partial<PointCarteMembre> & { slug: string }): PointCarteMembre => ({
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  category: "apporteur",
  citySlug: null,
  afficherVille: false,
  locationLabel: "le Rhône",
  departmentCode: "69",
  latitude: null,
  longitude: null,
  ...p,
});

describe("provisoiresDuDepartement (D3)", () => {
  it("garde le seul département demandé, trié par prénom", () => {
    const l = provisoiresDuDepartement(
      [
        point({ slug: "zoe" }),
        point({ slug: "anna", departmentCode: "38" }),
        point({ slug: "bea" }),
      ],
      "69",
    );
    expect(l.map((p) => p.slug)).toEqual(["bea", "zoe"]);
  });

  it("la ville seulement si la personne l'a choisie, sans le code entre parenthèses", () => {
    const [avec] = provisoiresDuDepartement(
      [point({ slug: "alice", afficherVille: true, locationLabel: "Villeurbanne (69)" })],
      "69",
    );
    expect(avec).toEqual({ slug: "alice", prenom: "Alice", ville: "Villeurbanne" });
    const [sans] = provisoiresDuDepartement(
      [point({ slug: "alice", afficherVille: false, locationLabel: "Villeurbanne (69)" })],
      "69",
    );
    expect(sans?.ville).toBeNull();
  });

  it("code de département normalisé (« 1 » = « 01 », « 2a » = « 2A ») ; code inconnu : vide", () => {
    expect(
      provisoiresDuDepartement([point({ slug: "a", departmentCode: "01" })], "1"),
    ).toHaveLength(1);
    expect(
      provisoiresDuDepartement([point({ slug: "a", departmentCode: "2A" })], "2a"),
    ).toHaveLength(1);
    expect(provisoiresDuDepartement([point({ slug: "a" })], "zz")).toEqual([]);
  });
});
