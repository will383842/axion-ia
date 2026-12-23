// Zoom de la carte de référence : paliers, calque transformé (jamais le viewBox), bornes douces, gestes, groupes,
// étiquettes sans chevauchement, repli sans JavaScript ; gestes tactiles (pincement, deux doigts, double-toucher,
// un doigt qui ne capte jamais la page). Données FICTIVES.
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { useLayoutEffect, useRef } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import { CarteFranceUnique, DessinFranceSombre } from "../CarteFranceUnique";
import { CSS_SCENE } from "../scene-css";
import ZoomCarte from "../ZoomCarte";
import {
  IDENTITE,
  PALIERS,
  SEUIL_RETOUR,
  ZOOM_MAX,
  bornerVue,
  choisirEtiquettes,
  decalagesCouronne,
  estIdentite,
  figureDe,
  interpoler,
  libelleNiveau,
  libellePastille,
  niveauDe,
  palierEtiquette,
  palierPrecedent,
  palierSuivant,
  pastilleEstLien,
  regrouper,
  vueElastique,
  vueSurPoints,
  zoomerSur,
  type PointZoom,
} from "../zoom-logique";

const pt = (id: string, x: number, y: number, lieu = "Ville"): PointZoom => ({
  id,
  x,
  y,
  lieu,
  ancre: `liste-${lieu}`,
});
const L = 560; // largeur du calque au repos, en pixels
const H = 539;
const C = { l: L, h: H };
const UNITE = L / LARGEUR_CARTE;

class ObservateurFactice {
  observe() {}
  disconnect() {}
}
Object.defineProperty(globalThis, "ResizeObserver", {
  value: ObservateurFactice,
  configurable: true,
});
Object.defineProperty(HTMLElement.prototype, "offsetWidth", { value: L, configurable: true });
Object.defineProperty(HTMLElement.prototype, "offsetHeight", { value: H, configurable: true });
Object.defineProperty(window, "matchMedia", {
  // Mouvement réduit : la vue change tout de suite (testable sans horloge).
  value: (q: string) => ({
    matches: q.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  }),
  configurable: true,
});

// jsdom n'a pas de PointerEvent : une souris qui porte un identifiant de pointeur suffit aux gestes testés.
class PointeurFactice extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(
    type: string,
    init: MouseEventInit & { pointerId?: number; pointerType?: string } = {},
  ) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
    this.pointerType = init.pointerType ?? "mouse";
  }
}
Object.defineProperty(globalThis, "PointerEvent", { value: PointeurFactice, configurable: true });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/**
 * Événement tactile factice (jsdom ne fabrique pas de `Touch`) : `doigts` = les doigts encore posés, `leves` = ceux
 * que l'événement concerne (par défaut les mêmes), `t` = l'heure de l'événement en millisecondes.
 */
function toucher(
  cible: Element,
  type: "touchstart" | "touchmove" | "touchend" | "touchcancel",
  doigts: ReadonlyArray<readonly [number, number]>,
  o: { t?: number; leves?: ReadonlyArray<readonly [number, number]> } = {},
): Event {
  const e = new Event(type, { bubbles: true, cancelable: true });
  const liste = (pts: ReadonlyArray<readonly [number, number]>) =>
    pts.map(([clientX, clientY]) => ({ clientX, clientY }));
  Object.defineProperty(e, "touches", { value: liste(doigts) });
  Object.defineProperty(e, "changedTouches", { value: liste(o.leves ?? doigts) });
  Object.defineProperty(e, "timeStamp", { value: o.t ?? 0 });
  act(() => {
    cible.dispatchEvent(e);
  });
  return e;
}

describe("paliers et bornes (logique pure)", () => {
  it("quatre paliers ×1, ×2, ×4, ×8 ; suivant et précédent vont de l'un à l'autre", () => {
    expect([...PALIERS]).toEqual([1, 2, 4, 8]);
    expect(palierSuivant(1)).toBe(2);
    expect(palierSuivant(2.6)).toBe(4);
    expect(palierSuivant(8)).toBe(8);
    expect(palierPrecedent(8)).toBe(4);
    expect(palierPrecedent(2.6)).toBe(2);
    expect(palierPrecedent(1)).toBe(1);
    expect(niveauDe(1.3)).toBe(1);
    expect(niveauDe(1.5)).toBe(2);
    expect(niveauDe(5)).toBe(4);
    expect(niveauDe(7)).toBe(8);
  });

  it("à ×1 il n'existe qu'une vue : l'identité, exactement (jamais de carte restée de travers)", () => {
    expect(bornerVue({ k: 1, tx: -80, ty: 40 }, C)).toBe(IDENTITE);
    expect(bornerVue({ k: 0.4, tx: 12, ty: 0 }, C)).toBe(IDENTITE);
    expect(bornerVue({ k: Number.NaN, tx: 0, ty: 0 }, C)).toBe(IDENTITE);
    expect(estIdentite(IDENTITE)).toBe(true);
  });

  it("zoomé, le dessin couvre toujours sa place au repos ; jamais au-delà de ×8", () => {
    const v = bornerVue({ k: 20, tx: 999, ty: -99999 }, C);
    expect(v.k).toBe(ZOOM_MAX);
    expect(v.tx).toBe(0);
    expect(v.ty).toBe(H * (1 - ZOOM_MAX));
  });

  it("le zoom est ancré : le point sous le curseur ne bouge pas", () => {
    const ancre = { x: 400, y: 300 };
    const avant = { k: 2, tx: -100, ty: -50 };
    const apres = zoomerSur(avant, 4, ancre);
    // Point du calque sous l'ancre : (ancre - t) / k, identique avant et après.
    expect((ancre.x - apres.tx) / apres.k).toBeCloseTo((ancre.x - avant.tx) / avant.k, 6);
    expect((ancre.y - apres.ty) / apres.k).toBeCloseTo((ancre.y - avant.ty) / avant.k, 6);
  });

  it("l'animation garde fixe le point d'ancrage tout du long (pas de glissement latéral)", () => {
    const ancre = { x: 400, y: 300 };
    const a = { k: 1, tx: 0, ty: 0 };
    const b = zoomerSur(a, 4, ancre);
    for (const e of [0.2, 0.5, 0.8]) {
      const v = interpoler(a, b, e);
      expect((ancre.x - v.tx) / v.k).toBeCloseTo(ancre.x, 6);
      expect((ancre.y - v.ty) / v.k).toBeCloseTo(ancre.y, 6);
    }
    expect(interpoler(a, b, 1)).toBe(b);
  });

  it("bornes douces : pendant le geste la carte dépasse avec résistance, sans buter", () => {
    const v = vueElastique({ k: 2, tx: 100, ty: 0 }, C);
    expect(v.tx).toBeGreaterThan(0);
    expect(v.tx).toBeLessThan(100);
    // Pincement sous la vue d'ensemble : toléré pendant le geste, puis retour (sous ×1,05).
    expect(vueElastique({ k: 0.5, tx: 0, ty: 0 }, C).k).toBeLessThan(1);
    expect(SEUIL_RETOUR).toBe(1.05);
  });

  it("cadrer un groupe : palier le plus fort qui le contient avec une marge, au moins le palier suivant", () => {
    const v = vueSurPoints(
      [
        { x: 400, y: 400 },
        { x: 500, y: 450 },
      ],
      C,
      2,
    );
    expect(v.k).toBe(4);
    // Le milieu du groupe est au centre de la carte.
    expect(v.tx + (450 / LARGEUR_CARTE) * L * v.k).toBeCloseTo(L / 2, 3);
    expect(vueSurPoints([], C)).toBe(IDENTITE);
    expect(vueSurPoints([{ x: 500, y: 500 }], C).k).toBe(ZOOM_MAX);
  });

  it("indicateur de niveau", () => {
    expect(libelleNiveau(1)).toBe("×1");
    expect(libelleNiveau(2)).toBe("×2");
    expect(libelleNiveau(2.54)).toBe("×2,5");
  });
});

describe("regroupement par palier (logique pure)", () => {
  it("deux villes proches forment un groupe à ×1 et se scindent en zoomant", () => {
    const pts = [pt("a", 500, 500, "Lyon"), pt("b", 530, 500, "Vienne")];
    expect(regrouper(pts, 1, UNITE)).toHaveLength(1);
    expect(regrouper(pts, 2, UNITE)).toHaveLength(1);
    expect(regrouper(pts, 4, UNITE)).toHaveLength(2);
  });

  it("clé stable : le même groupe à deux paliers porte la même clé (transition, pas de saut)", () => {
    const pts = [pt("b", 500, 500), pt("a", 505, 500), pt("c", 900, 100)];
    expect(regrouper(pts, 1, UNITE)[0]!.cle).toBe("a|b");
    expect(regrouper(pts, 2, UNITE)[0]!.cle).toBe("a|b");
  });

  it("même ville, jusqu'à six personnes : une couronne, chacun garde son point ; au-delà : une pastille vers la liste", () => {
    const cinq = Array.from({ length: 5 }, (_, i) => pt(`p${i}`, 660, 560, "Lyon"));
    const g = regrouper(cinq, 2, UNITE)[0]!;
    expect(g.confondus).toBe(true);
    expect(figureDe(g, 2)).toBe("couronne");
    const d = decalagesCouronne(5);
    // Deux voisines de la couronne ne se superposent pas (cibles de 44 px).
    expect(Math.hypot(d[0]!.x - d[1]!.x, d[0]!.y - d[1]!.y)).toBeGreaterThanOrEqual(33);
    const sept = Array.from({ length: 7 }, (_, i) => pt(`q${i}`, 660, 560, "Lyon"));
    const g7 = regrouper(sept, 8, UNITE)[0]!;
    expect(figureDe(g7, 8)).toBe("pastille");
    expect(pastilleEstLien(g7, 2)).toBe(true);
  });

  it("villes distinctes : pastille (bouton) tant qu'un zoom peut les séparer ; au zoom maximal, couronne ou lien", () => {
    const g = regrouper(
      [pt("a", 500, 500, "Lyon"), pt("b", 503, 500, "Villeurbanne")],
      2,
      UNITE,
    )[0]!;
    expect(g.confondus).toBe(false);
    expect(figureDe(g, 2)).toBe("pastille");
    expect(pastilleEstLien(g, 2)).toBe(false);
    expect(figureDe(g, ZOOM_MAX)).toBe("couronne");
    expect(pastilleEstLien(g, ZOOM_MAX)).toBe(true);
  });

  it("une couronne et un point voisin qui se recouvriraient sont fusionnés", () => {
    const pts = [
      ...Array.from({ length: 6 }, (_, i) => pt(`p${i}`, 660, 560, "Lyon")),
      pt("s", 610, 590, "Saint-Étienne"),
    ];
    expect(regrouper(pts, 2, UNITE)).toHaveLength(1);
    expect(regrouper(pts, 8, UNITE)).toHaveLength(2);
  });

  it("annonce d'une pastille", () => {
    expect(libellePastille(3, "Lyon")).toBe("3 collaborateurs autour de Lyon");
    expect(libellePastille(1, "")).toBe("1 collaborateur");
  });
});

describe("noms de villes par paliers, sans chevauchement (logique pure)", () => {
  const cadre = { x: 0, y: 0, l: 400, h: 400 };
  const c = (id: string, poids: number, palier: 1 | 2 | 4, x: number, y = 10) => ({
    id,
    poids,
    palier,
    rect: { x, y, l: 60, h: 16 },
  });

  it("le siège toujours ; petit écran : grandes villes à ×2, toutes à ×4", () => {
    expect(palierEtiquette({ siege: true, grande: false, etroit: true })).toBe(1);
    expect(palierEtiquette({ grande: true, etroit: true })).toBe(2);
    expect(palierEtiquette({ grande: false, etroit: true })).toBe(4);
    expect(palierEtiquette({ grande: true, etroit: false })).toBe(1);
  });

  it("deux noms qui se recouvrent : le moins important est masqué", () => {
    const vus = choisirEtiquettes([c("petit", 1, 1, 100), c("grand", 5, 1, 120)], 1, cadre);
    expect([...vus]).toEqual(["grand"]);
  });

  it("un nom d'un palier supérieur, hors du cadre ou sous les commandes n'est pas montré", () => {
    const cands = [c("x4", 9, 4, 10), c("dehors", 9, 1, 380), c("ok", 1, 1, 200, 200)];
    expect([...choisirEtiquettes(cands, 2, cadre)]).toEqual(["ok"]);
    expect([...choisirEtiquettes(cands, 2, cadre, [{ x: 190, y: 190, l: 100, h: 60 }])]).toEqual(
      [],
    );
    expect(choisirEtiquettes(cands, 4, cadre).has("x4")).toBe(true);
  });
});

// ── L'îlot dans une scène minimale (même contrat que le rendu du serveur) ─────────────────────────────────────
function Scene({ points }: { points: PointZoom[] }) {
  return (
    <section data-zone-zoom="">
      <div className="cfu-scene" data-cadre-carte="">
        <div className="cfu-calque" data-calque="">
          <svg viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`} />
          <div className="couche">
            {points.map((p) => (
              <div key={p.id} className="pt" data-point={p.id} style={{ left: "10%", top: "20%" }}>
                <a className="dot" href={`/fr/equipe/${p.id}`}>
                  {p.id}
                </a>
                <span className="vl">{p.lieu}</span>
              </div>
            ))}
          </div>
          <div data-pastilles="" />
        </div>
        <ZoomCarte points={points} />
      </div>
    </section>
  );
}

const POINTS = [
  pt("ana", 500, 500, "Lyon"),
  pt("bob", 530, 500, "Vienne"),
  pt("zoe", 150, 250, "Brest"),
];

function monter(points: PointZoom[] = POINTS) {
  const r = render(<Scene points={points} />);
  const scene = r.container.querySelector<HTMLElement>("[data-cadre-carte]")!;
  const calque = r.container.querySelector<HTMLElement>("[data-calque]")!;
  const zone = r.container.querySelector<HTMLElement>("[data-zone-zoom]")!;
  const bouton = (nom: string | RegExp) => screen.getByRole("button", { name: nom });
  return { ...r, scene, calque, zone, bouton };
}

describe("îlot de zoom : calque, boutons, clavier", () => {
  it("à l'arrivée : rien ne bouge (identité), trois boutons de 44 px nommés, états désactivés", () => {
    const { scene, calque, bouton } = monter();
    expect(calque.style.transform).toBe("");
    expect(scene.dataset.niveau).toBe("1");
    expect(bouton("Zoomer").getAttribute("aria-disabled")).toBe("false");
    expect(bouton("Dézoomer").getAttribute("aria-disabled")).toBe("true");
    expect(bouton(/^Recentrer/).getAttribute("aria-disabled")).toBe("true");
    expect(scene.querySelector("[data-niveau-affiche]")!.textContent).toBe("×1");
    expect(CSS_SCENE).toMatch(/\.cfu-btn\{[^}]*width:44px;height:44px/);
  });

  it("« + » passe de palier en palier en transformant le CALQUE ; le viewBox ne change jamais", () => {
    const { scene, calque, bouton } = monter();
    const viewBox = calque.querySelector("svg")!.getAttribute("viewBox");
    for (const k of [2, 4, 8]) {
      fireEvent.click(bouton("Zoomer"));
      expect(calque.style.transform).toContain(`scale(${k}.0000)`);
      expect(scene.style.getPropertyValue("--zk")).toBe(`${k}.0000`);
      expect(scene.dataset.niveau).toBe(String(k));
      expect(scene.querySelector("[data-niveau-affiche]")!.textContent).toBe(`×${k}`);
    }
    expect(bouton("Zoomer").getAttribute("aria-disabled")).toBe("true");
    expect(calque.querySelector("svg")!.getAttribute("viewBox")).toBe(viewBox);
    // `will-change` ne reste pas posé après le geste : le calque est redessiné net.
    expect(calque.style.willChange).toBe("");
  });

  it("« Recentrer » rend exactement l'identité ; « − » redescend d'un palier", () => {
    const { scene, calque, bouton } = monter();
    fireEvent.click(bouton("Zoomer"));
    fireEvent.click(bouton("Zoomer"));
    fireEvent.click(bouton("Dézoomer"));
    expect(calque.style.transform).toContain("scale(2.0000)");
    fireEvent.click(bouton(/^Recentrer/));
    expect(calque.style.transform).toBe("");
    expect(scene.style.getPropertyValue("--zk")).toBe("");
    expect(scene.hasAttribute("data-zoome")).toBe(false);
    expect(bouton(/^Recentrer/).getAttribute("aria-disabled")).toBe("true");
  });

  it("clavier : + − 0 et flèches ; Tab n'est jamais capté", () => {
    const { scene, calque } = monter();
    expect(fireEvent.keyDown(scene, { key: "ArrowLeft" })).toBe(true); // non zoomée : la page garde ses flèches
    fireEvent.keyDown(scene, { key: "+" });
    expect(calque.style.transform).toContain("scale(2.0000)");
    const avant = calque.style.transform;
    expect(fireEvent.keyDown(scene, { key: "ArrowRight" })).toBe(false);
    expect(calque.style.transform).not.toBe(avant);
    expect(fireEvent.keyDown(scene, { key: "Tab" })).toBe(true);
    fireEvent.keyDown(scene, { key: "-" });
    expect(calque.style.transform).toBe("");
    fireEvent.keyDown(scene, { key: "+" });
    fireEvent.keyDown(scene, { key: "0" });
    expect(calque.style.transform).toBe("");
  });

  it("CARTE-8 : le cadre n'a ni tabindex, ni role, ni aria-label ; les flèches marchent depuis un bouton", () => {
    const { scene, calque, bouton } = monter();
    fireEvent.click(bouton("Zoomer"));
    for (const a of ["tabindex", "role", "aria-label"]) expect(scene.hasAttribute(a)).toBe(false);
    const avant = calque.style.transform;
    bouton("Zoomer").focus();
    expect(fireEvent.keyDown(bouton("Zoomer"), { key: "ArrowLeft" })).toBe(false);
    expect(calque.style.transform).not.toBe(avant);
  });
});

describe("îlot de zoom : le focus ne se perd jamais (WCAG 2.4.3)", () => {
  /** Une touche là où est vraiment le focus, comme au clavier : sur <body>, la carte ne l'entend pas. */
  const touche = (key: string) => fireEvent.keyDown(document.activeElement!, { key });

  it("clavier : « + » trois fois (×8) puis « 0 » : vue d'ensemble, le focus reste sur le bouton", () => {
    const { calque, bouton } = monter();
    const plus = bouton("Zoomer");
    plus.focus();
    for (let i = 0; i < 3; i += 1) touche("+");
    expect(calque.style.transform).toContain("scale(8.0000)");
    expect(plus.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(plus);
    touche("0");
    expect(calque.style.transform).toBe("");
    expect(screen.getByRole("status").textContent).toBe("Vue d'ensemble");
    expect(document.activeElement).toBe(plus);
  });

  it("« Recentrer » et « Dézoomer » gardent le focus revenus à ×1 ; les touches répondent encore", () => {
    const { calque, bouton } = monter();
    for (const nom of [/^Recentrer/, "Dézoomer"]) {
      fireEvent.click(bouton("Zoomer"));
      const b = bouton(nom);
      b.focus();
      fireEvent.click(b);
      expect(calque.style.transform).toBe("");
      expect(b.getAttribute("aria-disabled")).toBe("true");
      expect(document.activeElement).toBe(b);
      touche("+");
      expect(calque.style.transform).toContain("scale(2.0000)");
      touche("0");
    }
  });

  it("jamais l'attribut `disabled` ; un clic sur un bouton grisé ne fait rien ; l'aspect grisé suit aria-disabled", () => {
    const { calque, bouton, container } = monter();
    fireEvent.click(bouton("Dézoomer"));
    fireEvent.click(bouton(/^Recentrer/));
    expect(calque.style.transform).toBe("");
    for (let i = 0; i < 3; i += 1) fireEvent.click(bouton("Zoomer"));
    fireEvent.keyDown(bouton("Zoomer"), { key: "ArrowLeft" });
    const avant = calque.style.transform;
    fireEvent.click(bouton("Zoomer"));
    expect(calque.style.transform).toBe(avant);
    expect(container.querySelectorAll("button[disabled]")).toHaveLength(0);
    expect(CSS_SCENE).toContain('.cfu-btn[aria-disabled="true"]{opacity:.38');
    expect(CSS_SCENE).not.toContain(":disabled");
  });
});

describe("îlot de zoom : « + » pendant une animation", () => {
  it("vise les points de la vue d'arrivée, pas ceux de la vue en mouvement", () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "performance",
      ],
    });
    const mouvementReduit = window.matchMedia;
    const sansReduction = (q: string) => ({ ...mouvementReduit(q), matches: false });
    const espion = vi
      .spyOn(window, "matchMedia")
      .mockImplementation(sansReduction as typeof window.matchMedia);
    try {
      // Deux villes à égalité : la première de la liste est loin, le siège est à côté de la seconde.
      const points = [pt("tom", 300, 400, "Tours"), pt("ana", 660, 560, "Lyon")];
      const { container } = render(
        <div data-cadre-carte="">
          <div data-calque="">
            <div data-siege="" data-x="660" data-y="560" />
            <div data-pastilles="" />
          </div>
          <ZoomCarte points={points} />
        </div>,
      );
      const calque = container.querySelector<HTMLElement>("[data-calque]")!;
      const plus = screen.getByRole("button", { name: "Zoomer" });
      const avancer = (ms: number) =>
        act(() => {
          vi.advanceTimersByTime(ms);
        });
      fireEvent.click(plus);
      avancer(50);
      // En plein mouvement : ni la vue d'ensemble, ni ×2. Tours est encore à l'écran (k sous 1,8).
      const k = Number(/scale\(([\d.]+)\)/.exec(calque.style.transform)?.[1]);
      expect(k).toBeGreaterThan(1);
      expect(k).toBeLessThan(1.8);
      fireEvent.click(plus);
      avancer(1000);
      // ×4 centré sur Lyon, au centre du calque ; pas sur Tours.
      const [, tx, ty] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(4\.0000\)/
        .exec(calque.style.transform)!
        .map(Number);
      expect(Math.abs(tx! + 660 * UNITE * 4 - L / 2)).toBeLessThan(2);
      expect(Math.abs(ty! + 560 * UNITE * 4 - H / 2)).toBeLessThan(2);
    } finally {
      espion.mockRestore();
    }
  });
});

describe("îlot de zoom : molette, double-clic, glisser", () => {
  /** La zone de zoom occupe un vrai rectangle à l'écran ; `haut` la déplace (la page a défilé). */
  const placerZone = (zone: HTMLElement, haut = 0) => {
    zone.getBoundingClientRect = () =>
      ({ left: 0, top: haut, right: 800, bottom: haut + 600, width: 800, height: 600 }) as DOMRect;
  };
  const attendre = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  it("molette SANS Ctrl : la page défile (rien n'est capté) ; le voile n'arrive que si le curseur RESTE sur la carte", () => {
    vi.useFakeTimers();
    const { zone, calque, scene } = monter();
    placerZone(zone);
    const voile = scene.querySelector<HTMLElement>("[data-voile]")!;
    expect(fireEvent.wheel(zone, { deltaY: 120, clientX: 400, clientY: 300 })).toBe(true);
    expect(calque.style.transform).toBe("");
    // Rien tout de suite : la molette tourne encore peut-être.
    expect(voile.hasAttribute("data-vu")).toBe(false);
    attendre(200);
    fireEvent.wheel(zone, { deltaY: 120, clientX: 400, clientY: 300 });
    attendre(200);
    // 400 ms après le premier cran, mais 200 ms seulement après le dernier : toujours rien.
    expect(voile.hasAttribute("data-vu")).toBe(false);
    attendre(150);
    expect(voile.hasAttribute("data-vu")).toBe(true);
    expect(voile.textContent).toMatch(/(Ctrl|⌘) \+ molette pour zoomer/);
    attendre(1500);
    expect(voile.hasAttribute("data-vu")).toBe(false);
  });

  it("simple défilement de la page : la carte est passée sous le curseur puis repartie, le voile ne clignote pas", () => {
    vi.useFakeTimers();
    const { zone, scene } = monter();
    placerZone(zone);
    const voile = scene.querySelector<HTMLElement>("[data-voile]")!;
    for (let i = 0; i < 6; i += 1) {
      fireEvent.wheel(zone, { deltaY: 120, clientX: 400, clientY: 300 });
      expect(voile.hasAttribute("data-vu")).toBe(false);
      attendre(60);
    }
    // La page a défilé : la carte n'est plus sous le curseur quand la molette s'arrête.
    placerZone(zone, -900);
    attendre(2000);
    expect(voile.hasAttribute("data-vu")).toBe(false);
  });

  it("voile de la molette : une seule fois par passage du curseur sur la carte", () => {
    vi.useFakeTimers();
    const { zone, scene } = monter();
    placerZone(zone);
    const voile = scene.querySelector<HTMLElement>("[data-voile]")!;
    const molette = () => {
      fireEvent.wheel(zone, { deltaY: 120, clientX: 400, clientY: 300 });
      attendre(350);
    };
    molette();
    expect(voile.hasAttribute("data-vu")).toBe(true);
    attendre(1500);
    molette();
    expect(voile.hasAttribute("data-vu")).toBe(false);
    // Le curseur sort puis revient : nouveau passage.
    fireEvent.pointerLeave(zone);
    molette();
    expect(voile.hasAttribute("data-vu")).toBe(true);
  });

  it("Ctrl + molette juste après une molette seule : on zoome, le voile ne vient pas par-dessus", () => {
    vi.useFakeTimers();
    const { zone, calque, scene } = monter();
    placerZone(zone);
    fireEvent.wheel(zone, { deltaY: 120, clientX: 400, clientY: 300 });
    fireEvent.wheel(zone, { deltaY: -120, ctrlKey: true, clientX: 400, clientY: 300 });
    attendre(1000);
    expect(calque.style.transform).toContain("scale(2.0000)");
    expect(scene.querySelector("[data-voile]")!.hasAttribute("data-vu")).toBe(false);
  });

  it("Ctrl + molette : un cran = un palier, la page ne défile pas", () => {
    const { zone, calque } = monter();
    expect(fireEvent.wheel(zone, { deltaY: -120, ctrlKey: true })).toBe(false);
    expect(calque.style.transform).toContain("scale(2.0000)");
    fireEvent.wheel(zone, { deltaY: 120, ctrlKey: true });
    expect(calque.style.transform).toBe("");
  });

  it("pincement du pavé tactile (Ctrl + petits écarts) : zoom continu, puis retour à la vue d'ensemble sous ×1,05", async () => {
    const { zone, calque } = monter();
    fireEvent.wheel(zone, { deltaY: -2.5, ctrlKey: true });
    expect(calque.style.transform).toContain("scale(1.02");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 220));
    });
    expect(calque.style.transform).toBe("");
  });

  it("double-clic : palier suivant sous le point ; jamais sur un lien", () => {
    const { zone, calque, container } = monter();
    fireEvent.dblClick(container.querySelector("a.dot")!);
    expect(calque.style.transform).toBe("");
    fireEvent.dblClick(zone, { clientX: 100, clientY: 100 });
    expect(calque.style.transform).toContain("scale(2.0000)");
  });

  it("glisser déplace la carte zoomée, et le clic qui suit n'ouvre pas de fiche", () => {
    const { zone, calque, bouton } = monter();
    fireEvent.click(bouton("Zoomer"));
    const avant = calque.style.transform;
    fireEvent.pointerDown(zone, { pointerId: 1, button: 0, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: 260, clientY: 280 });
    expect(zone.hasAttribute("data-glisse")).toBe(true);
    fireEvent.pointerUp(zone, { pointerId: 1, clientX: 260, clientY: 280 });
    expect(zone.hasAttribute("data-glisse")).toBe(false);
    expect(calque.style.transform).not.toBe(avant);
    expect(fireEvent.click(zone)).toBe(false);
  });

  it("glisser : le pointeur est capturé au premier mouvement, puis libéré au lâcher (et à l'annulation)", () => {
    const { zone, bouton } = monter();
    const tenus = new Set<number>();
    const capturer = vi.fn((id: number) => void tenus.add(id));
    const liberer = vi.fn((id: number) => void tenus.delete(id));
    Object.assign(zone, {
      setPointerCapture: capturer,
      releasePointerCapture: liberer,
      hasPointerCapture: (id: number) => tenus.has(id),
    });
    fireEvent.click(bouton("Zoomer"));
    fireEvent.pointerDown(zone, { pointerId: 7, button: 0, clientX: 300, clientY: 300 });
    // Un appui sans mouvement ne capture rien : un clic reste un clic.
    expect(capturer).not.toHaveBeenCalled();
    fireEvent.pointerMove(zone, { pointerId: 7, clientX: 280, clientY: 290 });
    fireEvent.pointerMove(zone, { pointerId: 7, clientX: 260, clientY: 280 });
    expect(capturer).toHaveBeenCalledTimes(1);
    expect(capturer).toHaveBeenCalledWith(7);
    expect(tenus.has(7)).toBe(true);
    fireEvent.pointerUp(zone, { pointerId: 7, clientX: 260, clientY: 280 });
    expect(liberer).toHaveBeenCalledWith(7);
    expect(tenus.size).toBe(0);
    expect(zone.hasAttribute("data-glisse")).toBe(false);

    // Geste annulé par le navigateur : même libération.
    fireEvent.pointerDown(zone, { pointerId: 9, button: 0, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(zone, { pointerId: 9, clientX: 250, clientY: 300 });
    expect(tenus.has(9)).toBe(true);
    fireEvent.pointerCancel(zone, { pointerId: 9, clientX: 250, clientY: 300 });
    expect(tenus.size).toBe(0);
    expect(zone.hasAttribute("data-glisse")).toBe(false);
  });

  it("un autre pointeur ne déplace ni ne termine le glissement en cours", () => {
    const { zone, calque, bouton } = monter();
    fireEvent.click(bouton("Zoomer"));
    fireEvent.pointerDown(zone, { pointerId: 1, button: 0, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: 260, clientY: 280 });
    const pendant = calque.style.transform;
    fireEvent.pointerMove(zone, { pointerId: 2, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(zone, { pointerId: 2, clientX: 10, clientY: 10 });
    expect(calque.style.transform).toBe(pendant);
    expect(zone.hasAttribute("data-glisse")).toBe(true);
  });

  it("démontage juste après un glissement : aucun minuteur ne reste en attente", () => {
    vi.useFakeTimers();
    const { zone, bouton, unmount } = monter();
    fireEvent.click(bouton("Zoomer"));
    fireEvent.pointerDown(zone, { pointerId: 1, button: 0, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: 260, clientY: 280 });
    fireEvent.pointerUp(zone, { pointerId: 1, clientX: 260, clientY: 280 });
    fireEvent.wheel(zone, { deltaY: 120 });
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("non zoomée, glisser ne capte rien (la page reste libre)", () => {
    const { zone, calque } = monter();
    fireEvent.pointerDown(zone, { pointerId: 1, button: 0, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: 200, clientY: 200 });
    expect(zone.hasAttribute("data-glisse")).toBe(false);
    expect(calque.style.transform).toBe("");
  });
});

describe("îlot de zoom : tactile", () => {
  const voileDe = (scene: HTMLElement) => scene.querySelector<HTMLElement>("[data-voile]")!;

  it("pincement à deux doigts : zoom continu, ancré entre les doigts, la page ne bouge pas", () => {
    const { zone, calque, scene } = monter();
    // Deux doigts écartés de 100 px, milieu en (250, 300).
    const debut = toucher(zone, "touchstart", [
      [200, 300],
      [300, 300],
    ]);
    expect(debut.defaultPrevented).toBe(true);
    // Écartés de 200 px autour du même milieu : ×2, le point sous le milieu n'a pas bougé.
    const ecart = toucher(zone, "touchmove", [
      [150, 300],
      [350, 300],
    ]);
    expect(ecart.defaultPrevented).toBe(true);
    expect(calque.style.transform).toBe("translate(-250.00px, -300.00px) scale(2.0000)");
    expect(scene.style.getPropertyValue("--zk")).toBe("2.0000");
    // Écart intermédiaire : le zoom suit les doigts, sans attendre un palier.
    toucher(zone, "touchmove", [
      [175, 300],
      [325, 300],
    ]);
    expect(calque.style.transform).toContain("scale(1.5000)");
    toucher(zone, "touchmove", [
      [150, 300],
      [350, 300],
    ]);
    toucher(zone, "touchend", [], {
      leves: [
        [150, 300],
        [350, 300],
      ],
    });
    expect(calque.style.transform).toBe("translate(-250.00px, -300.00px) scale(2.0000)");
    expect(scene.hasAttribute("data-zoome")).toBe(true);
    expect(calque.style.willChange).toBe("");
  });

  it("pincement refermé sous la vue d'ensemble : retour exact à l'identité au lâcher", () => {
    const { zone, calque } = monter();
    toucher(zone, "touchstart", [
      [150, 300],
      [350, 300],
    ]);
    toucher(zone, "touchmove", [
      [200, 300],
      [300, 300],
    ]);
    expect(calque.style.transform).toMatch(/scale\(0\.\d+\)/);
    toucher(zone, "touchend", []);
    expect(calque.style.transform).toBe("");
  });

  it("déplacement à deux doigts : la carte zoomée suit les doigts, sans changer d'échelle", () => {
    const { zone, calque, bouton } = monter();
    fireEvent.click(bouton("Zoomer"));
    // « + » se centre sur la zone la plus fournie, pas sur le milieu de la carte.
    expect(calque.style.transform).toBe("translate(-297.00px, -291.00px) scale(2.0000)");
    toucher(zone, "touchstart", [
      [200, 300],
      [300, 300],
    ]);
    const glisse = toucher(zone, "touchmove", [
      [160, 270],
      [260, 270],
    ]);
    expect(glisse.defaultPrevented).toBe(true);
    expect(calque.style.transform).toBe("translate(-337.00px, -321.00px) scale(2.0000)");
    toucher(zone, "touchend", []);
    expect(calque.style.transform).toBe("translate(-337.00px, -321.00px) scale(2.0000)");
  });

  it("deux doigts au-delà du bord : la carte résiste, puis revient dans ses bornes au lâcher", () => {
    const { zone, calque, bouton } = monter();
    fireEvent.click(bouton("Zoomer"));
    toucher(zone, "touchstart", [
      [200, 300],
      [300, 300],
    ]);
    toucher(zone, "touchmove", [
      [700, 300],
      [800, 300],
    ]);
    const tx = Number(/translate\((-?[\d.]+)px/.exec(calque.style.transform)![1]);
    // Demandé : -297 + 500 = 203 px au-delà du bord gauche ; obtenu : un dépassement réduit.
    expect(tx).toBeGreaterThan(0);
    expect(tx).toBeLessThan(203);
    toucher(zone, "touchend", []);
    expect(calque.style.transform).toBe("translate(0.00px, -291.00px) scale(2.0000)");
  });

  it("double-toucher : palier suivant sous le doigt ; jamais sur un lien, ni deux touchers éloignés ou lents", () => {
    const { zone, calque, container } = monter();
    const toucherBref = (cible: Element, x: number, y: number, t: number) => {
      const debut = toucher(cible, "touchstart", [[x, y]], { t });
      toucher(cible, "touchend", [], { t: t + 60, leves: [[x, y]] });
      return debut;
    };
    // Sur un lien : le lien garde ses deux touchers.
    const lien = container.querySelector("a.dot")!;
    toucherBref(lien, 100, 100, 0);
    toucherBref(lien, 100, 100, 200);
    expect(calque.style.transform).toBe("");
    // Deux touchers trop éloignés l'un de l'autre.
    toucherBref(zone, 100, 100, 1000);
    toucherBref(zone, 200, 100, 1200);
    expect(calque.style.transform).toBe("");
    // Deux touchers trop espacés dans le temps.
    toucherBref(zone, 100, 100, 3000);
    toucherBref(zone, 100, 100, 3600);
    expect(calque.style.transform).toBe("");
    // Double-toucher : ×2, ancré sous le doigt.
    toucherBref(zone, 100, 100, 5000);
    expect(toucherBref(zone, 104, 98, 5200).defaultPrevented).toBe(false);
    expect(calque.style.transform).toBe("translate(-104.00px, -98.00px) scale(2.0000)");
    // Encore : ×4, puis ×8, puis plus rien (zoom maximal).
    toucherBref(zone, 104, 98, 6000);
    toucherBref(zone, 104, 98, 6200);
    expect(calque.style.transform).toContain("scale(4.0000)");
    toucherBref(zone, 104, 98, 7000);
    toucherBref(zone, 104, 98, 7200);
    expect(calque.style.transform).toContain("scale(8.0000)");
    const auMax = calque.style.transform;
    toucherBref(zone, 104, 98, 8000);
    toucherBref(zone, 104, 98, 8200);
    expect(calque.style.transform).toBe(auMax);
  });

  it("un doigt ne capte JAMAIS le défilement de la page : ni à la vue d'ensemble, ni carte zoomée", () => {
    const { zone, calque, scene, bouton } = monter();
    const unDoigt = () => [
      toucher(zone, "touchstart", [[300, 300]], { t: 0 }),
      toucher(zone, "touchmove", [[300, 260]], { t: 40 }),
      toucher(zone, "touchmove", [[300, 180]], { t: 80 }),
      toucher(zone, "touchend", [], { t: 120, leves: [[300, 180]] }),
    ];
    for (const e of unDoigt()) expect(e.defaultPrevented).toBe(false);
    expect(calque.style.transform).toBe("");
    // Vue d'ensemble : aucun voile, la page défile simplement.
    expect(voileDe(scene).hasAttribute("data-vu")).toBe(false);

    fireEvent.click(bouton("Zoomer"));
    const zoomee = calque.style.transform;
    for (const e of unDoigt()) expect(e.defaultPrevented).toBe(false);
    expect(calque.style.transform).toBe(zoomee);
  });

  it("voile « Deux doigts » : un doigt qui glisse sur la carte ZOOMÉE dit comment la déplacer, 1,5 s", () => {
    vi.useFakeTimers();
    const { zone, scene, bouton } = monter();
    fireEvent.click(bouton("Zoomer"));
    toucher(zone, "touchstart", [[300, 300]]);
    // Un simple tremblement du doigt ne montre rien.
    toucher(zone, "touchmove", [[304, 305]]);
    expect(voileDe(scene).hasAttribute("data-vu")).toBe(false);
    toucher(zone, "touchmove", [[300, 340]]);
    expect(voileDe(scene).hasAttribute("data-vu")).toBe(true);
    expect(voileDe(scene).textContent).toBe("Deux doigts pour déplacer la carte");
    expect(voileDe(scene).getAttribute("aria-hidden")).toBe("true");
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(voileDe(scene).hasAttribute("data-vu")).toBe(false);
    // Le second doigt arrive : le voile s'efface tout de suite.
    toucher(zone, "touchstart", [[300, 300]]);
    toucher(zone, "touchmove", [[300, 340]]);
    expect(voileDe(scene).hasAttribute("data-vu")).toBe(true);
    toucher(zone, "touchstart", [
      [300, 340],
      [400, 340],
    ]);
    expect(voileDe(scene).hasAttribute("data-vu")).toBe(false);
  });

  it("lever un doigt pendant un pincement : la carte reste où elle est, le doigt restant glisse sans la déplacer", () => {
    const { zone, calque, scene } = monter();
    toucher(zone, "touchstart", [
      [200, 300],
      [300, 300],
    ]);
    toucher(zone, "touchmove", [
      [150, 300],
      [350, 300],
    ]);
    // Un doigt se lève : fin du pincement, la vue est posée.
    toucher(zone, "touchend", [[150, 300]], { leves: [[350, 300]] });
    const posee = calque.style.transform;
    expect(posee).toBe("translate(-250.00px, -300.00px) scale(2.0000)");
    expect(calque.style.willChange).toBe("");
    // Le doigt restant glisse : la carte ne saute pas, rien n'est capté, aucun voile ne clignote.
    const suite = [
      toucher(zone, "touchmove", [[150, 240]], { t: 50 }),
      toucher(zone, "touchmove", [[150, 120]], { t: 90 }),
      toucher(zone, "touchend", [], { t: 130, leves: [[150, 120]] }),
    ];
    for (const e of suite) expect(e.defaultPrevented).toBe(false);
    expect(calque.style.transform).toBe(posee);
    expect(voileDe(scene).hasAttribute("data-vu")).toBe(false);
    // Et ce lever de doigt ne compte pas comme le premier toucher d'un double-toucher.
    toucher(zone, "touchstart", [[150, 120]], { t: 200 });
    toucher(zone, "touchend", [], { t: 240, leves: [[150, 120]] });
    expect(calque.style.transform).toBe(posee);
  });

  it("le second doigt revient après un lever : le pincement reprend de la vue posée, sans saut", () => {
    const { zone, calque } = monter();
    toucher(zone, "touchstart", [
      [200, 300],
      [300, 300],
    ]);
    toucher(zone, "touchmove", [
      [150, 300],
      [350, 300],
    ]);
    toucher(zone, "touchend", [[150, 300]], { leves: [[350, 300]] });
    toucher(zone, "touchstart", [
      [150, 300],
      [250, 300],
    ]);
    expect(calque.style.transform).toBe("translate(-250.00px, -300.00px) scale(2.0000)");
    toucher(zone, "touchmove", [
      [100, 300],
      [300, 300],
    ]);
    expect(calque.style.transform).toContain("scale(4.0000)");
  });

  it("geste tactile annulé par le navigateur : la carte revient dans ses bornes, rien ne reste en cours", () => {
    const { zone, calque } = monter();
    toucher(zone, "touchstart", [
      [200, 300],
      [300, 300],
    ]);
    toucher(zone, "touchmove", [
      [150, 300],
      [350, 300],
    ]);
    toucher(zone, "touchcancel", []);
    expect(calque.style.transform).toBe("translate(-250.00px, -300.00px) scale(2.0000)");
    expect(calque.style.willChange).toBe("");
    // Un doigt seul ensuite : plus aucun pincement en cours.
    expect(toucher(zone, "touchmove", [[10, 10]]).defaultPrevented).toBe(false);
    expect(calque.style.transform).toBe("translate(-250.00px, -300.00px) scale(2.0000)");
  });
});

describe("îlot de zoom : événements `gesture*` de Safari", () => {
  const geste = (cible: Element, type: string, scale: number): Event => {
    const e = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(e, { scale, clientX: 250, clientY: 300 });
    act(() => {
      cible.dispatchEvent(e);
    });
    return e;
  };

  it("pavé tactile (aucun doigt sur l'écran) : zoom continu, puis relâchement", () => {
    const { zone, calque } = monter();
    geste(zone, "gesturestart", 1);
    expect(geste(zone, "gesturechange", 2).defaultPrevented).toBe(true);
    expect(calque.style.transform).toContain("scale(2.0000)");
    expect(calque.style.willChange).toBe("transform");
    geste(zone, "gestureend", 2);
    expect(calque.style.willChange).toBe("");
    expect(calque.style.transform).toContain("scale(2.0000)");
  });

  it("iOS : `touch*` ET `gesture*` pour le même pincement, un seul suivi agit et un seul relâchement a lieu", () => {
    const { zone, calque, scene } = monter();
    // Chaque relâchement range la scène, qui écrit alors `--lv` : c'est ce qu'on compte.
    const ecrire = vi.spyOn(scene.style, "setProperty");
    const rangements = () => ecrire.mock.calls.filter(([nom]) => nom === "--lv").length;
    toucher(zone, "touchstart", [
      [200, 300],
      [300, 300],
    ]);
    geste(zone, "gesturestart", 1);
    toucher(zone, "touchmove", [
      [150, 300],
      [350, 300],
    ]);
    const suivi = calque.style.transform;
    expect(suivi).toBe("translate(-250.00px, -300.00px) scale(2.0000)");
    // Le geste demande une autre échelle : la carte reste au suivi tactile, la page ne zoome pas.
    expect(geste(zone, "gesturechange", 3).defaultPrevented).toBe(true);
    expect(calque.style.transform).toBe(suivi);
    // Fin du geste avant celle des doigts : rien n'est relâché.
    const avant = rangements();
    geste(zone, "gestureend", 3);
    expect(rangements()).toBe(avant);
    expect(calque.style.willChange).toBe("transform");
    // Les doigts se lèvent : LE relâchement ; un `gestureend` arrivé après n'en fait pas un second.
    toucher(zone, "touchend", []);
    expect(rangements()).toBe(avant + 1);
    expect(calque.style.willChange).toBe("");
    geste(zone, "gesturechange", 3);
    geste(zone, "gestureend", 3);
    expect(rangements()).toBe(avant + 1);
    expect(calque.style.transform).toBe(suivi);
  });
});

/** Scène dont une ville n'a AUCUN point rendu par le serveur : seulement son lien « +N » vers la liste. */
function SceneSansPoint({
  points,
  plus,
  ancreListes,
}: {
  points: PointZoom[];
  plus: string;
  ancreListes?: string;
}) {
  return (
    <section data-zone-zoom="">
      <div className="cfu-scene" data-cadre-carte="">
        <div className="cfu-calque" data-calque="">
          <svg viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`} />
          <div className="couche">
            <a className="bulle2" href={`#${points[0]!.ancre}`} data-plus="">
              {plus}
            </a>
          </div>
          <div data-pastilles="" />
        </div>
        <ZoomCarte points={points} ancreListes={ancreListes} />
      </div>
    </section>
  );
}

describe("îlot de zoom : ville sans point rendu par le serveur (« +N »)", () => {
  const actives = (c: HTMLElement) =>
    c.querySelectorAll<HTMLElement>(".cfu-groupe:not([data-inactif]) [data-pastille]");

  it("à ×1 le lien « +N » du serveur mène à la liste ; l'îlot n'ajoute ni ne retire rien", () => {
    const trois = Array.from({ length: 3 }, (_, i) => pt(`m${i}`, 520, 250, "Paris"));
    const { container } = render(<SceneSansPoint points={trois} plus="+3" />);
    const lien = container.querySelector<HTMLAnchorElement>("a[data-plus]")!;
    expect(lien.getAttribute("href")).toBe("#liste-Paris");
    expect(lien.textContent).toBe("+3");
    expect(actives(container)).toHaveLength(0);
    expect(container.querySelectorAll("[data-point]")).toHaveLength(0);
  });

  it("même ville, trois personnes sans point : jamais de couronne vide, une pastille LIEN à chaque palier jusqu'à ×8", () => {
    const trois = Array.from({ length: 3 }, (_, i) => pt(`m${i}`, 520, 250, "Paris"));
    const { container } = render(<SceneSansPoint points={trois} plus="+3" />);
    for (const k of [2, 4, 8]) {
      fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
      const [pastille, ...autres] = [...actives(container)];
      expect(autres).toHaveLength(0);
      expect(pastille!.tagName).toBe("A");
      expect(pastille!.getAttribute("href")).toBe("#liste-Paris");
      expect(pastille!.textContent).toBe("3");
      expect(pastille!.getAttribute("aria-label")).toBe(
        "3 collaborateurs autour de Paris : voir la liste",
      );
      expect(pastille!.hasAttribute("tabindex")).toBe(false);
      // Aucune couronne : ses membres n'auraient aucun point à y poser.
      expect(
        container.querySelector('.cfu-groupe:not([data-inactif])[data-groupe="couronne"]'),
      ).toBeNull();
      expect(container.querySelector<HTMLElement>("[data-cadre-carte]")!.dataset.niveau).toBe(
        String(k),
      );
    }
    expect(screen.getByRole("button", { name: "Zoomer" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
  });

  it("villes voisines sans point : bouton « zoomer sur ce groupe » tant qu'un zoom peut les séparer, lien vers les listes au zoom maximal", () => {
    const voisins = [pt("a", 500, 500, "Lyon"), pt("b", 503, 500, "Villeurbanne")];
    const { container } = render(
      <SceneSansPoint points={voisins} plus="+2" ancreListes="listes-z" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    const aDeux = actives(container)[0]!;
    expect(aDeux.tagName).toBe("BUTTON");
    expect(aDeux.getAttribute("aria-label")).toContain("zoomer sur ce groupe");
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    // ×8 : plus rien ne peut les séparer et ils n'ont pas de point : la pastille ouvre la section des listes
    // (CARTE-8), jamais la liste d'une seule des deux villes.
    const auMax = actives(container);
    expect(auMax).toHaveLength(1);
    expect(auMax[0]!.tagName).toBe("A");
    expect(auMax[0]!.getAttribute("href")).toBe("#listes-z");
    expect(auMax[0]!.textContent).toBe("2");
  });

  it("carte sans listes : la pastille mène à la liste de la page qui la porte", () => {
    const sept = Array.from({ length: 7 }, (_, i) => pt(`m${i}`, 520, 250, "Paris"));
    const { container } = render(
      <div data-cadre-carte="">
        <div data-calque="">
          <div data-pastilles="" />
        </div>
        <ZoomCarte points={sept} pageListes="/fr/equipe" />
      </div>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    expect(actives(container)[0]!.getAttribute("href")).toBe("/fr/equipe#liste-Paris");
  });

  it("CARTE-8 : plusieurs villes, page sans section de listes : aucun lien vers une seule des villes", () => {
    const voisins = [pt("a", 500, 500, "Lyon"), pt("b", 503, 500, "Villeurbanne")];
    const { container } = render(<SceneSansPoint points={voisins} plus="+2" />);
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    expect(actives(container)).toHaveLength(1);
    expect(actives(container)[0]!.tagName).toBe("BUTTON");
  });

  it("une personne seule sans point : une pastille « 1 » qui mène à la liste, jamais un point fantôme", () => {
    const { container } = render(
      <SceneSansPoint points={[pt("seule", 300, 300, "Tours")]} plus="+1" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    const [pastille, ...autres] = [...actives(container)];
    expect(autres).toHaveLength(0);
    expect(pastille!.tagName).toBe("A");
    expect(pastille!.getAttribute("href")).toBe("#liste-Tours");
    expect(pastille!.getAttribute("aria-label")).toBe(
      "1 collaborateur autour de Tours : voir la liste",
    );
  });
});

describe("îlot de zoom : groupes et repli", () => {
  it("à ×1 le rendu du serveur fait foi ; à ×2 les deux villes proches forment une pastille « 2 » nommée", () => {
    const { container, bouton } = monter();
    const point = (id: string) => container.querySelector<HTMLElement>(`[data-point="${id}"]`)!;
    expect(point("ana").style.left).toBe("10%");
    expect(container.querySelectorAll(".cfu-groupe:not([data-inactif])")).toHaveLength(0);
    fireEvent.click(bouton("Zoomer"));
    const pastille = container.querySelector<HTMLElement>(
      ".cfu-groupe:not([data-inactif]) [data-pastille]",
    )!;
    expect(pastille.textContent).toBe("2");
    expect(pastille.getAttribute("aria-label")).toBe(
      "2 collaborateurs autour de Lyon : zoomer sur ce groupe",
    );
    // Les deux points rejoignent la pastille en fondu ; la personne seule est à sa vraie place.
    expect(point("ana").hasAttribute("data-fondu")).toBe(true);
    expect(point("bob").hasAttribute("data-fondu")).toBe(true);
    expect(point("zoe").hasAttribute("data-fondu")).toBe(false);
    expect(point("zoe").style.left).toBe("15%");
  });

  it("un clic sur la pastille cadre ses membres : ils se séparent", () => {
    const { container, calque, bouton } = monter();
    fireEvent.click(bouton("Zoomer"));
    fireEvent.click(container.querySelector(".cfu-groupe:not([data-inactif]) [data-pastille]")!);
    expect(calque.style.transform).toContain("scale(8.0000)");
    expect(container.querySelector('[data-point="ana"]')!.hasAttribute("data-fondu")).toBe(false);
    expect(container.querySelectorAll(".cfu-groupe:not([data-inactif])")).toHaveLength(0);
  });

  it("plus de six personnes au même endroit : la pastille est un lien vers la liste de la ville", () => {
    const sept = Array.from({ length: 7 }, (_, i) => pt(`p${i}`, 660, 560, "Lyon"));
    const { container, bouton } = monter(sept);
    fireEvent.click(bouton("Zoomer"));
    const lien = container.querySelector<HTMLAnchorElement>(
      ".cfu-groupe:not([data-inactif]) a[data-pastille]",
    )!;
    expect(lien.getAttribute("href")).toBe("#liste-Lyon");
    expect(lien.textContent).toBe("7");
  });

  it("démontage : tout revient comme le serveur l'a rendu", () => {
    const { container, scene, calque, bouton, unmount } = monter();
    fireEvent.click(bouton("Zoomer"));
    const ana = container.querySelector<HTMLElement>('[data-point="ana"]')!;
    unmount();
    expect(calque.style.transform).toBe("");
    expect(scene.hasAttribute("data-zoom-pret")).toBe(false);
    expect(scene.hasAttribute("tabindex")).toBe(false);
    expect(ana.style.left).toBe("10%");
    expect(ana.hasAttribute("data-fondu")).toBe(false);
  });

  it("sans JavaScript : le rendu du serveur est la vue d'ensemble, sans bouton ni transformation", () => {
    const fiche = (slug: string, departement: string): FichePublique =>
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
      }) as FichePublique;
    const html = renderToStaticMarkup(
      <CarteFranceUnique
        usage="collaborateurs"
        fiches={[fiche("ana", "69"), fiche("zoe", "29")]}
      />,
    );
    expect(html).toContain("data-cadre-carte");
    expect(html).toContain('data-calque=""');
    expect(html).not.toContain("<button");
    expect(html).not.toMatch(/data-calque=""[^>]*style=/);
    expect(html).toContain(`viewBox="0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}"`);
  });
});

describe("feuille de la scène : taille constante à l'écran et formats", () => {
  it("contour, grains, points et pastilles sont contre-mis à l'échelle par --zk", () => {
    // Contour : la feuille seule, divisée par l'échelle du dessin (hauteur du calque / 962) ET par le zoom.
    expect(CSS_SCENE).toContain(
      ".cfu-calque .cfu-contour{stroke-width:calc(2px / (tan(atan2(var(--hc),962px)) * var(--zk,1)))}",
    );
    expect(CSS_SCENE).toContain(".cfu-grain{transform:scale(calc(1 / var(--zk,1)))}");
    expect(CSS_SCENE).toMatch(
      /\.cfu-rep,\.cfu-fixe,\.cfu-calque \.pt[^{]*\{scale:calc\(1 \/ var\(--zk,1\)\)\}/,
    );
  });

  it("contour : UN seul mécanisme par contexte (jamais `vector-effect` ET la feuille sur le même tracé)", () => {
    const fiche = { slug: "ana", nom: "ana", initiales: "X", categorie: "apporteur", accord: "f" };
    const scene = renderToStaticMarkup(
      <CarteFranceUnique
        usage="collaborateurs"
        fiches={[
          {
            ...fiche,
            fonction: "",
            reponseQui: "",
            estDirigeantPrincipal: false,
            afficherSurCarte: true,
            departement: "69",
          } as FichePublique,
        ]}
      />,
    );
    const contours = scene.match(/<path[^>]*data-contour=""[^>]*>/g) ?? [];
    expect(contours.length).toBeGreaterThan(0);
    for (const c of contours) {
      // Dans la scène zoomable : la feuille, sans `vector-effect`.
      expect(c).toContain('class="cfu-contour"');
      expect(c).not.toContain("vector-effect");
    }
    // Dessin fixe (jamais transformé) : `vector-effect` seul, hors de portée de la règle de la feuille.
    const fixe = renderToStaticMarkup(
      <svg viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}>
        <DessinFranceSombre idBase="t" />
      </svg>,
    );
    const contourFixe = /<path[^>]*data-contour=""[^>]*>/.exec(fixe)![0];
    expect(contourFixe).toContain('vector-effect="non-scaling-stroke"');
    expect(contourFixe).not.toContain("cfu-contour");
    expect(CSS_SCENE.match(/cfu-contour/g)).toHaveLength(1);
  });

  it("aucun raccourci `font` avec `inherit` : invalide, le navigateur ignorerait toute la déclaration", () => {
    expect(CSS_SCENE.match(/font:[^;}]*\binherit\b/g)).toBeNull();
    // Graisse et taille voulues, en propriétés séparées.
    for (const c of ["pastille", "niv", "bulle", "voile"])
      expect(CSS_SCENE).toMatch(
        new RegExp(
          `\\.cfu-${c}\\{[^}]*font-weight:\\d+;font-size:[\\d.]+rem;line-height:[\\d.]+;font-family:inherit`,
        ),
      );
  });

  it("aucun sélecteur nu : chaque règle de la feuille commence dans la carte (.cfu…)", () => {
    const sansMedia = CSS_SCENE.replace(/@(container|media)[^{]*\{/g, "");
    // Découpe aux virgules de premier niveau seulement (pas celles de `:is(…)` ou `:not(…)`).
    const decouper = (liste: string): string[] => {
      const morceaux: string[] = [];
      let niveau = 0;
      let courant = "";
      for (const c of liste) {
        if (c === "(") niveau += 1;
        if (c === ")") niveau -= 1;
        if (c === "," && niveau === 0) {
          morceaux.push(courant.trim());
          courant = "";
        } else courant += c;
      }
      return [...morceaux, courant.trim()];
    };
    const selecteurs = [...sansMedia.matchAll(/(?:^|\})\s*([^{}]+)\{/g)].flatMap((m) =>
      decouper(m[1]!),
    );
    expect(selecteurs.length).toBeGreaterThan(60);
    for (const sel of selecteurs) expect(sel, sel).toMatch(/^(\.cfu|:is\(\.cfu)/);
  });

  it("formats : 1/1 environ en mobile, 4/3 en tablette, 16/9 à partir de 900 px, 1280 px au plus", () => {
    expect(CSS_SCENE).toContain("max-width:1280px");
    expect(CSS_SCENE).toMatch(
      /@container cfu \(min-width:600px\)\{\s*\.cfu-scene\{aspect-ratio:4\/3\}/,
    );
    expect(CSS_SCENE).toMatch(/@container cfu \(min-width:900px\)\{[\s\S]*aspect-ratio:16\/9/);
  });

  it("un doigt fait défiler la page : la scène ne bloque ni le défilement vertical ni l'horizontal", () => {
    expect(CSS_SCENE).toMatch(/\.cfu-scene\{[^}]*touch-action:pan-x pan-y/);
  });

  it("mouvement réduit : aucune transition", () => {
    expect(CSS_SCENE).toMatch(/prefers-reduced-motion:reduce\)\{[\s\S]*transition:none!important/);
  });
});

describe("moteur posé avant que les boutons puissent être cliqués", () => {
  // Les effets de mise en page d'un enfant passent avant ceux de son parent : au moment où le parent regarde,
  // l'écran n'est pas encore peint. Un moteur posé plus tard (effet passif) laisserait un clic se perdre.
  it("la scène porte data-zoom-pret dès la mise en page, avant tout affichage", () => {
    let pret: boolean | undefined;
    function Parent() {
      const ref = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => {
        pret = ref.current?.querySelector("[data-cadre-carte]")?.hasAttribute("data-zoom-pret");
      }, []);
      return (
        <div ref={ref}>
          <Scene points={POINTS} />
        </div>
      );
    }
    render(<Parent />);
    expect(pret).toBe(true);
  });
});
