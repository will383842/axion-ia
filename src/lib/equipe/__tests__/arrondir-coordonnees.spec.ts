import { describe, expect, it } from "vitest";
import { arrondirCoordonnees } from "../arrondir-coordonnees";

const ville = { latitude: 45.188529, longitude: 5.724524 };
const departement = { latitude: 45.2634, longitude: 5.6571 };

describe("arrondirCoordonnees", () => {
  it("ville affichée : centre de la commune arrondi", () => {
    expect(
      arrondirCoordonnees({
        actuel: { latitude: 45.18853, longitude: 5.72452 },
        afficherVille: true,
        ville,
        departement,
      }),
    ).toEqual({ changer: true, latitude: 45.19, longitude: 5.72 });
  });

  it("ville masquée : centre du département", () => {
    expect(
      arrondirCoordonnees({
        actuel: { latitude: 45.19, longitude: 5.72 },
        afficherVille: false,
        ville,
        departement,
      }),
    ).toEqual({ changer: true, latitude: 45.26, longitude: 5.66 });
  });

  it("ville inconnue : laissée inchangée", () => {
    const actuel = { latitude: 45.123456, longitude: 5.654321 };
    expect(arrondirCoordonnees({ actuel, afficherVille: true, ville: null, departement })).toEqual({
      changer: false,
    });
    expect(arrondirCoordonnees({ actuel, afficherVille: false, ville: null, departement })).toEqual(
      { changer: false },
    );
  });

  it("idempotent : une seconde passe ne change plus rien", () => {
    const entree = {
      actuel: { latitude: 45.18853, longitude: 5.72452 },
      afficherVille: false,
      ville,
      departement,
    };
    const r = arrondirCoordonnees(entree);
    if (!r.changer) throw new Error("attendu : changement");
    expect(
      arrondirCoordonnees({ ...entree, actuel: { latitude: r.latitude, longitude: r.longitude } }),
    ).toEqual({ changer: false });
  });
});
