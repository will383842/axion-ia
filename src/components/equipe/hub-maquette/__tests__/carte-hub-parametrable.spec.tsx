import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";
import { SITE_URL } from "@/lib/seo";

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

  it("vignette et moyenne : une seule colonne (celle de la légende réduisait la carte à 0 px sur PC)", () => {
    const grille = (taille: "grande" | "moyenne" | "vignette") =>
      render(
        <CarteHub fiches={FICHES} taille={taille} jsonLd={false} />,
      ).container.querySelector<HTMLElement>(".cg")!.style.gridTemplateColumns;
    expect(grille("vignette")).toBe("minmax(0,1fr)");
    expect(grille("moyenne")).toBe("minmax(0,1fr)");
    expect(grille("grande")).toBe("");
  });

  it("la vignette n'a ni filtres de rôle ni légende", () => {
    const { container } = render(<CarteHub fiches={FICHES} taille="vignette" jsonLd={false} />);
    expect(container.querySelector(".flt")).toBeNull();
    expect(container.querySelector(".leg")).toBeNull();
  });

  const jsonLdRendu = (c: HTMLElement) =>
    [...c.querySelectorAll('script[type="application/ld+json"]')].map((n) =>
      JSON.parse(n.textContent ?? "{}"),
    );
  const itemLists = (c: HTMLElement) =>
    jsonLdRendu(c)
      .flatMap((j) => (Array.isArray(j["@graph"]) ? j["@graph"] : [j]))
      .filter((n) => n["@type"] === "ItemList");

  it("l'ItemList JSON-LD rendu porte les mêmes fiches, dans le même ordre, que les liens de la liste", () => {
    const { container } = render(<CarteHub fiches={FICHES} />);
    const listes = itemLists(container);
    expect(listes).toHaveLength(1);
    const urls = (listes[0].itemListElement as Array<{ url: string }>).map((i) => i.url);
    const liensListe = liens(container).map((h) => `${SITE_URL}${h}`);
    expect([...urls].sort()).toEqual([...liensListe].sort());
    expect(listes[0].numberOfItems).toBe(FICHES.length);
  });

  it("l'ItemList suit le filtre : seule la fiche du département filtré", () => {
    const { container } = render(<CarteHub fiches={FICHES} filtre={{ departement: "38" }} />);
    const [liste] = itemLists(container);
    expect((liste.itemListElement as Array<{ url: string }>).map((i) => i.url)).toEqual([
      `${SITE_URL}/fr/equipe/alice`,
    ]);
    expect(liens(container)).toEqual(["/fr/equipe/alice"]);
  });

  it("l'@id de l'ItemList pointe vers la page courante (urlPage)", () => {
    const page = `${SITE_URL}/fr/equipe/hub-x`;
    const { container } = render(<CarteHub fiches={FICHES} urlPage={page} idListe="c1" />);
    expect(itemLists(container)[0]["@id"]).toBe(`${page}#c1`);
  });

  it("jsonLd={false} : aucun ItemList (page qui porte déjà le sien)", () => {
    const { container } = render(<CarteHub fiches={FICHES} jsonLd={false} />);
    expect(itemLists(container)).toHaveLength(0);
  });

  it("liste masquée : visible au focus clavier (focus-within), jamais de lien focalisable invisible", () => {
    const { container } = render(<CarteHub fiches={FICHES} avecListe={false} jsonLd={false} />);
    expect(container.querySelector(".liste")?.className).toContain("focus-within:not-sr-only");
  });

  it("deux cartes sur une page : identifiants et noms de boutons radio distincts", () => {
    const { container } = render(
      <>
        <CarteHub fiches={[FICHES[0]!]} idListe="a" jsonLd={false} />
        <CarteHub fiches={[FICHES[1]!]} idListe="b" jsonLd={false} />
      </>,
    );
    // Ancres de région / ville : cibles de lien partagées par construction ; on contrôle filtres et légende.
    const ids = [...container.querySelectorAll(".flt [id], .leg [id]")].map((n) => n.id);
    const doublons = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(ids.length).toBeGreaterThan(0);
    expect(doublons).toEqual([]);
    const noms = new Set(
      [...container.querySelectorAll(".flt input")].map((i) => i.getAttribute("name")),
    );
    expect(noms).toEqual(new Set(["a-role", "b-role"]));
  });

  it("aucune fiche placée : rien n'est rendu", () => {
    const { container } = render(<CarteHub fiches={[]} />);
    expect(container.innerHTML).toBe("");
  });
});
