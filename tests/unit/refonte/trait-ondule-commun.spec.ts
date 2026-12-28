/**
 * Un seul trait sous le mot en italique des titres : le trait ondulé de la charte (D1), posé par UNE règle commune
 * de `nav-2027.css`. Aucune feuille ne repose un souligné droit (dégradé ou `text-decoration`) sous un mot accentué.
 * jsdom ne dessine rien : on verrouille les feuilles, le rendu se vérifie au navigateur.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const feuilles = ["public/refonte", "public/refonte/pages"]
  .flatMap((d) => readdirSync(d).map((f) => `${d}/${f}`))
  .filter((f) => f.endsWith(".css") && !f.includes("pages-apporteurs"))
  .map((f) => ({ f, css: readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));

/** Le mot accentué d'un titre : classe d'accent, ou `em` d'un H1. */
const ACCENT = /\.(p27-acc|acc)(?![\w-])|h1[\w.-]*\s+em(?![\w-])/;
const DROIT = /linear-gradient|text-decoration(-line)?\s*:[^;]*underline/;

describe("trait ondulé sous le mot en italique du titre", () => {
  it("aucune feuille ne pose de souligné droit sous un mot accentué", () => {
    const fautes = feuilles.flatMap(({ f, css }) =>
      [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, sel, corps]) => ACCENT.test(sel!) && DROIT.test(corps!))
        .map(([, sel]) => `${f} : ${sel!.trim()}`),
    );
    expect(fautes).toEqual([]);
  });

  it("la règle commune existe une seule fois, dans nav-2027.css", () => {
    const poses = feuilles.flatMap(({ f, css }) =>
      [...css.matchAll(/traits\/d1-braise\.svg/g)].map(() => f),
    );
    expect(poses).toEqual(["public/refonte/nav-2027.css"]);
  });

  it.each(["braise", "corail", "peche"])("le tracé « %s » est ondulé et livré", (teinte) => {
    const chemin = `public/refonte/traits/d1-${teinte}.svg`;
    expect(existsSync(chemin)).toBe(true);
    expect(readFileSync(chemin, "utf8")).toMatch(/<path d='M3 9C25 2 40 13 62 7/);
  });
});

describe("titres qui portent déjà leur propre décor", () => {
  it("Visibilité entreprise : le cadre doré de la page exclut le trait commun", () => {
    const commune = feuilles.find((x) => x.f === "public/refonte/nav-2027.css")!.css;
    const selecteur = /([^{}]*)\{[^{}]*traits\/d1-braise\.svg/.exec(commune)?.[1] ?? "";
    expect(
      /:not\(\s*:where\(([^)]*)\)/
        .exec(selecteur)?.[1]
        ?.split(",")
        .map((s) => s.trim()),
    ).toContain(".ve-hero *");
    const page = feuilles.find(
      (x) => x.f === "public/refonte/pages/visibilite-entreprise.css",
    )!.css;
    expect(page).toMatch(/\.ve-hero \.p27-acc::before\s*\{[^}]*(border|background)/);
  });
});
