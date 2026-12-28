/**
 * Les capteurs de vitesse ne sont posés QU'UNE fois. `useReportWebVitals` se réabonne à chaque nouvelle fonction,
 * sans jamais retirer l'abonnement d'avant : une fonction recréée à chaque rendu renvoyait les mêmes mesures à
 * chaque changement de page, au nom de la page d'arrivée. Le VRAI crochet de Next.js tourne ici.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Rappel = (metric: Record<string, unknown>) => void;
const m = vi.hoisted(() => ({
  chemin: "/fr/a-propos",
  abonnes: [] as Array<(metric: Record<string, unknown>) => void>,
  capteur: null as unknown as (r: (metric: Record<string, unknown>) => void) => void,
}));
m.capteur = (r) => void m.abonnes.push(r);

vi.mock("next/web-vitals", async () => {
  const { useEffect } = await import("react");
  // Copie du crochet installé (vérifiée plus bas contre le fichier de Next.js).
  return {
    useReportWebVitals: (r: Rappel) => {
      useEffect(() => {
        m.capteur(r);
      }, [r]);
    },
  };
});
vi.mock("web-vitals/attribution", () => ({ onINP: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => m.chemin }));
vi.mock("next-intl", () => ({ useLocale: () => "fr" }));

import { WebVitals } from "../WebVitals";

const envois: Array<Record<string, unknown>> = [];
const mesure = (o: Record<string, unknown> = {}) => ({
  id: "v1",
  name: "CLS",
  value: 0.01,
  rating: "good",
  delta: 0.01,
  navigationType: "navigate",
  ...o,
});
const aller = (chemin: string) => {
  m.chemin = chemin.split("?")[0]!;
  window.history.pushState({}, "", chemin);
};
const emettre = (o?: Record<string, unknown>) => act(() => m.abonnes.forEach((r) => r(mesure(o))));

beforeEach(() => {
  m.abonnes.length = 0;
  envois.length = 0;
  vi.stubGlobal("PerformanceObserver", undefined);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("fetch", async (_u: string, init: { body: string }) => {
    envois.push(JSON.parse(init.body));
    return new Response(null, { status: 204 });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("WebVitals : capteurs posés une fois, page figée", () => {
  it("témoin : le crochet installé se réabonne à chaque nouvelle fonction, sans se désabonner", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("node_modules/next/dist/client/web-vitals.js", "utf8");
    expect(src).toMatch(/\], *\[\s*reportWebVitalsFn\s*\]|\}, \[\s*reportWebVitalsFn\s*\]\)/);
    expect(src).not.toContain("return ()");
  });

  it("changer de page ne pose aucun capteur de plus, et la mesure garde sa page", () => {
    aller("/fr/a-propos");
    const { rerender } = render(<WebVitals />);
    aller("/fr/tarifs");
    rerender(<WebVitals />);
    aller("/fr/contact");
    rerender(<WebVitals />);
    expect(m.abonnes).toHaveLength(1);
    emettre();
    expect(envois).toHaveLength(1);
    expect(envois[0]).toMatchObject({ route: "/fr/a-propos", locale: "fr", name: "CLS" });
    expect(new URL(String(envois[0]!["href"])).pathname).toBe("/fr/a-propos");
  });

  it("navigation interne mesurée par le navigateur : la page est celle de la mesure", () => {
    aller("/fr/a-propos");
    render(<WebVitals />);
    aller("/fr/tarifs");
    emettre({
      navigationType: "soft-navigation",
      navigationURL: `${window.location.origin}/fr/tarifs?x=1`,
    });
    expect(envois[0]).toMatchObject({ route: "/fr/tarifs", pageType: "pricing" });
  });

  it("aucun paramètre d'adresse ne part", () => {
    aller("/fr/a-propos?email=x");
    render(<WebVitals />);
    emettre();
    expect(JSON.stringify(envois[0])).not.toContain("email");
  });

  it.each([
    ["arrivée sur une page à secret, puis page publique", "/fr/portail/signer/jeton", "/fr/tarifs"],
    ["arrivée publique, puis page à secret", "/fr/tarifs", "/fr/portail/signer/jeton"],
    ["arrivée publique, puis Score IA", "/fr/tarifs", "/fr/diagnostic"],
  ])("rien ne part : %s", (_n, arrivee, ensuite) => {
    aller(arrivee);
    const { rerender } = render(<WebVitals />);
    aller(ensuite);
    rerender(<WebVitals />);
    emettre();
    expect(envois).toEqual([]);
  });
});

describe("images lentes : une seule source, la plus précise disponible", () => {
  it.each([
    [["longtask", "long-animation-frame"], "long-animation-frame", "LoAF", "loaf"],
    [["longtask"], "longtask", "LongTask", "longtask"],
  ])("%j", (types, type, name, origine) => {
    const observe = vi.fn();
    let emettreListe: (l: { getEntries: () => Array<{ duration: number }> }) => void = () => {};
    vi.stubGlobal(
      "PerformanceObserver",
      class {
        static supportedEntryTypes = types;
        constructor(f: typeof emettreListe) {
          emettreListe = f;
        }
        observe = observe;
        disconnect() {}
      },
    );
    aller("/fr/tarifs");
    render(<WebVitals />);
    expect(observe.mock.calls).toEqual([[{ type, buffered: true }]]);
    emettreListe({ getEntries: () => [{ duration: 250 }, { duration: 300 }] });
    expect(envois).toHaveLength(1);
    expect(envois[0]).toMatchObject({
      name,
      navigationType: origine,
      value: 300,
      rating: "poor",
      route: "/fr/tarifs",
      effectiveType: null,
      deviceMemory: null,
    });
  });
});
