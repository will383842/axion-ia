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
          plansPages: 3,
          imagesSondees: 40,
        }}
      />,
    );
    expect(screen.getAllByText(/21\/12\/2026/)).toHaveLength(2);
    expect(screen.getByText("Texte alternatif absent")).toBeTruthy();
    expect(screen.getByText("Image qui ne répond pas")).toBeTruthy();
    expect(screen.queryByText("Fichier servi qui n'est pas une image")).toBeNull();
    // Jamais le nom de code à l'écran.
    expect(document.body.textContent).not.toMatch(/alt_absent|image_non_200/);
  });
});

describe("ControleImages : nombre de pages contrôlées", () => {
  const releve = { chemin: "/fr", type: "autre", images: 1, defauts: [] } as never;
  const agregat = { parType: [], parDefaut: {}, piresPages: [], typesEnAlerte: [] } as never;
  const pages = (releves: never[]) => ({
    calculeLe: "2026-12-21T11:07:00.000Z",
    curseur: 0,
    totalPages: 12,
    releves,
    agregat,
  });
  const plans = (imagesSondees: number) => ({
    calculeLe: "2026-12-21T11:09:00.000Z",
    parDefaut: {},
    plansPages: 3,
    imagesSondees,
  });

  it("zéro page ou zéro image : jamais « Aucun défaut »", () => {
    render(<ControleImages pages={pages([])} plans={plans(0)} />);
    expect(screen.queryByText("Aucun défaut")).toBeNull();
    expect(screen.getByText(/0 page\(s\) contrôlée\(s\) sur 12/)).toBeTruthy();
    expect(screen.getByText(/0 image\(s\) sondée\(s\)/)).toBeTruthy();
  });

  it("des pages contrôlées sans défaut : le nombre et « Aucun défaut »", () => {
    render(<ControleImages pages={pages([releve, releve])} plans={plans(7)} />);
    expect(screen.getByText(/2 page\(s\) contrôlée\(s\) sur 12/)).toBeTruthy();
    expect(screen.getByText(/7 image\(s\) sondée\(s\)/)).toBeTruthy();
    expect(screen.getAllByText("Aucun défaut").length).toBeGreaterThan(0);
  });
});

describe("ControleImages : doublons et orphelines (P-images-5)", () => {
  const base = {
    calculeLe: "2026-12-21T11:07:00.000Z",
    curseur: 0,
    totalPages: 1,
    releves: [],
    agregat: { parType: [], parDefaut: {}, piresPages: [], typesEnAlerte: [] },
  };

  it("absent sans rapport", () => {
    render(<ControleImages pages={base} plans={null} />);
    expect(screen.queryByText(/orphelines/i)).toBeNull();
  });

  it("groupes, orphelines, et la troncature est dite", () => {
    render(
      <ControleImages
        pages={{
          ...base,
          doublons: {
            calculeLe: base.calculeLe,
            fichiers: 9,
            totalGroupes: 1,
            groupes: [{ type: "exact", chemins: ["/illustrations/a.png", "/illustrations/b.png"] }],
            totalOrphelines: 3,
            orphelines: ["/illustrations/o.png"],
          },
        }}
        plans={null}
      />,
    );
    expect(screen.getByText("/illustrations/a.png, /illustrations/b.png")).toBeTruthy();
    expect(screen.getByText("/illustrations/o.png")).toBeTruthy();
    expect(screen.getByText(/1 affiché\(s\) sur 3/)).toBeTruthy();
  });
});
