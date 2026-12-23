/** @vitest-environment jsdom */
// P-images-2 : affichage des instantanés `seo:images` et `seo:images-plans`, lecture seule.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ControleImages, controleImagesAffiche } from "../_v2/ControleImages";

describe("ControleImages", () => {
  it("interrupteur : éteint sauf « true » exact", () => {
    expect(controleImagesAffiche({})).toBe(false);
    expect(controleImagesAffiche({ SEO_ECRAN_IMAGES_ENABLED: "1" })).toBe(false);
    expect(controleImagesAffiche({ SEO_ECRAN_IMAGES_ENABLED: "true" })).toBe(true);
  });

  it("aucun instantané : « jamais lancé », jamais un zéro", () => {
    render(<ControleImages pages={null} plans={null} />);
    expect(screen.getAllByText(/jamais lancé ou illisible/i)).toHaveLength(2);
  });

  it("date du dernier contrôle et défauts groupés par type", () => {
    render(
      <ControleImages
        pages={{
          calculeLe: "2026-12-21T11:07:00.000Z",
          curseur: 0,
          totalPages: 12,
          releves: [],
          agregat: {
            parType: [],
            parDefaut: { alt_absent: 3 },
            piresPages: [],
            typesEnAlerte: [],
          },
        }}
        plans={{
          calculeLe: "2026-12-21T11:09:00.000Z",
          parDefaut: { image_non_200: 2, image_pas_une_image: 0 },
        }}
      />,
    );
    expect(screen.getAllByText(/21\/12\/2026/)).toHaveLength(2);
    expect(screen.getByText("alt_absent")).toBeTruthy();
    expect(screen.getByText("image_non_200")).toBeTruthy();
    expect(screen.queryByText("image_pas_une_image")).toBeNull();
  });
});
