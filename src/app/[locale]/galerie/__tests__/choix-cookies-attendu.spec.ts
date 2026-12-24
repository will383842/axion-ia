import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Le composant du bandeau charge la navigation de next-intl : inutile ici, seule sa clé est lue.
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

import { ANALYTICS_CONSENT_KEY } from "@/components/analytics/CookieConsent";
import { CLE_CHOIX_COOKIES, SCRIPT_CHOIX_ATTENDU } from "@/lib/galerie/choix-cookies-attendu";

/** Joue le script comme premier enfant de la fiche, et dit si elle est marquée « choix attendu ». */
function marquee(): boolean {
  const fiche = document.createElement("article");
  const script = fiche.appendChild(document.createElement("script"));
  const espion = vi.spyOn(document, "currentScript", "get").mockReturnValue(script);
  new Function(SCRIPT_CHOIX_ATTENDU)();
  espion.mockRestore();
  const verdict = fiche.getAttribute("data-bandeau");
  // Toujours un verdict : sans lui, la règle `:has()` déplacerait la fiche au chargement.
  expect(["attendu", "fait"]).toContain(verdict);
  return verdict === "attendu";
}

beforeEach(() => {
  window.localStorage.clear();
  document.cookie = `${CLE_CHOIX_COOKIES}=; path=/; max-age=0`;
});

describe("fiche d'image : choix cookies attendu", () => {
  it("lit la même clé que le bandeau", () => {
    expect(CLE_CHOIX_COOKIES).toBe(ANALYTICS_CONSENT_KEY);
  });
  it("aucun choix : fiche marquée", () => {
    expect(marquee()).toBe(true);
  });
  it.each(["accepted", "declined"])("choix « %s » enregistré : fiche normale", (choix) => {
    window.localStorage.setItem(CLE_CHOIX_COOKIES, choix);
    expect(marquee()).toBe(false);
  });
  it("choix gardé par le seul cookie (stockage vidé) : fiche normale", () => {
    document.cookie = `${CLE_CHOIX_COOKIES}=declined|1; path=/`;
    expect(marquee()).toBe(false);
  });
  it("n'écrit jamais dans le stockage ni les cookies : aucun effet sur le consentement", () => {
    marquee();
    expect(window.localStorage).toHaveLength(0);
    expect(document.cookie).not.toContain(CLE_CHOIX_COOKIES);
    expect(SCRIPT_CHOIX_ATTENDU).not.toMatch(/setItem|removeItem|cookie\s*=[^=]/);
  });
  it("la feuille de la fiche ne change ni la place, ni la taille, ni la visibilité du bandeau", () => {
    const css = readFileSync("public/refonte/pages/galerie-fiche.css", "utf8");
    expect(css).toContain('[data-bandeau="attendu"]');
    // Un `:has(…)` ne fait que lire le bandeau : la cible de la règle est ce qui l'entoure.
    for (const [, selecteur] of css.matchAll(/([^{}]+)\{/g))
      expect(selecteur!.replace(/:has\([^()]*(\([^()]*\))?[^()]*\)/g, "").trim()).not.toMatch(
        /(\[data-cookies-2027\]|\[data-consent[^\]]*\]|cookie-consent\S*)$/,
      );
  });
});

describe("fiche d'image : place réservée autour du bandeau et de la pastille", () => {
  const css = readFileSync("public/refonte/pages/galerie-fiche.css", "utf8");

  // Bandeau le plus haut mesuré (px), toutes polices confondues, et 40 px de marge : sa police est celle du système.
  it.each([
    ["bandeau, sous 640 px", "[data-cookies-2027]:not([hidden])", 0, 153.5],
    ["bandeau, dès 640 px", "[data-cookies-2027]:not([hidden])", 1, 198],
    ["« Personnaliser » déplié, sous 640 px", "#cookie-consent-perso", 0, 248.5],
    ["« Personnaliser » déplié, dès 640 px", "#cookie-consent-perso", 1, 296.5],
  ])("%s : l'élément choisi au clavier reste au-dessus", (_, cible, rang, hauteur) => {
    const regle = `:root:has(.gf-page):has(${cible}) {`;
    const reserves = css.split(regle).slice(1);
    expect(reserves).toHaveLength(2);
    const rem = /^\s*scroll-padding-bottom: ([\d.]+)rem;/.exec(reserves[rang]!)![1];
    expect(Number(rem) * 16).toBeGreaterThanOrEqual(hauteur + 40);
  });
  it("petit téléphone, et bandeau ouvert au téléphone : 24 px sous l'image pour la pastille", () => {
    const petit = css.split("@media (max-width: 379px)")[1]!.split("@container")[0]!;
    const bandeau = css.split("@media (max-width: 639px)")[1]!.split(":root:has")[0]!;
    for (const bloc of [petit, bandeau]) expect(bloc).toMatch(/padding-bottom: 24px;/);
  });
});
