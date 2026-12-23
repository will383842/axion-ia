import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";
import { HAUTEUR_CARTE, LARGEUR_CARTE, projeter } from "@/lib/equipe";
import { getRegion } from "@/content/regions";

import { CSS_HUB } from "../hub-maquette-css";
import { CarteHub, zoneAvecOutreMer } from "../CarteHub";
import { preparerCarte } from "../../carte-donnees";
import { COLLECTIVITES_OUTRE_MER, TERRITOIRES_DROM } from "../../outre-mer-donnees";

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

const css = readFileSync(
  join(process.cwd(), "src/components/equipe/hub-maquette/hub-maquette.css"),
  "utf8",
);

const liensListe = (c: HTMLElement) => c.querySelectorAll(".liste a").length;

describe("CarteHub G10 : carte premium et outre-mer", () => {
  it("0 point : rien n'est rendu", () => {
    const { container } = render(<CarteHub fiches={[]} jsonLd={false} />);
    expect(container.innerHTML).toBe("");
  });

  it("1 point : carte, un point, une liste d'un lien", () => {
    const { container } = render(<CarteHub fiches={[fiche("alice", "38")]} jsonLd={false} />);
    expect(container.querySelectorAll(".carte .pt a.dot")).toHaveLength(1);
    expect(liensListe(container)).toBe(1);
  });

  it("plusieurs points : la liste texte compte autant de liens que de points", () => {
    const fiches = [fiche("alice", "38"), fiche("bruno", "69"), fiche("chloe", "974")];
    const { container } = render(<CarteHub fiches={fiches} jsonLd={false} />);
    expect(liensListe(container)).toBe(fiches.length);
    expect(container.querySelectorAll("a.dot.souris")).toHaveLength(fiches.length);
  });

  it("les cinq DROM sont toujours visibles, avec un lien vers la page de leur région", () => {
    const { container } = render(<CarteHub fiches={[fiche("alice", "38")]} jsonLd={false} />);
    const tuiles = [...container.querySelectorAll(".om .reu")];
    expect(tuiles.map((t) => t.getAttribute("data-code"))).toEqual([
      "971",
      "972",
      "973",
      "974",
      "976",
    ]);
    for (const t of tuiles) {
      expect(t.querySelector("svg path")?.getAttribute("d")).toMatch(/^M/);
      expect(t.querySelector("a.nom")?.getAttribute("href")).toMatch(
        /^\/fr\/implantations\/[a-z-]+$/,
      );
    }
    expect(container.querySelector(".om-col")?.textContent).toContain("Polynésie française");
  });

  it("chaque DROM pointe une vraie région, et les points d'outre-mer 971 à 976 sortent de la source", () => {
    for (const t of TERRITOIRES_DROM) expect(getRegion(t.region)?.departements).toContain(t.code);
    const fiches = ["971", "972", "973", "974", "976"].map((d) => fiche(`p${d}`, d));
    const d = preparerCarte(fiches);
    expect(d.total).toBe(5);
    expect(d.amas.map((a) => a.outreMer).sort()).toEqual(["971", "972", "973", "974", "976"]);
    const { container } = render(<CarteHub fiches={fiches} jsonLd={false} />);
    for (const code of ["971", "972", "973", "974", "976"]) {
      expect(container.querySelectorAll(`.om .reu[data-code="${code}"] a.dot`)).toHaveLength(1);
    }
    expect(liensListe(container)).toBe(5);
  });

  it("les collectivités sont des liens, 986 avant 987, et un collaborateur en 975 est compté et listé", () => {
    expect(COLLECTIVITES_OUTRE_MER.map((c) => c.code)).toEqual([
      "975",
      "977",
      "978",
      "986",
      "987",
      "988",
    ]);
    const d = preparerCarte([fiche("z", "975"), fiche("y", "988")]);
    expect(d.total).toBe(2);
    expect(d.regions.flatMap((r) => r.villes.flatMap((v) => v.personnes)).length).toBe(2);
    const { container } = render(
      <CarteHub fiches={[fiche("alice", "38"), fiche("z", "975")]} jsonLd={false} />,
    );
    const liens = [...container.querySelectorAll(".om-col a:not(.dot)")];
    expect(liens).toHaveLength(COLLECTIVITES_OUTRE_MER.length);
    for (const l of liens) expect(l.getAttribute("href")).toBe("/fr/implantations");
    expect(container.querySelectorAll('.om-c[data-code="975"] a.dot')).toHaveLength(1);
    expect(liensListe(container)).toBe(2);
  });

  it("la Corse tombe sur la carte, à l'est du continent et au sud", () => {
    const aj = projeter(41.9228, 8.7058);
    const ba = projeter(42.6861, 9.424);
    expect(aj && ba).toBeTruthy();
    for (const p of [aj, ba]) {
      expect(p!.x).toBeGreaterThan(LARGEUR_CARTE * 0.85);
      expect(p!.y).toBeGreaterThan(HAUTEUR_CARTE * 0.7);
      expect(p!.y).toBeLessThan(HAUTEUR_CARTE);
    }
    expect(aj!.y).toBeGreaterThan(ba!.y);
    const d = preparerCarte([fiche("a", "2A"), fiche("b", "2B")]);
    expect(d.amas.every((a) => a.outreMer === null)).toBe(true);
  });

  it("zone : encarts sur la France entière et l'outre-mer, pas sur une zone métropolitaine", () => {
    expect(zoneAvecOutreMer()).toBe(true);
    expect(zoneAvecOutreMer({ region: "corse" })).toBe(false);
    expect(zoneAvecOutreMer({ departement: "38" })).toBe(false);
    expect(zoneAvecOutreMer({ region: "la-reunion" })).toBe(true);
    expect(zoneAvecOutreMer({ departement: "976" })).toBe(true);
    const { container } = render(
      <CarteHub fiches={[fiche("alice", "38")]} filtre={{ departement: "38" }} jsonLd={false} />,
    );
    expect(container.querySelector(".om")).toBeNull();
  });

  it("vignette : encarts présents, sans liste de collectivités ni légende", () => {
    const { container } = render(
      <CarteHub fiches={[fiche("alice", "38")]} taille="vignette" jsonLd={false} />,
    );
    expect(container.querySelectorAll(".om .reu")).toHaveLength(5);
    expect(container.querySelector(".om-col")).toBeNull();
    expect(container.querySelector(".leg")).toBeNull();
  });

  it("vignette + 975 : le point de la collectivité est rendu, autant de points que de liens de liste", () => {
    const { container } = render(
      <CarteHub
        fiches={[fiche("alice", "38"), fiche("z", "975")]}
        taille="vignette"
        jsonLd={false}
      />,
    );
    expect(container.querySelectorAll('.om-c[data-code="975"] a.dot')).toHaveLength(1);
    expect(container.querySelectorAll("a.dot")).toHaveLength(liensListe(container));
    expect(container.querySelector(".om-col a:not(.dot)")).toBeNull();
  });

  it("focus clavier : sur le fond sombre de la carte, le contour du point est clair (jeton ivoire), pas ink", () => {
    const regles = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
      (m) => [m[1]!.trim(), m[2]!] as const,
    );
    const propre = regles.filter(([sel]) => /\.carte-sec\s+\.dot:focus-visible$/.test(sel));
    expect(propre).toHaveLength(1);
    expect(propre[0]![1]).toMatch(/outline-color:\s*var\(--ivory\)/);
    // la variable du jeton clair existe bien dans la feuille
    expect(css).toMatch(/--ivory:\s*var\(--color-mocha-fg\)/);
    // contraste réel : ivoire (--color-mocha-fg) sur le fond ink (--color-ink), seuil WCAG 1.4.11 : 3:1
    const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const hex = (nom: string) =>
      globals.match(new RegExp(`--color-${nom}:\\s*#([0-9a-fA-F]{6})`))![1]!;
    const lum = (h: string) => {
      const [r, g, b] = [0, 2, 4].map((i) => {
        const c = parseInt(h.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const [l1, l2] = [lum(hex("mocha-fg")), lum(hex("ink"))];
    expect((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toBeGreaterThanOrEqual(3);
  });

  it("une seule feuille part au client : le .ts, jamais le .css", () => {
    const hub = readFileSync(
      join(process.cwd(), "src/components/equipe/hub-maquette/HubShell.tsx"),
      "utf8",
    );
    expect(hub).toMatch(/from "\.\/hub-maquette-css"/);
    expect(hub).not.toMatch(/hub-maquette\.css/);
  });

  it("mobile 390 px : grille fluide sans largeur fixe, repli à 2 colonnes sous 480 px, 5 colonnes dès 600 px", () => {
    const { container } = render(<CarteHub fiches={[fiche("alice", "38")]} jsonLd={false} />);
    const g = container.querySelector("ul.om-g")!;
    expect(g.children).toHaveLength(5);
    for (const feuille of [css, CSS_HUB]) {
      const base = feuille.match(/\.hubm \.om-g \{([^}]*)\}/)![1]!;
      expect(base).toMatch(
        /grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(([\d.]+)rem,\s*1fr\)\)/,
      );
      const min = Number(base.match(/minmax\(([\d.]+)rem/)![1]);
      expect(min * 16).toBeLessThanOrEqual(390 / 2); // au moins 2 colonnes tiennent à 390 px
      expect(base).not.toMatch(/\d+px\s+\d+px/); // pas de colonnes en pixels fixes
      expect(feuille).toMatch(
        /@media \(max-width: 479px\) \{\s*\.hubm \.om-g \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/,
      );
      expect(feuille).toMatch(
        /@media \(min-width: 600px\) \{\s*\.hubm \.om-g \{\s*grid-template-columns: repeat\(5/,
      );
    }
  });

  it("points des collectivités (om-col-pts) : règle explicite, alignement et retour à la ligne", () => {
    for (const feuille of [css, CSS_HUB]) {
      const r = feuille.match(/\.hubm \.om-col-pts \{([^}]*)\}/)![1]!;
      expect(r).toMatch(/flex-wrap:\s*wrap/);
      expect(r).toMatch(/text-align:\s*center/);
      expect(r).toMatch(/overflow-wrap:\s*anywhere/);
    }
  });

  it("accessibilité de base : carte décorative masquée, points nommés, titre de section relié", () => {
    const { container } = render(
      <CarteHub fiches={[fiche("alice", "38"), fiche("bruno", "974")]} jsonLd={false} />,
    );
    expect(container.querySelector(".carte [data-calque] > svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    for (const a of container.querySelectorAll("a.dot.souris")) {
      expect(a.getAttribute("aria-label") ?? "").not.toBe("");
    }
    const om = container.querySelector(".om")!;
    const titre = container.querySelector(`#${om.getAttribute("aria-labelledby")}`);
    expect(titre?.textContent).toBe("Outre-mer");
    for (const s of container.querySelectorAll(".om svg")) {
      expect(s.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("structure : le bloc outre-mer est une liste de cinq éléments alignés", () => {
    const { container } = render(<CarteHub fiches={[fiche("alice", "38")]} jsonLd={false} />);
    const squelette = [...container.querySelectorAll(".om > *, .om-g > li")].map(
      (n) => `${n.tagName.toLowerCase()}.${n.className}`,
    );
    expect(squelette).toEqual([
      "h3.om-t",
      "ul.om-g",
      "li.reu",
      "li.reu",
      "li.reu",
      "li.reu",
      "li.reu",
      "p.om-col",
    ]);
  });

  it("forme en plus de la couleur : chaque point porte une marque de rôle et un nom accessible", () => {
    const f = [{ ...fiche("alice", "38"), categorie: "apporteur" as const }];
    const { container } = render(<CarteHub fiches={f} jsonLd={false} />);
    const point = container.querySelector("a.dot.souris")!;
    expect(point.className).toMatch(/c-/);
    // La marque de rôle est dessinée dans le SVG lui-même (aucun sprite requis sur la page).
    expect(point.querySelector("svg.mk path, svg.mk rect, svg.mk circle")).not.toBeNull();
    expect(point.getAttribute("aria-label")).toContain("Alice");
  });

  it("clavier : points et liens sont des ancres focalisables, jamais en tabindex négatif", () => {
    const { container } = render(
      <CarteHub fiches={[fiche("alice", "38"), fiche("bruno", "974")]} jsonLd={false} />,
    );
    const cibles = container.querySelectorAll("a.dot.souris, .om a.nom, .om-col a, .liste a");
    expect(cibles.length).toBeGreaterThan(5);
    for (const c of cibles) {
      expect(c.getAttribute("href")).toBeTruthy();
      expect(c.getAttribute("tabindex")).not.toBe("-1");
    }
  });

  it("mini-fiche : présente et reliée au point quand elle est activée, absente sinon", () => {
    const avec = render(
      <CarteHub fiches={[fiche("alice", "38")]} miniFiches jsonLd={false} />,
    ).container;
    const point = avec.querySelector("a.dot.souris")!;
    const fiche_ = avec.querySelector(`#${point.getAttribute("aria-describedby")}`);
    expect(fiche_?.className).toContain("fiche");
    expect(fiche_?.querySelector("a.voir")?.getAttribute("href")).toBe("/fr/equipe/alice");
    const sans = render(
      <CarteHub fiches={[fiche("alice", "38")]} miniFiches={false} jsonLd={false} />,
    ).container;
    expect(sans.querySelector(".fiche")).toBeNull();
    expect(sans.querySelector("a.dot.souris")?.hasAttribute("aria-describedby")).toBe(false);
  });

  it("comportement : la tuile d'un DROM porte « avec » seulement s'il a des collaborateurs, et le fond n'est tracé qu'une fois", () => {
    const { container } = render(
      <CarteHub fiches={[fiche("alice", "38"), fiche("bruno", "974")]} jsonLd={false} />,
    );
    const classes = (code: string) =>
      container.querySelector(`.om .reu[data-code="${code}"]`)!.className.split(" ");
    expect(classes("974")).toEqual(["reu", "avec"]);
    expect(classes("971")).toEqual(["reu"]);
    // Un seul dessin de fond (celui de la carte unique : contour + trame de la même silhouette).
    // (le contour et sa découpe pour la trame : deux tracés de la même silhouette, dans le calque de la scène).
    expect(container.querySelectorAll(".carte [data-calque] > svg")).toHaveLength(1);
    expect(container.querySelectorAll(".carte [data-calque] > svg path")).toHaveLength(2);
  });
});
