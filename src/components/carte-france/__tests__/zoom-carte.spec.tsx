// Zoom de la carte de référence : logique pure (paliers, bornes, ancrage, regroupement, noms de villes), puis
// l'îlot branché sur un calque (boutons, clavier, molette, double-clic, tactile, repli sans JavaScript).
// Données FICTIVES. Le contrôle à l'écran (pixels, captures) est dans `tests/carte-reference/`.
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import { CarteFranceUnique } from "../CarteFranceUnique";
import ZoomCarte from "../ZoomCarte";
import {
  COURONNE_MAX_ZOOM,
  PALIERS,
  SEUIL_RETOUR,
  VUE_ENSEMBLE,
  ZOOM_MAX,
  amorti,
  assouplir,
  bornerVue,
  bornerZoom,
  cadrer,
  emprise,
  estVueEnsemble,
  etiquettesDuNiveau,
  interpoler,
  libellePastille,
  libelleZoom,
  niveauDe,
  palierPrecedent,
  palierSuivant,
  pastilleEstLien,
  placerEtiquettes,
  ralentir,
  rayonCouronne,
  regrouper,
  trameDe,
  transformDe,
  versEcran,
  zoomerAutour,
  type EtiquetteVille,
  type Geometrie,
  type PointZoom,
} from "../zoom-logique";

const pt = (id: string, x: number, y: number, lieu = "Ville", ancre?: string): PointZoom => ({
  id,
  x,
  y,
  lieu,
  ...(ancre ? { ancre } : {}),
});

/** Carte de 500 px de large (0,5 px par unité), posée à droite d'une zone large de 900 × 481. */
const G: Geometrie = { l: 500, h: 481, x0: 400, y0: 0, L: 900, H: 481 };
const K = 0.5;

class ObservateurFactice {
  observe() {}
  disconnect() {}
}
Object.defineProperty(globalThis, "ResizeObserver", {
  value: ObservateurFactice,
  configurable: true,
});
Object.defineProperty(window, "matchMedia", {
  // Mouvement réduit : la vue change tout de suite (testable sans horloge).
  value: (q: string) => ({
    matches: q.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  }),
  configurable: true,
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Donne des mesures à la carte (jsdom n'en a pas) : calque de 500 × 481 à droite d'une zone de 900 × 481. */
function avecMesures(): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const boite = (x: number, y: number, l: number, h: number) =>
      ({ left: x, top: y, width: l, height: h, right: x + l, bottom: y + h, x, y }) as DOMRect;
    if (this.hasAttribute("data-zone-carte")) return boite(0, 0, G.L, G.H);
    if (this.hasAttribute("data-cadre-carte")) {
      // Comme un navigateur : la boîte lue suit la transformation écrite sur le calque.
      const m = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([\d.]+)\)/.exec(
        this.style.transform,
      );
      const [tx, ty, z] = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 1];
      return boite(G.x0 + tx, G.y0 + ty, G.l * z, G.h * z);
    }
    return boite(0, 0, 0, 0);
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.hasAttribute("data-zone-carte") ? G.L : 0;
  });
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.hasAttribute("data-zone-carte") ? G.H : 0;
  });
}

describe("paliers", () => {
  it("×1, ×2, ×4, ×8 : suivant et précédent, bornés", () => {
    expect([...PALIERS]).toEqual([1, 2, 4, 8]);
    expect([1, 2, 4, 8].map(palierSuivant)).toEqual([2, 4, 8, 8]);
    expect([1, 2, 4, 8].map(palierPrecedent)).toEqual([1, 1, 2, 4]);
    // Entre deux paliers (pincement, pastille cadrée) : le palier voisin, jamais un saut de deux.
    expect(palierSuivant(2.6)).toBe(4);
    expect(palierPrecedent(2.6)).toBe(2);
  });

  it("indicateur de niveau lisible, virgule française", () => {
    expect(libelleZoom(1)).toBe("×1");
    expect(libelleZoom(4)).toBe("×4");
    expect(libelleZoom(2.63)).toBe("×2,6");
    expect(libelleZoom(40)).toBe("×8");
  });

  it("niveau atteint (noms de villes) : le plus grand palier à moins de 15 %", () => {
    expect(niveauDe(1)).toBe(1);
    expect(niveauDe(1.69)).toBe(1);
    expect(niveauDe(1.75)).toBe(2);
    expect(niveauDe(3.5)).toBe(4);
    expect(niveauDe(8)).toBe(8);
  });
});

describe("bornes et dézoom propre", () => {
  it("le zoom reste entre ×1 et ×8 ; une valeur non finie donne la vue d'ensemble", () => {
    expect(bornerZoom(0.2)).toBe(1);
    expect(bornerZoom(50)).toBe(ZOOM_MAX);
    expect(bornerZoom(Number.NaN)).toBe(1);
  });

  it("sous ×1,05 la vue est EXACTEMENT la vue d'ensemble : même objet, transformation « none »", () => {
    const presque = bornerVue({ z: SEUIL_RETOUR - 0.01, tx: -37, ty: 12 }, G);
    expect(presque).toBe(VUE_ENSEMBLE);
    expect(estVueEnsemble(presque)).toBe(true);
    expect(transformDe(presque)).toBe("none");
    expect(transformDe({ z: 2, tx: -10, ty: 5 })).toBe("translate(-10.00px, 5.00px) scale(2.0000)");
  });

  it("zoomé, le tracé couvre toujours la place de la carte, au jeu près (jamais de carte perdue hors du cadre)", () => {
    const loin = bornerVue({ z: 4, tx: 9999, ty: -9999 }, G);
    const jeu = 0.35 * G.l;
    expect(loin.tx).toBeLessThanOrEqual(jeu);
    expect(loin.ty).toBeGreaterThanOrEqual(G.h * (1 - 4) - 0.35 * G.h);
    // Bord droit du tracé : au moins au bord droit de la carte au repos, moins le jeu.
    const autre = bornerVue({ z: 4, tx: -9999, ty: 0 }, G);
    expect(autre.tx + 4 * G.l).toBeGreaterThanOrEqual(G.l - jeu - 0.001);
  });

  it("le jeu est nul en vue d'ensemble et grandit avec le zoom : pas de glissement à ×1", () => {
    const a = bornerVue({ z: 1.1, tx: 500, ty: 0 }, G);
    const b = bornerVue({ z: 2, tx: 500, ty: 0 }, G);
    expect(a.tx).toBeLessThan(b.tx);
    expect(a.tx).toBeLessThan(0.04 * G.l);
  });

  it("pendant un geste, la vue dépasse les bornes en souplesse ; au lâcher elle y revient", () => {
    const tiree = assouplir({ z: 2, tx: 600, ty: 0 }, G);
    const dure = bornerVue({ z: 2, tx: 600, ty: 0 }, G);
    expect(tiree.tx).toBeGreaterThan(dure.tx); // dépasse
    expect(tiree.tx).toBeLessThan(600); // mais résiste
    expect(assouplir({ z: 0.3, tx: 0, ty: 0 }, G).z).toBeGreaterThanOrEqual(0.8);
    expect(assouplir({ z: 30, tx: 0, ty: 0 }, G).z).toBeLessThanOrEqual(9.5);
    // Dans les bornes : inchangée.
    expect(assouplir({ z: 2, tx: -100, ty: -100 }, G)).toEqual({ z: 2, tx: -100, ty: -100 });
  });
});

describe("ancrage sous le curseur et animation", () => {
  const ancre = { x: 320, y: 260 }; // pixels du calque au repos

  it("le point sous le curseur ne bouge pas quand le zoom change", () => {
    let v = VUE_ENSEMBLE;
    for (const z of [2, 4, 8, 4, 2]) {
      const avant = { x: (ancre.x - v.tx) / v.z, y: (ancre.y - v.ty) / v.z };
      v = zoomerAutour(v, z, ancre);
      expect(v.tx + v.z * avant.x).toBeCloseTo(ancre.x, 6);
      expect(v.ty + v.z * avant.y).toBeCloseTo(ancre.y, 6);
    }
  });

  it("pendant toute l'animation, le point d'ancrage reste fixe ; l'arrivée est la vue visée, telle quelle", () => {
    const depart = zoomerAutour(VUE_ENSEMBLE, 2, ancre);
    const fin = zoomerAutour(depart, 8, ancre);
    const sous = { x: (ancre.x - depart.tx) / depart.z, y: (ancre.y - depart.ty) / depart.z };
    for (const k of [0, 0.1, 0.37, 0.5, 0.9]) {
      const v = interpoler(depart, fin, amorti(k));
      expect(v.tx + v.z * sous.x).toBeCloseTo(ancre.x, 6);
      expect(v.ty + v.z * sous.y).toBeCloseTo(ancre.y, 6);
    }
    expect(interpoler(depart, fin, 1)).toBe(fin);
    expect(interpoler(depart, VUE_ENSEMBLE, 1)).toBe(VUE_ENSEMBLE);
  });

  it("retour à la vue d'ensemble : la carte revient tout droit, sans jamais repartir sur le côté", () => {
    const depart = bornerVue(zoomerAutour(VUE_ENSEMBLE, 4, { x: 40, y: 140 }), G); // zoom sur Brest
    let avant = depart;
    for (let k = 0.05; k <= 1.0001; k += 0.05) {
      const v = interpoler(depart, VUE_ENSEMBLE, amorti(k));
      expect(Math.abs(v.tx)).toBeLessThanOrEqual(Math.abs(avant.tx) + 1e-9);
      expect(Math.abs(v.ty)).toBeLessThanOrEqual(Math.abs(avant.ty) + 1e-9);
      expect(v.z).toBeLessThanOrEqual(avant.z + 1e-9);
      avant = v;
    }
    expect(estVueEnsemble(avant)).toBe(true);
  });

  it("amorti : part vite, arrive doucement, borné entre 0 et 1", () => {
    expect(amorti(0)).toBe(0);
    expect(amorti(1)).toBe(1);
    expect(amorti(0.5)).toBeGreaterThan(0.5);
    expect(amorti(7)).toBe(1);
  });

  it("inertie : la vitesse décroît puis s'arrête", () => {
    const v1 = ralentir({ x: 1, y: 0 }, 16)!;
    expect(v1.x).toBeLessThan(1);
    expect(v1.x).toBeGreaterThan(0.8);
    expect(ralentir({ x: 0.01, y: 0.01 }, 16)).toBeNull();
  });

  it("cadrer un groupe : tous ses membres tiennent dans la carte, avec une marge", () => {
    const membres = [pt("a", 400, 300), pt("b", 520, 380), pt("c", 470, 420)];
    const v = cadrer(membres, G, 60);
    expect(v.z).toBeGreaterThan(1);
    expect(v.z).toBeLessThanOrEqual(ZOOM_MAX);
    for (const m of membres) {
      const e = versEcran(m.x, m.y, v, G);
      expect(e.x - G.x0).toBeGreaterThanOrEqual(60 - 1);
      expect(e.x - G.x0).toBeLessThanOrEqual(G.l - 60 + 1);
      expect(e.y - G.y0).toBeGreaterThanOrEqual(60 - 1);
      expect(e.y - G.y0).toBeLessThanOrEqual(G.h - 60 + 1);
    }
    // Membres confondus (même ville) : zoom maximum, centré sur eux.
    const meme = cadrer([pt("a", 500, 500), pt("b", 500, 500)], G);
    expect(meme.z).toBe(ZOOM_MAX);
    const e = versEcran(500, 500, meme, G);
    expect(e.x - G.x0).toBeCloseTo(G.l / 2, 0);
  });
});

describe("trame de points : taille constante à l'écran", () => {
  it("le rayon suit 1 / zoom ; le pas est divisé par deux à chaque palier, les nœuds restent en place", () => {
    for (const z of [1, 1.3, 2, 3.1, 4, 6, 8]) {
      const t = trameDe(z);
      expect(t.rayon * z).toBeCloseTo(2.2, 6); // même taille à l'écran
      expect(14 % t.pas).toBe(0); // les nœuds de la trame de départ existent encore
    }
    expect([1, 2, 4, 8].map((z) => trameDe(z).pas)).toEqual([14, 7, 3.5, 1.75]);
    // Pas à l'écran : toujours entre 0,7 et 1,42 fois celui de la vue d'ensemble.
    for (let z = 1; z <= 8; z += 0.1) {
      const ecran = (trameDe(z).pas * z) / 14;
      expect(ecran).toBeGreaterThan(0.7);
      expect(ecran).toBeLessThan(1.42);
    }
  });
});

describe("regroupement des personnes à l'écran", () => {
  it("deux villes proches : une couronne de deux, autour de leur milieu ; en zoomant elles se séparent", () => {
    const proches = [pt("a", 500, 500, "A"), pt("b", 520, 506, "B")];
    const pres = regrouper(proches, K);
    expect(pres.groupes).toHaveLength(1);
    expect(pres.groupes[0]).toMatchObject({ forme: "couronne", villes: 2, x: 510, y: 503 });
    expect(pres.groupes[0]!.rayon).toBe(rayonCouronne(2));
    const a = pres.places.get("a")!;
    const b = pres.places.get("b")!;
    expect(Math.hypot(a.dx - b.dx, a.dy - b.dy)).toBeGreaterThanOrEqual(30); // jamais superposées
    expect(a.visible && b.visible).toBe(true);
    const loin = regrouper(proches, K * 8);
    expect(loin.groupes.map((g) => g.forme)).toEqual(["point", "point"]);
    expect(loin.places.get("a")).toMatchObject({ dx: 0, dy: 0, visible: true });
  });

  it("deux villes éloignées restent deux points", () => {
    expect(regrouper([pt("a", 100, 100), pt("b", 700, 700)], K).groupes).toHaveLength(2);
  });

  it("même ville, jusqu'à six personnes : une couronne à tout zoom, chacun à sa place", () => {
    const six = ["a", "b", "c", "d", "e", "f"].map((id) => pt(id, 500, 500, "Lyon", "ville-lyon"));
    for (const z of [1, 2, 4, 8]) {
      const r = regrouper(six, K * z);
      expect(r.groupes).toHaveLength(1);
      expect(r.groupes[0]).toMatchObject({ forme: "couronne", villes: 1, ancre: "ville-lyon" });
      const places = six.map((p) => r.places.get(p.id)!);
      expect(new Set(places.map((p) => `${p.dx}|${p.dy}`)).size).toBe(6);
      for (const p of places) expect(Math.hypot(p.dx, p.dy)).toBeCloseTo(rayonCouronne(6), 0);
    }
  });

  it("au-delà de six : une pastille avec le nombre, ses membres fondus dedans", () => {
    const sept = Array.from({ length: COURONNE_MAX_ZOOM + 1 }, (_, i) =>
      pt(`p${i}`, 300, 300, "Nantes", "ville-nantes"),
    );
    const r = regrouper(sept, K * 8);
    expect(r.groupes).toHaveLength(1);
    expect(r.groupes[0]).toMatchObject({ forme: "pastille", villes: 1 });
    expect(r.groupes[0]!.ids).toHaveLength(7);
    expect([...r.places.values()].every((p) => !p.visible)).toBe(true);
    // Une seule ville : elle ne se scindera jamais, la pastille ouvre la liste de la ville.
    expect(pastilleEstLien(r.groupes[0]!, 2)).toBe(true);
  });

  it("une pastille de plusieurs villes zoome ; au zoom maximum elle ouvre la liste", () => {
    const g = { forme: "pastille" as const, villes: 3 };
    expect(pastilleEstLien(g, 2)).toBe(false);
    expect(pastilleEstLien(g, ZOOM_MAX)).toBe(true);
    expect(pastilleEstLien({ forme: "couronne", villes: 1 }, ZOOM_MAX)).toBe(false);
  });

  it("une personne sans point dans la page garde son groupe en pastille (jamais un point fantôme)", () => {
    const r = regrouper([pt("a", 500, 500), pt("b", 500, 500)], K, new Set(["b"]));
    expect(r.groupes[0]!.forme).toBe("pastille");
    expect(r.places.get("a")!.visible).toBe(false);
  });

  it("la fusion va jusqu'à stabilité : une chaîne de villes proches ne laisse aucun recouvrement", () => {
    const chaine = [0, 1, 2, 3, 4].map((i) => pt(`c${i}`, 400 + i * 30, 400, `V${i}`));
    const r = regrouper(chaine, K);
    for (let i = 0; i < r.groupes.length; i++)
      for (let j = i + 1; j < r.groupes.length; j++) {
        const [a, b] = [r.groupes[i]!, r.groupes[j]!];
        expect(Math.hypot(a.x - b.x, a.y - b.y) * K).toBeGreaterThanOrEqual(
          emprise(a.ids.length) + emprise(b.ids.length),
        );
      }
    expect(r.groupes.reduce((n, g) => n + g.ids.length, 0)).toBe(5); // personne n'est perdu
  });

  it("déterministe, et l'annonce dit le nombre et le lieu", () => {
    const pts = [pt("a", 500, 500, "Lyon"), pt("b", 505, 500, "Lyon"), pt("c", 800, 200, "Metz")];
    expect(regrouper(pts, K)).toEqual(regrouper(pts, K));
    expect(libellePastille(3, "Lyon")).toBe("3 collaborateurs autour de Lyon");
    expect(libellePastille(1, "")).toBe("1 collaborateur");
  });
});

describe("noms de villes par paliers, sans chevauchement", () => {
  const siege: EtiquetteVille = {
    id: "s",
    nom: "Siège · Grenoble",
    x: 700,
    y: 585,
    genre: "siege",
  };
  const lyon: EtiquetteVille = {
    id: "l",
    nom: "Lyon",
    x: 640,
    y: 533,
    genre: "grande",
    avecPoint: true,
    poids: 5,
  };
  const dijon: EtiquetteVille = {
    id: "d",
    nom: "Dijon",
    x: 650,
    y: 384,
    genre: "grande",
    poids: 2,
  };
  const bourg: EtiquetteVille = {
    id: "b",
    nom: "Bourg-en-Bresse",
    x: 668,
    y: 480,
    genre: "ville",
    avecPoint: true,
  };
  const toutes = [bourg, dijon, lyon, siege];

  it("sous ×2 : le siège et les villes d'un repère ; dès ×2 : les grandes villes aussi, même sans repère", () => {
    expect(etiquettesDuNiveau(toutes, 1).map((e) => e.nom)).toEqual([
      "Siège · Grenoble",
      "Lyon",
      "Bourg-en-Bresse",
    ]);
    expect(etiquettesDuNiveau(toutes, 2).map((e) => e.nom)).toEqual([
      "Siège · Grenoble",
      "Lyon",
      "Dijon",
      "Bourg-en-Bresse",
    ]);
    expect(etiquettesDuNiveau(toutes, 4)).toHaveLength(4);
  });

  it("deux noms ne se recouvrent jamais : le moins important est déplacé, sinon masqué", () => {
    const largeur = (nom: string) => nom.length * 8 + 16;
    const serres: EtiquetteVille[] = [
      { id: "1", nom: "Importante", x: 500, y: 500, genre: "grande", avecPoint: true, poids: 9 },
      { id: "2", nom: "Voisine", x: 504, y: 502, genre: "ville", avecPoint: true },
      { id: "3", nom: "Autre voisine", x: 498, y: 497, genre: "ville", avecPoint: true },
      { id: "4", nom: "Encore une", x: 502, y: 504, genre: "ville", avecPoint: true },
      { id: "5", nom: "Et une de plus", x: 500, y: 498, genre: "ville", avecPoint: true },
    ];
    const posees = placerEtiquettes(etiquettesDuNiveau(serres, 4), [], 1, largeur);
    expect(posees[0]!.nom).toBe("Importante"); // la plus importante est toujours là
    expect(posees.length).toBeLessThan(serres.length); // on masque le moins important
    const boites = posees.map((e) => {
      const l = largeur(e.nom);
      const [x, y] =
        e.cote === "d"
          ? [e.x + e.ecart, e.y - 11]
          : e.cote === "g"
            ? [e.x - e.ecart - l, e.y - 11]
            : e.cote === "b"
              ? [e.x - l / 2, e.y + e.ecart]
              : [e.x - l / 2, e.y - e.ecart - 22];
      return { x, y, l, h: 22 };
    });
    for (let i = 0; i < boites.length; i++)
      for (let j = i + 1; j < boites.length; j++) {
        const [a, b] = [boites[i]!, boites[j]!];
        const recouvre = a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(recouvre).toBe(false);
      }
  });

  it("un nom évite les repères voisins, reste dans la zone lisible et hors des commandes", () => {
    const largeur = () => 60;
    const e: EtiquetteVille = {
      id: "x",
      nom: "Ville",
      x: 100,
      y: 100,
      genre: "ville",
      avecPoint: true,
    };
    // Un repère juste à droite : le nom passe à gauche.
    const voisin = placerEtiquettes(
      [e],
      [
        { x: 100, y: 100, rayon: 10 },
        { x: 150, y: 100, rayon: 12 },
      ],
      1,
      largeur,
    );
    expect(voisin[0]!.cote).toBe("g");
    // Zone lisible trop étroite à droite et à gauche : dessous.
    const etroit = placerEtiquettes([e], [], 1, largeur, { x: 60, y: 0, l: 80, h: 400 });
    expect(etroit[0]!.cote).toBe("b");
    // Les commandes du zoom occupent la droite : le nom n'y va pas.
    const commandes = placerEtiquettes([e], [], 1, largeur, undefined, [
      { x: 105, y: 60, l: 50, h: 80 },
    ]);
    expect(commandes[0]!.cote).toBe("g");
    // Nulle part où tenir : masqué.
    expect(placerEtiquettes([e], [], 1, largeur, { x: 95, y: 95, l: 10, h: 10 })).toEqual([]);
  });
});

// ───────────────────────────── L'îlot, branché sur un calque ─────────────────────────────

const SERVEUR = { a: { left: "50.00%", top: "52.00%" }, b: { left: "52.00%", top: "52.60%" } };

function monter(
  points: ReadonlyArray<PointZoom>,
  options: { avecPoints?: boolean; etiquettes?: EtiquetteVille[]; ancreListes?: string } = {},
) {
  const rendu = render(
    <div data-zone-carte="">
      <div data-cadre-carte="">
        <svg viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}>
          <pattern data-trame="" x="-7" y="-7" width="14" height="14">
            <circle cx="7" cy="7" r="2.2" />
          </pattern>
        </svg>
        {options.avecPoints === false
          ? null
          : points.map((p) => (
              <div
                key={p.id}
                className="pt dn d"
                data-point={p.id}
                style={SERVEUR[p.id as "a" | "b"] ?? { left: "10.00%", top: "10.00%" }}
              >
                <a href={`/fr/equipe/${p.id}`}>{p.id}</a>
              </div>
            ))}
        <span className="lyl" />
      </div>
      <ZoomCarte
        points={points}
        etiquettes={options.etiquettes}
        ancreListes={options.ancreListes}
      />
    </div>,
  );
  const zone = rendu.container.querySelector<HTMLElement>("[data-zone-carte]")!;
  const calque = rendu.container.querySelector<HTMLElement>("[data-cadre-carte]")!;
  return { ...rendu, zone, calque };
}

const zoomDe = (zone: HTMLElement): number => Number(zone.dataset["zoom"]);
const bouton = (nom: string) => screen.getByRole("button", { name: nom });

describe("îlot : boutons et retour exact", () => {
  const points = [
    pt("a", 500, 500, "Lyon", "ville-lyon"),
    pt("b", 520, 506, "Vienne", "ville-vienne"),
  ];

  it("trois boutons libellés, avec info-bulle ; « − » et « Recentrer » inactifs en vue d'ensemble", () => {
    const { zone } = monter(points);
    for (const nom of ["Zoomer", "Dézoomer", "Recentrer"]) {
      const b = bouton(nom);
      expect(b.tagName).toBe("BUTTON");
      expect(b.hasAttribute("title")).toBe(false); // une seule info-bulle, la nôtre
      expect(b.getAttribute("data-bulle")).toBe(nom);
    }
    expect(bouton("Zoomer")).toHaveProperty("disabled", false);
    expect(bouton("Dézoomer")).toHaveProperty("disabled", true);
    expect(bouton("Recentrer")).toHaveProperty("disabled", true);
    expect(zoomDe(zone)).toBe(1);
    expect(zone.querySelector("[data-niveau-zoom]")!.textContent).toBe("×1");
    expect(screen.getByRole("status").textContent).toBe("Vue d'ensemble");
  });

  it("« + » monte d'un palier jusqu'à ×8 ; le calque porte la transformation et le zoom, jamais le viewBox", () => {
    const { zone, calque } = monter(points);
    const viewBox = calque.querySelector("svg")!.getAttribute("viewBox");
    const niveaux: number[] = [];
    for (let i = 0; i < 5; i++) {
      if (!(bouton("Zoomer") as HTMLButtonElement).disabled) fireEvent.click(bouton("Zoomer"));
      niveaux.push(zoomDe(zone));
    }
    expect(niveaux).toEqual([2, 4, 8, 8, 8]);
    expect(bouton("Zoomer")).toHaveProperty("disabled", true);
    expect(calque.style.transform).toContain("scale(8.0000)");
    expect(calque.style.getPropertyValue("--z")).toBe("8.0000");
    expect(zone.hasAttribute("data-zoome")).toBe(true);
    expect(calque.querySelector("svg")!.getAttribute("viewBox")).toBe(viewBox);
    expect(zone.querySelector("[data-niveau-zoom]")!.textContent).toBe("×8");
    expect(screen.getByRole("status").textContent).toBe("Zoom ×8");
    // Rendu net : aucune couche composée laissée après le mouvement.
    expect(calque.style.willChange).toBe("");
  });

  it("la trame suit le palier : pas divisé, rayon réduit, puis remise d'origine au retour", () => {
    const { calque } = monter(points);
    const motif = calque.querySelector("pattern")!;
    fireEvent.click(bouton("Zoomer"));
    fireEvent.click(bouton("Zoomer"));
    expect(motif.getAttribute("width")).toBe("3.5");
    expect(motif.getAttribute("x")).toBe("-1.75");
    expect(Number(motif.querySelector("circle")!.getAttribute("r"))).toBeCloseTo(0.55, 3);
    fireEvent.click(bouton("Recentrer"));
    expect(motif.getAttribute("width")).toBe("14");
    expect(motif.querySelector("circle")!.getAttribute("r")).toBe("2.2");
  });

  it("zoomé, chaque point passe à la position de SA ville ; « Recentrer » rend le rendu du serveur, à l'identique", () => {
    const { zone, calque, container } = monter(points);
    const a = container.querySelector<HTMLElement>('[data-point="a"]')!;
    const b = container.querySelector<HTMLElement>('[data-point="b"]')!;
    const htmlAvant = calque.innerHTML.replace(/ style="[^"]*"/g, "");
    const [gaucheA, hautA, gaucheB] = [a.style.left, a.style.top, b.style.left];
    fireEvent.click(bouton("Zoomer"));
    expect(Number.parseFloat(a.style.left)).toBeCloseTo(50, 3); // 500 / 1000
    expect(Number.parseFloat(a.style.top)).toBeCloseTo((500 / HAUTEUR_CARTE) * 100, 2);
    expect(Number.parseFloat(b.style.top)).toBeCloseTo((506 / HAUTEUR_CARTE) * 100, 2);
    fireEvent.click(bouton("Recentrer"));
    expect(calque.style.transform).toBe("");
    expect(calque.style.getPropertyValue("--z")).toBe("");
    expect(zone.hasAttribute("data-zoome")).toBe(false);
    expect(a.style.left).toBe(gaucheA);
    expect(a.style.top).toBe(hautA);
    expect(b.style.left).toBe(gaucheB);
    expect(Number.parseFloat(a.style.top)).toBe(Number.parseFloat(SERVEUR.a.top));
    expect(a.className).toBe("pt dn d");
    expect(calque.innerHTML.replace(/ style="[^"]*"/g, "")).toBe(htmlAvant); // plus rien de l'îlot dans le calque
    expect(zoomDe(zone)).toBe(1);
  });

  it("« − » redescend d'un palier ; depuis ×2 il rend la vue d'ensemble exacte", () => {
    const { zone, calque } = monter(points);
    fireEvent.click(bouton("Zoomer"));
    fireEvent.click(bouton("Zoomer"));
    fireEvent.click(bouton("Dézoomer"));
    expect(zoomDe(zone)).toBe(2);
    fireEvent.click(bouton("Dézoomer"));
    expect(zoomDe(zone)).toBe(1);
    expect(calque.style.transform).toBe("");
  });

  it("le cadre zoomé n'a ni tabindex ni aria-label : le focus reste sur les boutons et les points", () => {
    const { zone, calque } = monter(points);
    fireEvent.click(bouton("Zoomer"));
    for (const el of [zone, calque]) {
      expect(el.hasAttribute("tabindex")).toBe(false);
      expect(el.hasAttribute("aria-label")).toBe(false);
    }
  });

  it("démontage : la carte retrouve le rendu du serveur", () => {
    const { zone, calque, unmount, container } = monter(points);
    fireEvent.click(bouton("Zoomer"));
    const a = container.querySelector<HTMLElement>('[data-point="a"]')!;
    unmount();
    expect(calque.style.transform).toBe("");
    expect(zone.hasAttribute("data-zoome")).toBe(false);
    expect(zone.dataset["zoom"]).toBeUndefined();
    expect(Number.parseFloat(a.style.left)).toBe(Number.parseFloat(SERVEUR.a.left));
    expect(a.style.getPropertyValue("--gx")).toBe("");
  });
});

describe("îlot : groupes, pastilles et noms", () => {
  it("deux villes proches : une couronne chiffrée en zoomant ; les points la rejoignent", () => {
    const points = [pt("a", 500, 500, "Lyon"), pt("b", 500.4, 500, "Lyon")];
    const { container } = monter(points);
    expect(container.querySelector("[data-plan-zoom]")).toBeNull(); // vue d'ensemble : le serveur, rien d'autre
    fireEvent.click(bouton("Zoomer"));
    const couronne = container.querySelector("[data-couronne]")!;
    expect(couronne.textContent).toBe("2");
    const a = container.querySelector<HTMLElement>('[data-point="a"]')!;
    expect(a.hasAttribute("data-fondu")).toBe(false);
    expect(a.style.getPropertyValue("--oy")).toBe(`${-rayonCouronne(2)}px`); // le premier au nord
  });

  it("plus de six personnes dans une ville : pastille chiffrée, lien vers la liste de la ville, membres fondus", () => {
    const sept = Array.from({ length: 7 }, (_, i) =>
      pt(`n${i}`, 300, 300, "Nantes", "ville-nantes"),
    );
    const { container } = monter(sept);
    fireEvent.click(bouton("Zoomer"));
    const lien = screen.getByRole("link", {
      name: "7 collaborateurs autour de Nantes : voir la liste",
    });
    expect(lien.getAttribute("href")).toBe("#ville-nantes");
    expect(lien.textContent).toBe("7");
    for (const el of container.querySelectorAll(".pt[data-point]"))
      expect(el.hasAttribute("data-fondu")).toBe(true);
  });

  it("ville sans point dans la page (« +N » du serveur) : la pastille reste un lien, à tout zoom", () => {
    const cinq = ["a", "b", "c", "d", "e"].map((id) => pt(id, 500, 500, "Ville", "ville-x"));
    monter(cinq, { avecPoints: false });
    for (let i = 0; i < 3; i++) {
      fireEvent.click(bouton("Zoomer"));
      expect(
        screen.getByRole("link", { name: /5 collaborateurs autour de Ville/ }).getAttribute("href"),
      ).toBe("#ville-x");
    }
  });

  it("pastille de plusieurs villes : un bouton qui cadre ses membres ; sans ancre commune, le lien vise le volet des listes", () => {
    const groupe = [
      ...Array.from({ length: 4 }, (_, i) => pt(`a${i}`, 500, 500, "Paris", "ville-paris")),
      ...Array.from({ length: 4 }, (_, i) => pt(`b${i}`, 500.3, 500, "Nanterre", "ville-nanterre")),
    ];
    avecMesures();
    const { zone } = monter(groupe, { ancreListes: "listes-z" });
    fireEvent.click(bouton("Zoomer"));
    const pastille = screen.getByRole("button", { name: "8 collaborateurs autour de Paris" });
    fireEvent.click(pastille); // cadre les membres : zoom maximum (villes à 0,3 unité)
    expect(zoomDe(zone)).toBe(ZOOM_MAX);
    // Au maximum, la pastille ne peut plus se scinder : elle ouvre la liste.
    expect(
      screen
        .getByRole("link", { name: /8 collaborateurs autour de Paris : voir la liste/ })
        .getAttribute("href"),
    ).toBe("#listes-z");
  });

  it("le lien d'une pastille ouvre le volet replié qui contient sa cible", () => {
    const sept = Array.from({ length: 7 }, (_, i) =>
      pt(`n${i}`, 300, 300, "Nantes", "ville-nantes"),
    );
    const volet = document.createElement("details");
    volet.innerHTML = '<summary>Liste</summary><ul><li id="ville-nantes">Nantes</li></ul>';
    document.body.append(volet);
    monter(sept);
    fireEvent.click(bouton("Zoomer"));
    expect(volet.open).toBe(false);
    fireEvent.click(screen.getByRole("link", { name: /7 collaborateurs/ }));
    expect(volet.open).toBe(true);
    volet.remove();
  });

  it("les noms : le siège est toujours nommé ; une grande ville sans repère n'arrive qu'à ×2", () => {
    const etiquettes: EtiquetteVille[] = [
      { id: "siege", nom: "Siège · Grenoble", x: 700, y: 585, genre: "siege" },
      { id: "v", nom: "Bordeaux", x: 277, y: 613, genre: "grande", poids: 9 },
    ];
    const { container } = monter([pt("a", 500, 500, "Lyon"), pt("b", 800, 200, "Metz")], {
      etiquettes,
    });
    const noms = () =>
      [...container.querySelectorAll("[data-nom-ville]")].map((e) => e.textContent);
    expect(noms()).toEqual([]); // vue d'ensemble : les noms du serveur, aucun de l'îlot
    fireEvent.click(bouton("Zoomer"));
    expect(noms()).toEqual(["Siège · Grenoble", "Bordeaux", "Lyon", "Metz"]);
    expect(
      container.querySelector('[data-nom-ville="Siège · Grenoble"]')!.getAttribute("data-genre"),
    ).toBe("siege");
    expect(container.querySelectorAll(".cfu-repere-ville")).toHaveLength(1); // Bordeaux : petit repère de ville
  });
});

describe("îlot : clavier", () => {
  const points = [pt("a", 500, 500, "Lyon"), pt("b", 800, 200, "Metz")];
  const touche = (el: Element, key: string, options: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent("keydown", { key, cancelable: true, bubbles: true, ...options });
    act(() => {
      el.dispatchEvent(e);
    });
    return e.defaultPrevented;
  };

  it("+ − 0 depuis un bouton de la carte ; Ctrl + « + » (zoom du navigateur) n'est pas capté", () => {
    const { zone } = monter(points);
    const b = bouton("Zoomer");
    expect(touche(b, "+", { ctrlKey: true })).toBe(false);
    expect(zoomDe(zone)).toBe(1);
    expect(touche(b, "+")).toBe(true);
    expect(touche(b, "=")).toBe(true);
    expect(zoomDe(zone)).toBe(4);
    expect(touche(b, "-")).toBe(true);
    expect(zoomDe(zone)).toBe(2);
    expect(touche(b, "0")).toBe(true);
    expect(zoomDe(zone)).toBe(1);
  });

  it("flèches : la page les garde en vue d'ensemble ; zoomée, elles déplacent la carte ; Tab n'est jamais capté", () => {
    avecMesures();
    const { zone, calque } = monter(points);
    expect(touche(zone, "ArrowRight")).toBe(false);
    fireEvent.click(bouton("Zoomer"));
    const avant = calque.style.transform;
    expect(touche(bouton("Zoomer"), "ArrowLeft")).toBe(true);
    expect(calque.style.transform).not.toBe(avant);
    expect(touche(zone, "Tab")).toBe(false);
  });

  it("dans un champ de saisie, aucune touche n'est captée", () => {
    const { zone } = monter(points);
    const champ = document.createElement("input");
    zone.append(champ);
    expect(touche(champ, "+")).toBe(false);
    expect(zoomDe(zone)).toBe(1);
  });
});

describe("îlot : molette, double-clic, tactile", () => {
  const points = [pt("a", 500, 500, "Lyon"), pt("b", 800, 200, "Metz")];
  const molette = (el: Element, options: WheelEventInit) => {
    const e = new WheelEvent("wheel", { cancelable: true, bubbles: true, ...options });
    act(() => {
      el.dispatchEvent(e);
    });
    return e.defaultPrevented;
  };

  it("sans Ctrl : la page défile (rien n'est capté) et un voile dit comment zoomer", () => {
    const { zone, container } = monter(points);
    expect(molette(zone, { deltaY: 120 })).toBe(false);
    expect(zoomDe(zone)).toBe(1);
    const voile = container.querySelector(".cfu-voile")!;
    expect(voile.hasAttribute("data-visible")).toBe(true);
    expect(voile.textContent).toMatch(/^(Ctrl|⌘) \+ molette pour zoomer$/);
  });

  it("avec Ctrl : un cran de molette = un palier, et la page ne défile pas", () => {
    const { zone } = monter(points);
    expect(molette(zone, { deltaY: -100, ctrlKey: true })).toBe(true);
    expect(zoomDe(zone)).toBe(2);
    expect(molette(zone, { deltaY: 100, metaKey: true })).toBe(true);
  });

  it("pincement du pavé tactile (Ctrl + petits écarts) : zoom continu, sans attendre un palier", () => {
    const { zone, calque } = monter(points);
    expect(molette(zone, { deltaY: -12.5, ctrlKey: true })).toBe(true);
    const z = zoomDe(zone);
    expect(z).toBeGreaterThan(1.1);
    expect(z).toBeLessThan(1.2);
    expect(calque.style.willChange).toBe("transform"); // pendant le geste seulement
  });

  it("double-clic : palier suivant ; sur un point (lien), il ne zoome pas", () => {
    const { zone, container } = monter(points);
    fireEvent.doubleClick(container.querySelector('[data-point="a"] a')!);
    expect(zoomDe(zone)).toBe(1);
    fireEvent.doubleClick(zone);
    expect(zoomDe(zone)).toBe(2);
  });

  const toucher = (el: Element, type: string, doigts: { x: number; y: number }[]) => {
    const e = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(e, "touches", {
      value: doigts.map((d, i) => ({ identifier: i, clientX: d.x, clientY: d.y })),
    });
    act(() => {
      el.dispatchEvent(e);
    });
    return e.defaultPrevented;
  };

  it("deux doigts : le pincement zoome (la page ne bouge pas) ; au lâcher, la vue est posée dans les bornes", () => {
    const { zone, calque } = monter(points);
    expect(
      toucher(zone, "touchstart", [
        { x: 100, y: 100 },
        { x: 140, y: 100 },
      ]),
    ).toBe(true);
    expect(
      toucher(zone, "touchmove", [
        { x: 60, y: 100 },
        { x: 180, y: 100 },
      ]),
    ).toBe(true);
    expect(zoomDe(zone)).toBeCloseTo(3, 1);
    toucher(zone, "touchend", []);
    expect(zoomDe(zone)).toBeCloseTo(3, 1);
    expect(zone.dataset["zoomEtat"]).toBe("repos");
    expect(calque.style.willChange).toBe("");
  });

  it("pincement vers l'intérieur sous ×1 : retour exact à la vue d'ensemble", () => {
    const { zone, calque } = monter(points);
    fireEvent.click(bouton("Zoomer"));
    toucher(zone, "touchstart", [
      { x: 0, y: 100 },
      { x: 300, y: 100 },
    ]);
    toucher(zone, "touchmove", [
      { x: 140, y: 100 },
      { x: 160, y: 100 },
    ]);
    expect(zoomDe(zone)).toBeLessThan(1); // en souplesse, pendant le geste
    toucher(zone, "touchend", []);
    expect(zoomDe(zone)).toBe(1);
    expect(calque.style.transform).toBe("");
  });

  it("un doigt : jamais capté (la page défile) ; sur la carte zoomée, un voile explique les deux doigts", () => {
    const { zone, calque, container } = monter(points);
    const voile = container.querySelector(".cfu-voile")!;
    expect(toucher(zone, "touchstart", [{ x: 100, y: 100 }])).toBe(false);
    expect(toucher(zone, "touchmove", [{ x: 100, y: 160 }])).toBe(false);
    expect(voile.hasAttribute("data-visible")).toBe(false); // vue d'ensemble : rien à expliquer
    toucher(zone, "touchend", []);
    fireEvent.click(bouton("Zoomer"));
    const avant = calque.style.transform;
    expect(toucher(zone, "touchstart", [{ x: 100, y: 100 }])).toBe(false);
    expect(toucher(zone, "touchmove", [{ x: 100, y: 160 }])).toBe(false);
    expect(voile.textContent).toBe("Deux doigts pour déplacer la carte");
    expect(calque.style.transform).toBe(avant); // la carte n'a pas bougé
  });

  it("double-toucher : palier suivant", () => {
    const { zone } = monter(points);
    for (let i = 0; i < 2; i++) {
      toucher(zone, "touchstart", [{ x: 100, y: 100 }]);
      toucher(zone, "touchend", []);
    }
    expect(zoomDe(zone)).toBe(2);
  });
});

describe("repli sans JavaScript", () => {
  const fiche = (slug: string, nom: string, departement: string, ville: string) =>
    ({
      slug,
      nom,
      initiales: nom.slice(0, 1),
      categorie: "apporteur",
      accord: "f",
      fonction: "",
      reponseQui: "",
      estDirigeantPrincipal: false,
      afficherSurCarte: true,
      departement,
      ville,
    }) as FichePublique;
  const html = renderToStaticMarkup(
    <CarteFranceUnique
      usage="collaborateurs"
      fiches={[fiche("ana", "Ana", "29", "Brest"), fiche("zoe", "Zoé", "59", "Lille")]}
    />,
  );

  it("le serveur rend la vue d'ensemble : viewBox d'origine, aucune transformation, aucun bouton de zoom", () => {
    expect(html).toContain(`viewBox="0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}"`);
    expect(html).toContain('data-zone-carte=""');
    expect(html).toMatch(/<div class="cfu-calque" data-cadre-carte="">/);
    expect(html).not.toContain("data-zoom-carte");
    const sansFeuille = html.replace(/<style[\s\S]*?<\/style>/g, "");
    expect(sansFeuille).not.toContain("cfu-btn");
    expect(sansFeuille).not.toMatch(/transform:\s*translate\([^)]*px/);
  });

  it("contour à épaisseur fixe et trame alignée, dès le rendu du serveur", () => {
    expect(html).toContain('vector-effect="non-scaling-stroke"');
    expect(html).toMatch(/<pattern[^>]*x="-7"[^>]*y="-7"[^>]*width="14"[^>]*height="14"/);
    expect(html).toContain(".cfu-contour{stroke-width:calc(2.25px / var(--z,1))}");
    expect(html).toContain(".cfu-grain{r:calc(2.2px / var(--z,1))}");
  });

  it("la liste par région et les liens vers chaque personne restent dans la page (volet replié)", () => {
    expect(html).toContain("<details");
    expect(html).toContain('aria-label="Régions"');
    expect(html).toContain('href="/fr/equipe/ana"');
    expect(html).toContain('href="/fr/equipe/zoe"');
  });

  it("les compteurs (personnes, rôles, régions) sont rendus par le serveur, dans le panneau", () => {
    expect(html).toMatch(/<dl[^>]*aria-label="Axion-IA.com en chiffres"/);
    for (const libelle of ["personnes", "rôle", "régions"])
      expect(html).toContain(`>${libelle}</dt>`);
  });
});
