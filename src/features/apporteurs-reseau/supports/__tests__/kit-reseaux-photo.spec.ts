// La règle « ce visuel exige la photo » de l'écran suit celle du rendu : sinon l'écran promet une image
// que la route PNG refuse (404), comme l'a montré l'e2e 20.c sur une fiche sans photo.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { visuelExigePhoto } from "../kit-reseaux-photo";
import { exigePhoto } from "../reseaux/rendu/rendu";
import { PHOTOS_PROFIL, VISUELS_PAR_RESEAU } from "../reseaux/zones";

describe("visuelExigePhoto", () => {
  it("coïncide avec exigePhoto pour tous les visuels du catalogue", () => {
    const tous = [...PHOTOS_PROFIL, ...Object.values(VISUELS_PAR_RESEAU).flat()];
    expect(tous.length).toBeGreaterThan(10);
    for (const spec of tous) expect(visuelExigePhoto(spec.gabarit), spec.id).toBe(exigePhoto(spec));
  });
});
