// « BarresMois » : les barres d'un mois, extraites de la page Statistiques pour servir
// aussi au mini-graphique de l'accueil. Rendu SERVEUR, sans navigateur. Le composant ne
// calcule rien : le maximum vient de l'appelant. Aucun classement, aucune mise en regard.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { MoisStats } from "@/features/apporteurs-reseau/stats-espace";

import { BarresMois } from "./BarresMois";

const MOIS: MoisStats[] = [
  { cle: "2026-09", libelle: "sept.", verseCents: 0, declarees: 0 },
  { cle: "2026-10", libelle: "oct.", verseCents: 25_000, declarees: 1 },
  { cle: "2026-11", libelle: "nov.", verseCents: 50_000, declarees: 3 },
];

type Props = Parameters<typeof BarresMois>[0];

const rendre = (p: Partial<Props> = {}): string =>
  renderToStaticMarkup(
    <BarresMois mois={MOIS} valeur="verseCents" max={50_000} couleur="bg-terracotta" {...p} />,
  );

/** Le texte lu : les balises retirées (les attributs avec), les espaces normalisés. */
const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

/** Le document jsdom, pour interroger les barres. */
const analyser = (html: string): Document => {
  document.body.innerHTML = html;
  return document;
};

/** Les barres dessinées : un <div> par mois dans la liste, hors tableau caché. */
const barres = (doc: Document): HTMLElement[] =>
  [...doc.querySelectorAll("ol > li > div")] as HTMLElement[];

/** Les mots bannis de l'espace : rien qui classe, compare ou mette en regard. */
const INTERDITS = ["moyenne", "classement", "rang", "comparaison", "objectif", "meilleur"];

describe("barres", () => {
  it("une barre par mois, avec le libellé du mois", () => {
    const html = rendre();
    expect(barres(analyser(html))).toHaveLength(MOIS.length);
    const t = texte(html);
    for (const m of MOIS) expect(t).toContain(m.libelle);
  });

  it("la hauteur suit le maximum reçu, jamais un maximum recalculé", () => {
    // Le premier mois est à zéro : il porte le trait fin, donc pas de hauteur du tout.
    const hauteurs = barres(analyser(rendre())).map((b) => b.style.height);
    expect(hauteurs).toEqual(["", "50%", "100%"]);

    // Un maximum plus grand que toutes les valeurs : la plus haute barre ne fait pas 100 %.
    const avecMarge = barres(analyser(rendre({ max: 100_000 }))).map((b) => b.style.height);
    expect(avecMarge).toEqual(["", "25%", "50%"]);
  });

  it("un mois à zéro : un trait fin, jamais « 0 € »", () => {
    const html = rendre();
    const premiere = barres(analyser(html))[0];
    expect(premiere?.className).toContain("bg-border");
    expect(premiere?.className).toContain("h-1");
    expect(premiere?.getAttribute("style")).toBeNull();

    const t = texte(html);
    expect(t).toContain("—");
    expect(t).not.toMatch(/(?<!\d)0,00 €|\b0 €/);
  });

  it("maximum nul : aucune division par zéro, aucune barre fantôme", () => {
    const html = rendre({ max: 0 });
    expect(html).not.toContain("NaN");
    // Aucune barre ne dépasse : la hauteur reste à zéro, jamais « NaN % ».
    expect(barres(analyser(html)).map((b) => b.style.height)).toEqual(["", "0%", "0%"]);
  });

  it("les montants se lisent en euros, format français", () => {
    const t = texte(rendre());
    expect(t).toContain("250,00 €");
    expect(t).toContain("500,00 €");
    expect(t).toContain("Montant versé");
  });

  it("valeur « declarees » : des nombres, au singulier et au pluriel, sans euro", () => {
    const html = rendre({ valeur: "declarees", max: 3, couleur: "bg-sage" });
    const t = texte(html);
    expect(t).toContain("1 déclarée");
    expect(t).toContain("3 déclarées");
    expect(t).toContain("Entreprises déclarées");
    expect(t).not.toContain("€");
  });

  it("la couleur reçue est la seule couleur des barres", () => {
    const avecSage = barres(analyser(rendre({ couleur: "bg-sage" })));
    // Les barres pleines (celles qui ont une hauteur) : la couleur vient de l'appelant.
    const pleines = avecSage.filter((b) => b.getAttribute("style") !== null);
    expect(pleines).toHaveLength(2);
    for (const b of pleines) expect(b.className).toContain("bg-sage");
    expect(avecSage.some((b) => b.className.includes("bg-terracotta"))).toBe(false);
  });
});

describe("lecteurs d'écran", () => {
  it("chaque mois porte son texte, dans la barre et dans le tableau équivalent", () => {
    const doc = analyser(rendre());
    const lignes = [...doc.querySelectorAll("table tbody tr")];
    expect(lignes).toHaveLength(MOIS.length);
    expect(lignes.map((tr) => tr.querySelector("th")?.textContent)).toEqual([
      "sept.",
      "oct.",
      "nov.",
    ]);
    expect(lignes[2]?.querySelector("td")?.textContent).toBe("500,00 €");
    expect(doc.querySelector("table caption")?.textContent).toBe("Commissions versées par mois");

    const caches = [...doc.querySelectorAll("ol .sr-only")].map((s) => s.textContent);
    expect(caches).toEqual(["sept. : —", "oct. : 250,00 €", "nov. : 500,00 €"]);
  });

  it("les barres sont décoratives : le chiffre est dans le texte, pas dans la couleur", () => {
    for (const b of barres(analyser(rendre()))) {
      expect(b.getAttribute("aria-hidden")).toBe("true");
    }
  });
});

describe("ni classement ni comparaison", () => {
  it("aucun pourcentage, aucun mot de mise en regard", () => {
    const t = texte(rendre({ valeur: "declarees", max: 3 })).toLowerCase();
    expect(t).not.toContain("%");
    for (const mot of INTERDITS) expect(t).not.toContain(mot);
  });

  it("composant serveur : aucun « use client »", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("src/app/apporteur/dossier/[id]/[jeton]/BarresMois.tsx", "utf8");
    expect(source).not.toMatch(/["']use client["']/);
  });
});
