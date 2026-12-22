// Zoom de la carte de référence : paliers, calque transformé (jamais le viewBox), bornes douces, gestes, groupes,
// étiquettes sans chevauchement, repli sans JavaScript. Données FICTIVES.
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import { CarteFranceUnique } from "../CarteFranceUnique";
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

afterEach(cleanup);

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
    expect(bouton("Zoomer")).toHaveProperty("disabled", false);
    expect(bouton("Dézoomer")).toHaveProperty("disabled", true);
    expect(bouton(/^Recentrer/)).toHaveProperty("disabled", true);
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
    expect(bouton("Zoomer")).toHaveProperty("disabled", true);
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
    expect(bouton(/^Recentrer/)).toHaveProperty("disabled", true);
  });

  it("clavier : + − 0 et flèches ; Tab n'est jamais capté ; la scène prend le focus", () => {
    const { scene, calque } = monter();
    expect(scene.tabIndex).toBe(0);
    expect(scene.getAttribute("aria-label")).toContain("flèches");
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
});

describe("îlot de zoom : molette, double-clic, glisser", () => {
  it("molette SANS Ctrl : la page défile (rien n'est capté) et un voile dit comment zoomer", () => {
    const { zone, calque, scene } = monter();
    expect(fireEvent.wheel(zone, { deltaY: 120 })).toBe(true);
    expect(calque.style.transform).toBe("");
    const voile = scene.querySelector<HTMLElement>("[data-voile]")!;
    expect(voile.hasAttribute("data-vu")).toBe(true);
    expect(voile.textContent).toMatch(/(Ctrl|⌘) \+ molette pour zoomer/);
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

  it("non zoomée, glisser ne capte rien (la page reste libre)", () => {
    const { zone, calque } = monter();
    fireEvent.pointerDown(zone, { pointerId: 1, button: 0, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: 200, clientY: 200 });
    expect(zone.hasAttribute("data-glisse")).toBe(false);
    expect(calque.style.transform).toBe("");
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
    expect(CSS_SCENE).toContain(".cfu-contour{stroke-width:calc(2px / var(--zk,1))}");
    expect(CSS_SCENE).toContain(".cfu-grain{transform:scale(calc(1 / var(--zk,1)))}");
    expect(CSS_SCENE).toMatch(
      /\.cfu-rep,\.cfu-fixe,\.cfu-calque \.pt[^{]*\{scale:calc\(1 \/ var\(--zk,1\)\)\}/,
    );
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
