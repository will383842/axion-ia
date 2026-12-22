// Zoom de la carte (CARTE-6) : regroupement, bornes, clavier, repli sans JavaScript. Données FICTIVES.
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import { CarteFranceUnique } from "../CarteFranceUnique";
import ZoomCarte from "../ZoomCarte";
import {
  VUE_ENSEMBLE,
  ZOOM_MAX,
  ZOOM_MIN,
  bornerVue,
  libellePastille,
  pastilleEstLien,
  regrouper,
  viewBoxDe,
  vueSurGroupe,
  zoomerPar,
  type PointZoom,
} from "../zoom-logique";

const pt = (id: string, x: number, y: number, lieu = "Ville"): PointZoom => ({ id, x, y, lieu });
const L = 560; // largeur du cadre en pixels

class ObservateurFactice {
  observe() {}
  disconnect() {}
}
Object.defineProperty(globalThis, "ResizeObserver", {
  value: ObservateurFactice,
  configurable: true,
});
Object.defineProperty(HTMLElement.prototype, "clientWidth", { value: L, configurable: true });

Object.defineProperty(window, "matchMedia", {
  // Mouvement réduit : la vue change tout de suite (testable sans horloge).
  value: (q: string) => ({
    matches: q.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  }),
  configurable: true,
});

afterEach(cleanup);

describe("regroupement par proximité à l'écran", () => {
  const proches = [pt("a", 500, 500), pt("b", 520, 506)];

  it("deux points proches forment une pastille « 2 » en vue d'ensemble", () => {
    const g = regrouper(proches, 1, L);
    expect(g).toHaveLength(1);
    expect(g[0]!.ids).toEqual(["a", "b"]);
  });

  it("en zoomant, ils redeviennent deux points", () => {
    expect(regrouper(proches, 6, L)).toHaveLength(2);
  });

  it("deux points éloignés restent isolés", () => {
    expect(regrouper([pt("a", 100, 100), pt("b", 700, 700)], 1, L)).toHaveLength(2);
  });

  it("deux personnes d'une même ville sont écartées à fort zoom, jamais superposées", () => {
    const g = regrouper([pt("a", 500, 500), pt("b", 500, 500)], ZOOM_MAX, L);
    expect(g).toHaveLength(2);
  });

  it("l'annonce dit le nombre et le lieu", () => {
    expect(libellePastille(3, "Ville")).toBe("3 collaborateurs autour de Ville");
    expect(libellePastille(1, "")).toBe("1 collaborateur");
  });
});

describe("bornes du zoom", () => {
  it("jamais sous la vue d'ensemble ni au-delà de ×6", () => {
    expect(zoomerPar(VUE_ENSEMBLE, 0.1).zoom).toBe(ZOOM_MIN);
    expect(zoomerPar(VUE_ENSEMBLE, 100).zoom).toBe(ZOOM_MAX);
    expect(bornerVue({ cx: 0, cy: 0, zoom: Number.NaN }).zoom).toBe(ZOOM_MIN);
  });
  it("le cadre ne sort jamais du tracé", () => {
    const v = bornerVue({ cx: -500, cy: 5000, zoom: 4 });
    expect(v.cx).toBeCloseTo(LARGEUR_CARTE / 8);
    expect(v.cy).toBeCloseTo(HAUTEUR_CARTE - HAUTEUR_CARTE / 8);
  });
  it("la vue d'ensemble est le viewBox d'origine", () => {
    expect(viewBoxDe(VUE_ENSEMBLE)).toBe(`0.00 0.00 ${LARGEUR_CARTE}.00 ${HAUTEUR_CARTE}.00`);
  });
  it("cliquer une pastille cadre le groupe, zoom plafonné", () => {
    expect(vueSurGroupe([pt("a", 500, 500), pt("b", 500, 500)]).zoom).toBeLessThanOrEqual(ZOOM_MAX);
    expect(vueSurGroupe([pt("a", 500, 500), pt("b", 520, 506)]).zoom).toBeGreaterThan(1);
  });
});

describe("clavier et libellés", () => {
  const points = [pt("a", 500, 500, "Ville"), pt("b", 520, 506, "Ville")];
  const monter = () =>
    render(
      <div data-cadre-carte="">
        <svg viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`} />
        {points.map((p) => (
          <div key={p.id} className="pt" data-point={p.id} />
        ))}
        <ZoomCarte points={points} />
      </div>,
    );

  it("les trois boutons portent leur libellé et se déclenchent au clavier", () => {
    const { container } = monter();
    const plus = screen.getByRole("button", { name: "Zoomer" });
    const moins = screen.getByRole("button", { name: "Dézoomer" });
    const ensemble = screen.getByRole("button", { name: "Vue d'ensemble" });
    expect(plus.tagName).toBe("BUTTON");
    expect(moins).toHaveProperty("disabled", true);
    expect(ensemble).toHaveProperty("disabled", true);
    const svg = container.querySelector("svg")!;
    fireEvent.click(plus);
    expect(svg.getAttribute("viewBox")).not.toBe(`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`);
    expect(moins).toHaveProperty("disabled", false);
    fireEvent.click(ensemble);
    expect(svg.getAttribute("viewBox")).toBe(viewBoxDe(VUE_ENSEMBLE));
  });

  it("la pastille est annoncée avec son nombre et son lieu", () => {
    monter();
    const p = screen.getByRole("button", { name: "2 collaborateurs autour de Ville" });
    expect(p.textContent).toBe("2");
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

  it("le serveur rend la vue d'ensemble : viewBox d'origine, aucun bouton de zoom", () => {
    expect(html).toContain(`viewBox="0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}"`);
    expect(html).not.toContain("data-zoom-carte");
    expect(html).not.toContain("Zoomer");
  });

  it("la liste par région et les liens vers chaque personne restent dans le DOM", () => {
    expect(html).toContain('aria-label="Régions"');
    expect(html).toContain('href="/fr/equipe/ana"');
  });
});

describe("CARTE-7 : personne n'est inaccessible", () => {
  const cinq = ["a", "b", "c", "d", "e"].map((id) => ({
    ...pt(id, 500, 500, "Ville"),
    ancre: "ville-x",
  }));
  const cadre = (avecPoints: boolean) =>
    render(
      <div data-cadre-carte="" tabIndex={-1}>
        <svg viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`} />
        {avecPoints ? cinq.map((p) => <div key={p.id} className="pt" data-point={p.id} />) : null}
        <span className="lyl" />
        <ZoomCarte points={cinq} />
      </div>,
    );

  it("5 personnes d'une même ville : la couronne dépasse le seuil de regroupement, à tout zoom", () => {
    for (const z of [3, 4, 6]) expect(regrouper(cinq, z, L)).toHaveLength(5);
  });

  it("à ×1 les 5 sont confondues : la pastille est un lien vers la liste de la ville", () => {
    cadre(true);
    const lien = screen.getByRole("link", { name: /5 collaborateurs autour de Ville/ });
    expect(lien.getAttribute("href")).toBe("#ville-x");
  });

  it("au zoom maximum, chacune reste atteignable (aucune pastille bouton ne bloque)", () => {
    const { container } = cadre(true);
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    expect(regrouper(cinq, ZOOM_MAX, L)).toHaveLength(5);
    expect(container.querySelectorAll("[data-pastille]")).toHaveLength(0);
    for (const id of ["a", "b", "c", "d", "e"]) {
      const el = container.querySelector<HTMLElement>(`[data-point="${id}"]`)!;
      expect(el.style.display).not.toBe("none");
    }
  });

  it("ville sans point serveur (« +N ») : un lien vers la liste reste présent à ×1 et au maximum", () => {
    cadre(false);
    expect(
      screen.getByRole("link", { name: /5 collaborateurs autour de Ville/ }).getAttribute("href"),
    ).toBe("#ville-x");
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    expect(
      screen.getByRole("link", { name: /5 collaborateurs autour de Ville/ }).getAttribute("href"),
    ).toBe("#ville-x");
  });

  it("pastilleEstLien : confondus ou zoom maximum", () => {
    expect(pastilleEstLien([pt("a", 1, 1), pt("b", 1, 1)], 1)).toBe(true);
    expect(pastilleEstLien([pt("a", 1, 1), pt("b", 90, 90)], 1)).toBe(false);
    expect(pastilleEstLien([pt("a", 1, 1), pt("b", 90, 90)], ZOOM_MAX)).toBe(true);
  });

  it("les étiquettes de ville restent visibles à ×1 et se masquent une fois zoomé", () => {
    const { container } = cadre(true);
    const lyl = container.querySelector<HTMLElement>(".lyl")!;
    expect(lyl.style.display).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    expect(lyl.style.display).toBe("none");
    fireEvent.click(screen.getByRole("button", { name: "Vue d'ensemble" }));
    expect(lyl.style.display).toBe("");
  });

  it("la molette est relâchée à la sortie du pointeur ; le pointeur est capturé puis libéré", () => {
    const { container } = cadre(true);
    const c = container.firstElementChild as HTMLElement;
    const capture = vi.fn();
    (c as unknown as { setPointerCapture: unknown }).setPointerCapture = capture;
    const roue = () => {
      const e = new WheelEvent("wheel", { deltaY: -100, cancelable: true, bubbles: true });
      c.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(roue()).toBe(false);
    fireEvent.pointerDown(c, { pointerId: 1, clientX: 5, clientY: 5 });
    expect(capture).toHaveBeenCalled();
    expect(roue()).toBe(true);
    fireEvent.pointerLeave(c);
    expect(roue()).toBe(false);
    fireEvent.pointerDown(c, { pointerId: 1, clientX: 5, clientY: 5 });
    expect(roue()).toBe(true);
    fireEvent.blur(c);
    expect(roue()).toBe(false);
  });

  it("les flèches déplacent la carte zoomée ; Tab n'est jamais capté", () => {
    const { container } = cadre(true);
    const c = container.firstElementChild as HTMLElement;
    const svg = container.querySelector("svg")!;
    const fleche = (key: string) => {
      const e = new KeyboardEvent("keydown", { key, cancelable: true, bubbles: true });
      act(() => {
        c.dispatchEvent(e);
      });
      return e.defaultPrevented;
    };
    expect(fleche("ArrowRight")).toBe(false); // ×1 : la page garde les flèches
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    const avant = svg.getAttribute("viewBox");
    expect(fleche("ArrowLeft")).toBe(true);
    expect(svg.getAttribute("viewBox")).not.toBe(avant);
    expect(fleche("Tab")).toBe(false);
  });

  it("CARTE-8 : le cadre zoomé n'a ni tabindex ni aria-label ; les flèches marchent depuis un bouton", () => {
    const { container } = cadre(true);
    const c = container.firstElementChild as HTMLElement;
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    expect(c.getAttribute("tabindex")).toBe("-1"); // celui posé par le test, jamais « 0 »
    expect(c.hasAttribute("aria-label")).toBe(false);
    const svg = container.querySelector("svg")!;
    const avant = svg.getAttribute("viewBox");
    const bouton = screen.getByRole("button", { name: "Zoomer" });
    bouton.focus();
    const e = new KeyboardEvent("keydown", { key: "ArrowLeft", cancelable: true, bubbles: true });
    act(() => {
      bouton.dispatchEvent(e);
    });
    expect(e.defaultPrevented).toBe(true);
    expect(svg.getAttribute("viewBox")).not.toBe(avant);
  });

  it("CARTE-8 : au zoom maximum, une pastille de plusieurs villes mène à la liste générale", () => {
    const deux = [
      { ...pt("a", 500, 500, "Ville"), ancre: "ville-x" },
      { ...pt("b", 500, 500, "Autre"), ancre: "ville-y" },
    ];
    const rendre = (pts: typeof deux) =>
      render(
        <div data-cadre-carte="" tabIndex={-1}>
          <svg viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`} />
          {pts.map((p) => (
            <div key={p.id} className="pt" data-point={p.id} />
          ))}
          <ZoomCarte points={pts} ancreListes="listes-z" />
        </div>,
      );
    rendre(deux);
    expect(screen.getByRole("link", { name: /2 collaborateurs/ }).getAttribute("href")).toBe(
      "#listes-z",
    );
    cleanup();
    rendre([deux[0]!, { ...deux[1]!, ancre: "ville-x", lieu: "Ville" }]);
    expect(screen.getByRole("link", { name: /2 collaborateurs/ }).getAttribute("href")).toBe(
      "#ville-x",
    );
  });

  it("lever un doigt : le doigt levé ne déplace plus rien, celui qui reste glisse", () => {
    const { container } = cadre(true);
    const c = container.firstElementChild as HTMLElement;
    const svg = container.querySelector("svg")!;
    c.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: L, height: 400, right: L, bottom: 400, x: 0, y: 0 }) as DOMRect;
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    // jsdom ignore clientX/clientY sur les événements pointeur : un MouseEvent les porte.
    const geste = (type: string, pointerId: number, clientX = 0, clientY = 0) =>
      act(() => {
        const e = new MouseEvent(type, { bubbles: true, clientX, clientY });
        Object.defineProperty(e, "pointerId", { value: pointerId });
        c.dispatchEvent(e);
      });
    geste("pointerdown", 1, 100, 100);
    geste("pointerdown", 2, 200, 100);
    const vuePincee = svg.getAttribute("viewBox");
    geste("pointermove", 2, 300, 100); // pincer : la vue change
    const apresPincee = svg.getAttribute("viewBox");
    expect(apresPincee).not.toBe(vuePincee);
    geste("pointerup", 2);
    geste("pointermove", 2, 400, 100); // doigt levé : ignoré
    expect(svg.getAttribute("viewBox")).toBe(apresPincee);
    geste("pointermove", 1, 140, 100); // doigt restant : glisse
    expect(svg.getAttribute("viewBox")).not.toBe(apresPincee);
  });
});
