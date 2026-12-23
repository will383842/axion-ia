import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const preload = vi.hoisted(() => vi.fn());
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload,
}));

import { PortraitCollaborateur } from "../PortraitCollaborateur";

const base = "/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d";
const variantes = {
  webp: `${base}-640.webp 640w, ${base}-1024.webp 1024w`,
  avif: `${base}-640.avif 640w, ${base}-1024.avif 1024w`,
  carre256: `${base}-256.webp`,
  carre256Avif: `${base}-256.avif`,
};
const fiche = {
  nom: "Camille",
  initiales: "C",
  categorie: "apporteur" as const,
  photo: {
    src: `${base}-1024.webp`,
    largeur: 1024,
    hauteur: 1280,
    alt: "Camille, collaboratrice du réseau Axion-IA.com à Lyon",
    consentementLe: "2026-12-01T10:00:00.000Z",
    variantes,
  },
};

describe("PortraitCollaborateur avec variantes", () => {
  it("rend un <picture> : deux source (AVIF puis WebP) et une img 1024 × 1280", () => {
    const { container } = render(<PortraitCollaborateur fiche={fiche} />);
    const sources = container.querySelectorAll("picture > source");
    expect(sources).toHaveLength(2);
    expect(sources[0]?.getAttribute("type")).toBe("image/avif");
    expect(sources[0]?.getAttribute("srcset")).toBe(variantes.avif);
    expect(sources[1]?.getAttribute("type")).toBe("image/webp");
    expect(sources[1]?.getAttribute("srcset")).toBe(variantes.webp);
    const img = container.querySelector("picture > img");
    expect(img?.getAttribute("src")).toBe(fiche.photo.src);
    expect(img?.getAttribute("width")).toBe("1024");
    expect(img?.getAttribute("height")).toBe("1280");
    expect(img?.getAttribute("alt")).toBe(fiche.photo.alt);
    expect(img?.getAttribute("decoding")).toBe("async");
    expect(container.firstElementChild?.className).toContain("aspect-[4/5]");
    expect(container.firstElementChild?.className).not.toContain("aspect-square");
  });

  it("arche : le cadre n'a aucun aspect-ratio (h-full w-full), l'arche porte le ratio", () => {
    const { container } = render(<PortraitCollaborateur fiche={fiche} arche />);
    const cls = container.firstElementChild?.className ?? "";
    expect(cls).toContain("h-full");
    expect(cls).toContain("w-full");
    expect(cls).not.toContain("aspect-");
  });

  it("priority : eager + fetchpriority high, et préchargement AVIF", () => {
    preload.mockClear();
    const { container } = render(<PortraitCollaborateur fiche={fiche} priority />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("loading")).toBe("eager");
    expect(img?.getAttribute("fetchpriority")).toBe("high");
    expect(preload).toHaveBeenCalledWith(
      fiche.photo.src,
      expect.objectContaining({
        as: "image",
        fetchPriority: "high",
        imageSrcSet: variantes.avif,
        type: "image/avif",
      }),
    );
  });

  it("sans priority : lazy, aucun fetchpriority=high, aucun préchargement", () => {
    preload.mockClear();
    const { container } = render(<PortraitCollaborateur fiche={fiche} />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("loading")).toBe("lazy");
    expect(img?.getAttribute("fetchpriority")).not.toBe("high");
    expect(preload).not.toHaveBeenCalled();
  });

  it("carre : variantes 256 carrées, conteneur aspect-square", () => {
    const { container } = render(<PortraitCollaborateur fiche={fiche} carre />);
    const sources = container.querySelectorAll("picture > source");
    expect(sources[0]?.getAttribute("srcset")).toBe(variantes.carre256Avif);
    expect(sources[1]?.getAttribute("srcset")).toBe(variantes.carre256);
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toBe(variantes.carre256);
    expect(img?.getAttribute("width")).toBe("256");
    expect(img?.getAttribute("height")).toBe("256");
    expect(container.firstElementChild?.className).toContain("aspect-square");
  });

  it("sans variantes : rendu inchangé (aspect-square, pas de <picture>)", () => {
    const { variantes: _v, ...photoSans } = fiche.photo;
    const sans = { ...fiche, photo: { ...photoSans, src: "/p.jpg" } };
    const { container } = render(<PortraitCollaborateur fiche={sans} />);
    expect(container.querySelector("picture")).toBeNull();
    expect(container.firstElementChild?.className).toContain("aspect-square");
    expect(container.querySelector("img")).not.toBeNull();
  });

  it("sans consentement daté : avatar même avec variantes", () => {
    const sans = { ...fiche, photo: { ...fiche.photo, consentementLe: null } };
    const { container } = render(<PortraitCollaborateur fiche={sans} />);
    expect(container.querySelector("picture")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });
});
