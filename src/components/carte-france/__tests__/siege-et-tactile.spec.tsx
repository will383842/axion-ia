// Écran tactile et siège : un point ne disparaît jamais, la petite fiche reste entière, rien ne recouvre le siège.
// Fiches FICTIVES.
// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";

import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import { CSS_CARTE_PERSONNES } from "@/components/equipe/hub-maquette/carte-personnes-css";
import { CSS_HUB } from "@/components/equipe/hub-maquette/hub-maquette-css";
import type { FichePublique } from "@/lib/equipe";
import { SIEGE, positionSiege } from "@/lib/equipe/siege";
import { CarteFranceUnique } from "../CarteFranceUnique";
import { CSS_SCENE } from "../scene-css";
import ZoomCarte from "../ZoomCarte";
import { RAYON_MARQUE_PX, RAYON_SIEGE_PX, diametreCouronne, ecarter, foyer } from "../zoom-logique";

const fiche = (slug: string, departement: string, ville: string) =>
  ({
    slug,
    nom: slug,
    initiales: "X",
    categorie: "apporteur",
    accord: "f",
    fonction: "",
    reponseQui: "",
    estDirigeantPrincipal: false,
    afficherSurCarte: true,
    departement,
    ville,
  }) as FichePublique;

const SUR_PLACE = (slug: string) => fiche(slug, SIEGE.departement, SIEGE.ville);
/** Une personne seule, une couronne (2) et un « +N » (8). */
const EQUIPE = [
  fiche("ana", "29", "Brest"),
  fiche("bob", "13", "Marseille"),
  fiche("cleo", "13", "Marseille"),
  ...Array.from({ length: 8 }, (_, i) => fiche(`p${i}`, "69", "Lyon")),
];
const CARTES = {
  vitrine: (f: FichePublique[], mini: boolean) => (
    <CarteFranceUnique usage="collaborateurs" fiches={f} miniFiches={mini} />
  ),
  hub: (f: FichePublique[], mini: boolean) => (
    <CarteHub fiches={f} miniFiches={mini} jsonLd={false} />
  ),
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("écran tactile : les points s'affichent toujours", () => {
  /** Les sélecteurs que la feuille éteint (`display:none`) quand il n'y a pas de survol. */
  const eteints = (css: string): string[] => {
    const debut = css.indexOf("@media (hover:none)") + css.indexOf("@media (hover: none)") + 1;
    const bloc = css.slice(debut, css.indexOf("\n}", debut)).replace(/\/\*[\s\S]*?\*\//g, "");
    return [...bloc.matchAll(/([^{}]+)\{\s*display:\s*none/g)].flatMap((m) =>
      m[1]!.split(",").map((s) => s.trim()),
    );
  };

  it.each([
    ["vitrine", CSS_CARTE_PERSONNES],
    ["hub", CSS_HUB],
  ])("%s : le lien ne s'efface que si la petite fiche existe", (_, css) => {
    const s = eteints(css);
    expect(s.length).toBeGreaterThan(0);
    for (const x of s) expect(x).toContain("[data-fiche]");
  });

  it("vitrine : la zone de toucher d'un point fait 44 px, plus grande que la marque visible", () => {
    const zone =
      CSS_CARTE_PERSONNES.match(/\.cpers \.dot,\.cpers \.siege-dot\{([^}]*)\}/)?.[1] ?? "";
    for (const r of ["position:absolute", "width:44px", "height:44px", "left:-22px", "top:-22px"])
      expect(zone).toContain(r);
    expect(CSS_CARTE_PERSONNES).toContain("--sz:26px");
  });

  it.each(["vitrine", "hub"] as const)("%s, réglage éteint : aucun point masquable", (c) => {
    const { container } = render(CARTES[c](EQUIPE, false));
    expect(container.querySelectorAll("[data-fiche]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-point] > a.souris svg")).toHaveLength(EQUIPE.length);
    expect(container.querySelector("[data-siege] > a.souris svg")).not.toBeNull();
    expect(container.querySelector(".pt > a.souris .plus")?.textContent).toBe("+8");
  });

  it.each(["vitrine", "hub"] as const)("%s, réglage allumé : bouton tactile et fiche", (c) => {
    const { container } = render(CARTES[c](EQUIPE, true));
    for (const p of container.querySelectorAll("[data-point], [data-siege]")) {
      expect(p.hasAttribute("data-fiche")).toBe(true);
      expect(p.querySelector(":scope > label.tact svg")).not.toBeNull();
      expect(p.querySelector(":scope > .fiche")).not.toBeNull();
    }
    // Le « +N » n'a pas de fiche : son lien reste affiché.
    expect(container.querySelector(".plus")!.closest(".pt")!.hasAttribute("data-fiche")).toBe(
      false,
    );
  });
});

describe("écran tactile étroit : la petite fiche passe en feuille au bas de l'écran", () => {
  it("s'ouvre au premier appui, se ferme par son bouton, et le point se libère", () => {
    Object.defineProperty(window, "matchMedia", {
      value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
      configurable: true,
    });
    const montrer = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "showPopover", {
      value: montrer,
      configurable: true,
    });
    const { container } = render(
      <div data-cadre-carte="">
        <div data-calque="">
          <div className="pt dn d" data-point="ana" data-fiche="">
            <input type="radio" className="tact-r" />
            <div className="fiche">Ana</div>
          </div>
          <div data-pastilles="" />
        </div>
        <ZoomCarte points={[{ id: "ana", x: 100, y: 300, lieu: "Brest" }]} />
      </div>,
    );
    const radio = container.querySelector<HTMLInputElement>(".tact-r")!;
    const f = container.querySelector<HTMLElement>(".fiche")!;
    fireEvent.click(radio);
    expect(montrer).toHaveBeenCalledTimes(1);
    expect(f.getAttribute("popover")).toBe("auto");
    fireEvent.click(f.querySelector('[aria-label="Fermer la fiche"]')!);
    expect(f.hasAttribute("popover")).toBe(false);
    expect(f.querySelector("button")).toBeNull();
    expect(radio.checked).toBe(false);
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  });
});

describe("le siège n'est jamais recouvert", () => {
  const SIEGE_PX = { x: 200, y: 200 };
  const distance = (d: { x: number; y: number }, e: { x: number; y: number }) =>
    Math.hypot(d.x + e.x - SIEGE_PX.x, d.y + e.y - SIEGE_PX.y);

  it.each(["vitrine", "hub"] as const)(
    "%s : une personne à la ville du siège est décalée dès le rendu du serveur",
    (c) => {
      const { container } = render(
        CARTES[c]([SUR_PLACE("ana"), fiche("bob", "29", "Brest")], false),
      );
      const dx = (slug: string) =>
        container
          .querySelector<HTMLElement>(`[data-point="${slug}"]`)!
          .style.getPropertyValue("--dx");
      expect(parseFloat(dx("ana"))).toBe(RAYON_MARQUE_PX + RAYON_SIEGE_PX);
      expect(dx("bob")).toBe("");
      expect(
        container.querySelector<HTMLElement>("[data-siege]")!.style.getPropertyValue("--dx"),
      ).toBe("");
    },
  );

  it("plusieurs personnes à la ville du siège : la couronne entière et son nom se décalent", () => {
    const { container } = render(CARTES.vitrine([SUR_PLACE("ana"), SUR_PLACE("bob")], false));
    const recul = `${diametreCouronne(2) / 2 + RAYON_SIEGE_PX}px`;
    const s = positionSiege()!;
    const amas = container.querySelector<HTMLElement>("[data-amas]")!;
    expect(
      Math.hypot(Number(amas.dataset["x"]) - s.x, Number(amas.dataset["y"]) - s.y),
    ).toBeLessThan(12);
    for (const el of amas.children)
      expect((el as HTMLElement).style.getPropertyValue("--dx")).toBe(recul);
  });

  it("téléphone : personne, « +N » et couronne voisins sortent de la zone à toucher du siège (44 px)", () => {
    const disques = [
      { x: 200, y: 200, r: 13 },
      { x: 181, y: 184, r: 19 },
      { x: 194, y: 258, r: 42 },
      { x: 234, y: 241, r: 13 },
      { x: 20, y: 20, r: 13 },
    ];
    const e = ecarter(disques, SIEGE_PX);
    disques.forEach((d, i) =>
      expect(distance(d, e[i]!)).toBeGreaterThanOrEqual(d.r + RAYON_SIEGE_PX - 2),
    );
    // Ce que rien ne gêne garde sa vraie place ; personne ne part loin.
    expect(e[4]).toEqual({ x: 0, y: 0 });
    for (const d of e) expect(Math.hypot(d.x, d.y)).toBeLessThan(45);
  });

  it("carte sans personne : le siège est dessiné et nommé, une seule fois, sans compter comme une ville", () => {
    const { container } = render(<CarteFranceUnique usage="reference" />);
    const noms = [...container.querySelectorAll("[data-toujours]")].map((e) => e.textContent);
    expect(noms).toHaveLength(1);
    expect(noms[0]).toMatch(new RegExp(`^${SIEGE.libelle}`));
    const s = positionSiege()!;
    const nom = container.querySelector<HTMLElement>("[data-toujours]")!.parentElement!;
    expect(parseFloat(nom.style.left)).toBeCloseTo(s.x / 10, 0);
  });

  it("deux dessins qui se recouvrent se séparent, siège ou non", () => {
    const [a, b] = ecarter(
      [
        { x: 100, y: 100, r: 20 },
        { x: 110, y: 100, r: 20 },
      ],
      null,
    );
    expect(110 + b!.x - (100 + a!.x)).toBeGreaterThanOrEqual(39);
  });
});

describe("bouton « + » : jamais sur une zone vide", () => {
  it("la zone la plus fournie, sinon la plus proche du siège, sinon le siège", () => {
    const siege = { x: 700, y: 600 };
    const groupe = [
      { x: 500, y: 200 },
      { x: 520, y: 200 },
      { x: 510, y: 230 },
    ];
    expect(foyer([...groupe, { x: 700, y: 610 }], siege)).toEqual({ x: 510, y: 210 });
    expect(
      foyer(
        [
          { x: 100, y: 100 },
          { x: 690, y: 600 },
        ],
        siege,
      ),
    ).toEqual({ x: 690, y: 600 });
    expect(foyer([], siege)).toEqual(siege);
    expect(foyer([], null)).toBeNull();
  });
});

describe("la carte garde ses couleurs et ses tailles", () => {
  it("la feuille de /fr/journee-ia ne vise plus l'intérieur de la carte", () => {
    const css = readFileSync(resolve(process.cwd(), "public/refonte/pages/journee-ia.css"), "utf8");
    expect(css).toContain(".carte-j{");
    expect(css).not.toMatch(/\.carte-j\s+[.>*a-z]/);
  });

  it("noms en 12 px et texte crème sur mocha, plus fort qu'une feuille de page", () => {
    expect(CSS_SCENE).toContain(".cfu-scene .cfu-calque.cfu-calque .vl{font:800 .75rem/1.1");
    expect(CSS_SCENE).toMatch(
      /\.cfu\.cfu\[data-fond="panneau"\]\{background:var\(--cfu-fond\);[^}]*color:var\(--color-mocha-fg\)\}/,
    );
  });
});
