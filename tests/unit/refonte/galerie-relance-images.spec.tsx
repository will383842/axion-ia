// @vitest-environment jsdom
/**
 * Galerie : une vignette en erreur (502 passager) est redemandée UNE fois, avec la même adresse.
 * Le test rend le corps réel de la page : il rougit si le composant n'y est plus posé.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CorpsGalerie2027 } from "@/app/[locale]/galerie/_v2027/Corps";
import { ATTENTE_MS, ETALEMENT_MS } from "@/components/galerie/RelanceImages";

const IMAGE = (i: number) =>
  ({
    id: `img-${i}`,
    filePath: `/images/axion-ia-${i}.webp`,
    module: "audits",
    width: 1200,
    height: 675,
    fileHash: `h${i}`,
    updatedAt: new Date("2026-12-10T09:00:00Z"),
    avifPath: null,
    lqipDataUri: null,
    translations: [{ slug: `image-${i}`, title: `Image ${i}`, alt: `Alt ${i}` }],
  }) as never;

const page = () => (
  <CorpsGalerie2027
    h1={{ avant: "Banque ", accent: "d’images" }}
    bref="En bref."
    nbImages={2}
    fil={[{ nom: "Accueil", href: "/" }]}
    rubriques={[]}
    images={[IMAGE(1), IMAGE(2)]}
    faq={null}
    offres={[]}
    graphe={[]}
  />
);

const vignettes = (racine: HTMLElement) => [
  ...racine.querySelectorAll<HTMLImageElement>(".gg-gal img"),
];
/**
 * Adresses réécrites sur l'image. C'est `src` qui compte : Firefox ne redemande rien quand `srcset` est
 * réécrit à l'identique, jsdom ne sait pas le montrer.
 */
const suivre = (img: HTMLImageElement) => {
  const pose = vi.spyOn(img, "setAttribute");
  return () => pose.mock.calls.filter(([n]) => n === "src").map(([, v]) => v);
};
const echouer = (img: HTMLImageElement) => act(() => void img.dispatchEvent(new Event("error")));
const attendre = () => act(() => void vi.advanceTimersByTime(ATTENTE_MS + ETALEMENT_MS));

describe("vignettes de la galerie en erreur de chargement", () => {
  // jsdom ne charge aucune image : `complete` y vaut faux dès qu'une adresse est posée.
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("redemande la même adresse, une seule fois, et seulement l'image en erreur", () => {
    const [a, b] = vignettes(render(page()).container) as [HTMLImageElement, HTMLImageElement];
    const adresse = a.getAttribute("src");
    expect(adresse).toContain("/_next/image");
    const demandesA = suivre(a);
    const demandesB = suivre(b);

    echouer(a);
    expect(demandesA(), "jamais aussitôt : la bascule dure encore").toEqual([]);
    attendre();
    expect(demandesA()).toEqual([adresse]);

    echouer(a);
    attendre();
    expect(demandesA(), "aucune boucle si l'image reste en erreur").toHaveLength(1);
    expect(demandesB()).toEqual([]);
  });

  it("rattrape une image déjà en échec avant l'hydratation, pas une image différée", () => {
    const echec = vi
      .spyOn(HTMLImageElement.prototype, "complete", "get")
      .mockImplementation(function (this: HTMLImageElement) {
        return this.getAttribute("alt") === "Alt 1";
      });
    const [a, b] = vignettes(render(page()).container) as [HTMLImageElement, HTMLImageElement];
    expect(echec).toHaveBeenCalled();
    const demandesA = suivre(a);
    const demandesB = suivre(b);
    attendre();
    expect(demandesA()).toHaveLength(1);
    expect(demandesB()).toEqual([]);
  });

  it("ne relance rien après le départ de la page", () => {
    const { container, unmount } = render(page());
    const [a] = vignettes(container) as [HTMLImageElement];
    const demandes = suivre(a);
    echouer(a);
    unmount();
    attendre();
    expect(demandes()).toEqual([]);
  });
});
