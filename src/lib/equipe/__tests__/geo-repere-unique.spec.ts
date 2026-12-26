/**
 * Un seul repère pour la carte : `projeter()` (conique de `geo.ts`) et la silhouette `FOND_FRANCE_PATH` doivent
 * superposer chaque ville repère à sa place, à ~1 % de la largeur près (10 unités sur 1000).
 */
import { describe, expect, it } from "vitest";
import { FOND_FRANCE_PATH } from "@/components/equipe/fond-france";
import { HAUTEUR_CARTE, LARGEUR_CARTE, projeter } from "../geo";

type Pt = [number, number];

/** Lit le tracé (M, l, z relatifs ou absolus) en une liste de contours. */
function contours(d: string): Pt[][] {
  const jetons = d.match(/[MmLlZz]|-?\d+(?:\.\d+)?/g) ?? [];
  const res: Pt[][] = [];
  let cur: Pt[] = [];
  let cmd = "";
  let x = 0;
  let y = 0;
  for (let i = 0; i < jetons.length;) {
    const t = jetons[i] as string;
    if (/[MmLlZz]/.test(t)) {
      cmd = t;
      i++;
      if (cmd === "Z" || cmd === "z") {
        if (cur.length) res.push(cur);
        cur = [];
      }
      continue;
    }
    const a = Number(jetons[i++]);
    const b = Number(jetons[i++]);
    if (cmd === "M" || cmd === "L") [x, y] = [a, b];
    else [x, y] = [x + a, y + b];
    cur.push([x, y]);
    if (cmd === "M") cmd = "L";
    if (cmd === "m") cmd = "l";
  }
  if (cur.length) res.push(cur);
  return res;
}

const CONTOURS = contours(FOND_FRANCE_PATH);

function dedans(p: Pt, poly: Pt[]): boolean {
  let in_ = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as Pt;
    const [xj, yj] = poly[j] as Pt;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) in_ = !in_;
  }
  return in_;
}

function distanceBord(p: Pt, poly: Pt[]): number {
  let min = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as Pt;
    const b = poly[(i + 1) % poly.length] as Pt;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    const t =
      l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
    min = Math.min(min, Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)));
  }
  return min;
}

const TOLERANCE = LARGEUR_CARTE * 0.01;

/** Villes repères (coordonnées publiques de villes, aucune personne). */
const VILLES: Array<[string, number, number]> = [
  ["Brest", 48.39, -4.486],
  ["Strasbourg", 48.573, 7.752],
  ["Lille", 50.629, 3.057],
  ["Perpignan", 42.699, 2.895],
  ["Nice", 43.71, 7.262],
  ["Nantes", 47.218, -1.554],
  ["Grenoble", 45.188, 5.724],
  ["Paris", 48.857, 2.352],
];

describe("repère unique de la carte", () => {
  it("le tracé est lu (au moins la métropole et la Corse)", () => {
    expect(CONTOURS.length).toBeGreaterThanOrEqual(2);
  });

  it("le tracé et la projection partagent le même cadre (à 1 % près)", () => {
    const pts = CONTOURS.flat();
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    // Marge de cadre : 3 % de la largeur des extrêmes, soit ~28 unités de chaque côté.
    expect(Math.min(...xs)).toBeGreaterThan(0);
    expect(Math.max(...xs)).toBeLessThan(LARGEUR_CARTE);
    expect(Math.min(...ys)).toBeGreaterThan(0);
    expect(Math.max(...ys)).toBeLessThan(HAUTEUR_CARTE);
    expect(Math.abs(Math.min(...xs) - (LARGEUR_CARTE - Math.max(...xs)))).toBeLessThan(
      TOLERANCE * 3,
    );
  });

  it.each(VILLES)("%s tombe sur la silhouette", (_n, lat, lon) => {
    const p = projeter(lat, lon);
    expect(p).not.toBeNull();
    const pt: Pt = [p!.x, p!.y];
    const ok = CONTOURS.some((c) => dedans(pt, c) || distanceBord(pt, c) <= TOLERANCE);
    expect(ok).toBe(true);
  });

  it("les villes de côte sont au bord de la silhouette, pas à l'intérieur des terres", () => {
    for (const [nom, lat, lon] of VILLES.filter(([n]) =>
      ["Brest", "Nice", "Perpignan", "Lille", "Strasbourg"].includes(n),
    )) {
      const p = projeter(lat, lon)!;
      const d = Math.min(...CONTOURS.map((c) => distanceBord([p.x, p.y], c)));
      // Brest, Nice : côte (≤ 10 unités) ; les autres : frontière, à moins de 4 % de la largeur.
      const max = nom === "Brest" || nom === "Nice" ? TOLERANCE : LARGEUR_CARTE * 0.04;
      expect(d, nom).toBeLessThanOrEqual(max);
    }
  });
});

describe("un seul cadre pour le tracé et les points (CarteFranceUnique)", () => {
  it("le tracé et la couche de points remplissent la même boîte, au ratio du repère", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { CarteFranceUnique } = await import("@/components/carte-france/CarteFranceUnique");
    const html = renderToStaticMarkup(
      createElement(CarteFranceUnique, { usage: "collaborateurs", fiches: [] }),
    );
    const { CSS_SCENE } = await import("@/components/carte-france/scene-css");
    // Le calque (seul élément transformé par le zoom) est au ratio du repère ; le tracé le remplit, et la couche
    // de points est posée dans le même calque : les deux ne peuvent pas se décaler.
    expect(CSS_SCENE).toContain(`width:calc(var(--hc) * ${LARGEUR_CARTE} / ${HAUTEUR_CARTE})`);
    expect(CSS_SCENE).toContain(
      ".cfu-calque>svg{position:absolute;inset:0;display:block;width:100%;height:100%;max-width:none",
    );
    expect(html).toMatch(
      /<div class="cfu-calque" data-calque=""><svg viewBox="0 0 1000 962"[\s\S]*?<\/svg><div class="couche">/,
    );
  });
});
