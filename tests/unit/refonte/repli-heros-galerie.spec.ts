/**
 * IMAGES-173 : la police de repli du héros de la galerie doit occuper la largeur de « Manrope 2027 », sinon le titre
 * change de nombre de lignes quand elle arrive (CLS). Sans navigateur : chasses mesurées de `chasses-polices.json`
 * contre les `size-adjust` de la feuille. Le nombre de lignes lui-même ne se vérifie qu'au navigateur.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import mesures from "@/lib/galerie/chasses-polices.json";
import { CorpsGalerie2027 } from "@/app/[locale]/galerie/_v2027/Corps";
import { buildHubH1, THEMES_DE_LA_MISE_EN_PLACE } from "@/app/[locale]/galerie/filtres";
import { REGIONS_AVEC_VILLES } from "@/lib/galerie/villes-par-region";
import { MODULES } from "@/server/image-bank/taxonomy";

const lire = (chemin: string) => readFileSync(resolve(process.cwd(), chemin), "utf8");

const FACES = [
  ...lire("public/refonte/pages/galerie-repli.css").matchAll(/@font-face \{([^}]*)\}/g),
].map(([, bloc = ""]) => ({
  graisse: /font-weight: ([^;]+);/.exec(bloc)?.[1],
  chasse: Number(/size-adjust: ([\d.]+)%/.exec(bloc)?.[1]) / 100,
  plages: (/unicode-range:([^;]+);/.exec(bloc)?.[1] ?? "").split(",").map((p) => {
    const [a = "", b] = p.trim().slice(2).split("-");
    return [parseInt(a, 16), parseInt(b ?? a, 16)] as const;
  }),
}));

const chasseDuRepli = (signe: string, graisse: string) => {
  const code = signe.codePointAt(0)!;
  return FACES.find(
    (f) => f.graisse === graisse && f.plages.some(([a, b]) => code >= a && code <= b),
  )?.chasse;
};

const VUES = [
  ...MODULES.map((module) => ({ module })),
  ...THEMES_DE_LA_MISE_EN_PLACE.map((theme) => ({ module: "implementations", theme })),
  ...REGIONS_AVEC_VILLES.map((region) => ({ module: "ville", region })),
];

describe("police de repli du héros de la galerie", () => {
  const manrope: Record<string, number> = mesures.faces.manrope800.chasses;
  const arial: Record<string, number> = mesures.faces.repliGras.chasses;

  it.each(VUES.map((v) => buildHubH1(v, 1, "fr")))("même largeur que Manrope : %s", (titre) => {
    let vraie = 0;
    let repli = 0;
    for (const signe of titre) {
      const chasse = chasseDuRepli(signe, "800");
      expect(chasse, `signe « ${signe} » absent de galerie-repli.css`).toBeDefined();
      vraie += manrope[signe]!;
      repli += arial[signe]! * chasse!;
    }
    expect(Math.abs(repli / vraie - 1)).toBeLessThan(0.02);
  });

  it("les trois graisses du héros ont une espace à la largeur de Manrope (72 % de celle d'Arial)", () => {
    for (const graisse of ["400 500", "600 700", "800"])
      for (const espace of [" ", "\u00a0"])
        expect(chasseDuRepli(espace, graisse)).toBeCloseTo(0.72, 1);
  });

  it("au téléphone, le fil d'Ariane reste sur une ligne et le dernier élément finit par une ellipse", () => {
    const css = lire("public/refonte/pages/galerie-repli.css");
    const media = /@media \(max-width: 767px\) \{\n([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    const fil = '.p27[data-page="galerie"] .ac-hero .p27-fil';
    const regle = (selecteur: string) =>
      media.split(`${fil} ${selecteur} {`)[1]?.split("}")[0] ?? "";
    expect(regle("ol")).toContain("flex-wrap: nowrap;");
    expect(regle("li")).toContain("white-space: nowrap;");
    for (const declaration of ["min-width: 0;", "overflow: hidden;", "text-overflow: ellipsis;"])
      expect(regle("li:last-child")).toContain(declaration);
  });

  it("le corps charge la feuille et garde « : » avec le mot d'avant (titre et « En bref »)", () => {
    const html = renderToStaticMarkup(
      createElement(CorpsGalerie2027, {
        h1: "Stocks : les images",
        bref: "Trois choses : voir, choisir, citer.",
        nbImages: 0,
        fil: [{ nom: "Accueil", href: "/" }],
        rubriques: [],
        images: [],
        faq: null,
        offres: [],
        graphe: [],
      }),
    ).replace(/&nbsp;/g, "\u00a0");
    expect(html).toContain("galerie-repli.css");
    expect(html).toContain("Stocks\u00a0: les images");
    expect(html).toContain("Trois choses\u00a0: voir");
  });
});
