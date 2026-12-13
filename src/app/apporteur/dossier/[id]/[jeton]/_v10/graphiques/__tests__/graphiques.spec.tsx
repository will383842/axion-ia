// Les 7 composants graphiques V10 (DS-9) : rendu SERVEUR, sans navigateur ni JavaScript.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AireMois } from "../AireMois";
import { Anneau } from "../Anneau";
import { BarresArrondies } from "../BarresArrondies";
import { Entonnoir } from "../Entonnoir";
import { Jalons } from "../Jalons";
import { Sparkline } from "../Sparkline";
import { TableauEquivalent } from "../TableauEquivalent";

const MOIS = ["juin", "juil.", "août", "sept.", "oct.", "nov."].map((libelle, i) => ({
  cle: `m-${i}`,
  libelle,
  lettre: libelle.charAt(0).toUpperCase(),
  valeur: [0, 500, 500, 1500, 0, 2000][i]!,
  texte: [0, 500, 500, 1500, 0, 2000][i] ? `${[0, 500, 500, 1500, 0, 2000][i]} €` : "—",
}));
const AVANT = [null, 100, 300, 300, 800, 900].map((v) =>
  v === null ? null : { valeur: v, texte: `${v} €` },
);

const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
const doc = (html: string): Document => {
  document.body.innerHTML = html;
  return document;
};

const TOUS: Record<string, string> = {
  aire: renderToStaticMarkup(
    <AireMois
      id="a"
      titre="Commissions"
      mois={MOIS}
      precedent={AVANT}
      libelleAvant="Les mois d'avant"
    />,
  ),
  barres: renderToStaticMarkup(<BarresArrondies id="b" titre="Déclarées" mois={MOIS} />),
  anneau: renderToStaticMarkup(
    <Anneau
      id="n"
      titre="Répartition"
      centre="12"
      centreLibelle="entreprises"
      segments={[
        { libelle: "Signées", valeur: 7, texte: "7", couleur: 1 },
        { libelle: "En cours", valeur: 5, texte: "5", couleur: 3 },
      ]}
    />,
  ),
  entonnoir: renderToStaticMarkup(
    <Entonnoir
      id="e"
      titre="Du contact à la Journée"
      etapes={[
        { libelle: "Déclarées", valeur: 12, texte: "12" },
        { libelle: "Rendez-vous", valeur: 6, texte: "6" },
        { libelle: "Signées", valeur: 3, texte: "3" },
      ]}
    />,
  ),
  sparkline: renderToStaticMarkup(<Sparkline id="s" valeurs={[0, 1, 3, 3, 8]} />),
  jalons: renderToStaticMarkup(
    <Jalons
      titre="Vos étapes"
      jalons={[
        { date: "12 novembre", libelle: "Première entreprise déclarée" },
        { date: "3 novembre", libelle: "Contrat signé" },
      ]}
    />,
  ),
  tableau: renderToStaticMarkup(
    <TableauEquivalent
      titre="Commissions"
      colonne="Montant"
      lignes={MOIS.map((m) => ({ libelle: m.libelle, texte: m.texte }))}
    />,
  ),
};

describe("AireMois", () => {
  it("a un point focalisable par valeur, avec info-bulle et <title>", () => {
    const d = doc(TOUS.aire!);
    expect(d.querySelectorAll('[tabindex="0"]').length).toBe(MOIS.length);
    expect(d.querySelectorAll("svg title").length).toBeGreaterThanOrEqual(MOIS.length);
    expect(d.querySelectorAll("[role='tooltip']").length).toBe(MOIS.length);
  });
  it("trace les mois d'avant en pointillé et le dit dans l'info-bulle", () => {
    expect(TOUS.aire).toContain("stroke-dasharray");
    expect(texte(TOUS.aire!)).toContain("Les mois d'avant : 100 €");
  });
  it("dessine un dégradé brique vers transparent, tiré de --color-chart-1", () => {
    expect(TOUS.aire).toContain("linearGradient");
    expect(TOUS.aire).toContain("var(--color-chart-1)");
    expect(TOUS.aire).toMatch(/stop-opacity="0"/);
  });
  it("ne dessine rien hors du cadre pour une série à zéros", () => {
    const zeros = MOIS.map((m) => ({ ...m, valeur: 0, texte: "—" }));
    const html = renderToStaticMarkup(<AireMois id="z" titre="Aucun" mois={zeros} />);
    for (const m of html.matchAll(/cy="(-?[\d.]+)"/g)) {
      expect(Number(m[1])).toBeLessThanOrEqual(200 - 34 - 8 + 0.01);
      expect(Number(m[1])).toBeGreaterThan(0);
    }
  });
  it("donne les lettres de mois sous 640 px et les noms au-dessus", () => {
    expect(TOUS.aire).toMatch(/class="[^"]*sm:hidden[^"]*"/);
    expect(TOUS.aire).toMatch(/class="[^"]*max-sm:hidden[^"]*"/);
  });
});

describe("BarresArrondies", () => {
  it("a un point focalisable par valeur et une barre arrondie par valeur non nulle", () => {
    const d = doc(TOUS.barres!);
    expect(d.querySelectorAll('[tabindex="0"]').length).toBe(MOIS.length);
    expect(d.querySelectorAll("path[data-barre]").length).toBe(
      MOIS.filter((m) => m.valeur > 0).length,
    );
  });
});

describe("Anneau", () => {
  it("met le total au centre et une légende en liste", () => {
    const d = doc(TOUS.anneau!);
    expect(d.querySelector("[data-centre]")?.textContent).toContain("12");
    expect(d.querySelectorAll("ul li").length).toBe(2);
    expect(d.querySelectorAll("circle[data-segment]").length).toBe(2);
  });
});

describe("Entonnoir", () => {
  it("colle la valeur et le libellé à chaque forme", () => {
    const d = doc(TOUS.entonnoir!);
    expect(d.querySelectorAll("path[data-etape]").length).toBe(3);
    const items = [...d.querySelectorAll("ol li")].map((li) => li.textContent);
    expect(items).toEqual(["12Déclarées", "6Rendez-vous", "3Signées"]);
  });
});

describe("Entonnoir : opacité bornée", () => {
  const etapes = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      libelle: `E${i}`,
      valeur: 100 - i * 5,
      texte: String(100 - i * 5),
    }));
  for (const n of [6, 8]) {
    it(`${n} étapes : aucune opacité sous 0,35, la première à 1`, () => {
      const d = doc(renderToStaticMarkup(<Entonnoir id="e" titre="Étapes" etapes={etapes(n)} />));
      const ops = [...d.querySelectorAll("path[data-etape]")].map((p) =>
        Number(p.getAttribute("fill-opacity")),
      );
      expect(ops).toHaveLength(n);
      expect(ops[0]).toBe(1);
      for (const o of ops) expect(o).toBeGreaterThanOrEqual(0.35);
      expect(ops[n - 1]).toBe(0.35);
    });
  }
});

describe("Sparkline", () => {
  it("est décorative (aria-hidden) et ne porte aucun point focalisable", () => {
    const d = doc(TOUS.sparkline!);
    expect(d.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(d.querySelectorAll("[tabindex]").length).toBe(0);
  });
});

describe("Jalons", () => {
  it("liste les jalons, le plus récent mis en avant", () => {
    const d = doc(TOUS.jalons!);
    const li = [...d.querySelectorAll("ol > li")];
    expect(li.length).toBe(2);
    expect(li[0]!.getAttribute("data-recent")).toBe("true");
    expect(li[1]!.getAttribute("data-recent")).toBeNull();
  });
});

describe("TableauEquivalent", () => {
  it("est un <details> « Voir les chiffres en tableau » égal aux valeurs", () => {
    const d = doc(TOUS.tableau!);
    expect(d.querySelector("details > summary")?.textContent).toContain(
      "Voir les chiffres en tableau",
    );
    const lignes = [...d.querySelectorAll("tbody tr")].map((tr) =>
      [...tr.children].map((c) => c.textContent),
    );
    expect(lignes).toEqual(MOIS.map((m) => [m.libelle, m.texte]));
  });
  it("l'aire et les barres ont le même tableau que leurs valeurs", () => {
    for (const cle of ["aire", "barres"]) {
      const d = doc(TOUS[cle]!);
      const cellules = [...d.querySelectorAll("tbody td")].map((c) => c.textContent);
      expect(cellules).toEqual(MOIS.map((m) => m.texte));
    }
  });
});

describe("Règles communes", () => {
  it.each(Object.entries(TOUS))(
    "%s : aucune couleur en dur, aucun --color-primary, aucun bleu",
    (_nom, html) => {
      expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(html).not.toMatch(/rgba?\(/);
      expect(html).not.toContain("--color-primary");
      expect(html).not.toMatch(/blue|sky|indigo/);
      for (const m of html.matchAll(/--color-chart-(\d+)/g))
        expect(Number(m[1])).toBeGreaterThanOrEqual(1);
    },
  );
  it.each(Object.entries(TOUS))(
    "%s : aucun pourcentage, aucun objectif, aucune comparaison entre apporteurs",
    (_nom, html) => {
      const t = texte(html);
      expect(t).not.toContain("%");
      expect(t).not.toMatch(
        /objectif|moyenne|classement|rang |bravo|encore \d|il vous reste|plus que/i,
      );
      expect(t).not.toContain("!");
      expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    },
  );
  it.each(Object.entries(TOUS))(
    "%s : serveur seulement, aucun script, aucun gestionnaire",
    (_nom, html) => {
      expect(html).not.toContain("<script");
      expect(html).not.toMatch(/\son[a-z]+=/);
    },
  );
  it.each(Object.entries(TOUS))(
    "%s : aucun texte sous 14 px ; hors graphique 16 px au moins",
    (_nom, html) => {
      expect(html).not.toMatch(/text-(xs|\[1[0-3]px\])/);
      expect(html).not.toMatch(/font-size:\s*(?:[0-9]|1[0-3])(?:px|\b)/);
    },
  );
  it.each(Object.entries(TOUS))(
    "%s : le dessin se met à l'échelle (viewBox, aucune largeur fixe)",
    (_nom, html) => {
      for (const svg of html.matchAll(/<svg[^>]*>/g)) {
        expect(svg[0]).toContain("viewBox");
        expect(svg[0]).not.toMatch(/\swidth="\d/);
      }
    },
  );
  it("le mouvement n'est demandé que sous prefers-reduced-motion: no-preference", () => {
    for (const html of Object.values(TOUS)) {
      expect(html).not.toMatch(/(?<!motion-safe:)\banimate-/);
    }
  });
});
