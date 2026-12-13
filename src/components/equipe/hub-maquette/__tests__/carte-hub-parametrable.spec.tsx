import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";
import { SITE_URL } from "@/lib/seo";
import { buildCarteItemListJsonLd } from "@/lib/seo/equipe-hub-jsonld";

import { CarteHub } from "../CarteHub";

const fiche = (slug: string, departement: string): FichePublique => ({
  slug,
  categorie: "apporteur",
  estDirigeantPrincipal: false,
  accord: "n",
  fonction: "",
  reponseQui: "",
  afficherSurCarte: true,
  nom: slug.charAt(0).toUpperCase() + slug.slice(1),
  initiales: "X",
  departement,
});

const FICHES = [fiche("alice", "38"), fiche("bruno", "69"), fiche("chloe", "13")];

const liens = (c: HTMLElement) =>
  [...c.querySelectorAll(".liste a")].map((a) => a.getAttribute("href"));

describe("CarteHub paramétrable", () => {
  it("la liste texte compte autant de vrais liens que de points", () => {
    const { container } = render(<CarteHub fiches={FICHES} jsonLd={false} />);
    expect(liens(container)).toHaveLength(FICHES.length);
    expect(liens(container)).toContain("/fr/equipe/alice");
  });

  it("sans liste visible, la liste reste dans le HTML (sr-only) avec les mêmes liens", () => {
    const { container } = render(<CarteHub fiches={FICHES} avecListe={false} jsonLd={false} />);
    expect(container.querySelector(".liste.sr-only")).not.toBeNull();
    expect(liens(container)).toHaveLength(FICHES.length);
  });

  it("le filtre département restreint carte ET liste aux mêmes fiches", () => {
    const { container } = render(
      <CarteHub fiches={FICHES} filtre={{ departement: "38" }} taille="moyenne" jsonLd={false} />,
    );
    expect(liens(container)).toEqual(["/fr/equipe/alice"]);
    expect(container.querySelectorAll(".pt a.dot").length).toBe(1);
  });

  it("la vignette n'a ni filtres de rôle ni légende", () => {
    const { container } = render(<CarteHub fiches={FICHES} taille="vignette" jsonLd={false} />);
    expect(container.querySelector(".flt")).toBeNull();
    expect(container.querySelector(".leg")).toBeNull();
  });

  it("l'ItemList JSON-LD porte les mêmes fiches, dans le même ordre, que la carte", () => {
    const ld = buildCarteItemListJsonLd(FICHES) as {
      numberOfItems: number;
      itemListElement: Array<{ url: string }>;
    };
    expect(ld.numberOfItems).toBe(FICHES.length);
    expect(ld.itemListElement.map((i) => i.url)).toEqual(
      FICHES.map((f) => `${SITE_URL}/fr/equipe/${f.slug}`),
    );
  });

  it("aucune fiche placée : rien n'est rendu", () => {
    const { container } = render(<CarteHub fiches={[]} />);
    expect(container.innerHTML).toBe("");
  });
});
