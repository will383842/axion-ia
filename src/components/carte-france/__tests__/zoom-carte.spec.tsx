// Zoom de la carte (CARTE-6) : regroupement, bornes, clavier, repli sans JavaScript. Données FICTIVES.
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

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
