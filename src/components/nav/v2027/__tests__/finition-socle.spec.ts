/**
 * Finition du socle (22/12/2026) : verrous sur les défauts relevés à l'œil et corrigés dans les deux feuilles
 * communes. jsdom ne mesure aucune largeur : on verrouille la règle qui porte la correction, pas le rendu.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const sansCommentaires = (chemin: string): string =>
  readFileSync(chemin, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const nav = sansCommentaires("public/refonte/nav-2027.css");
const socle = sansCommentaires("public/refonte/socle-2027.css");

/** Corps du premier bloc `@media <condition> { … }` (accolades équilibrées). */
function blocMedia(css: string, condition: string): string {
  const debut = css.indexOf(`@media ${condition}`);
  if (debut < 0) return "";
  let i = css.indexOf("{", debut);
  const depart = i + 1;
  let profondeur = 1;
  while (profondeur > 0 && ++i < css.length) {
    if (css[i] === "{") profondeur++;
    else if (css[i] === "}") profondeur--;
  }
  return css.slice(depart, i);
}

describe("en-tête : panneau « Ressources » entre 1024 et 1279 px", () => {
  const bloc = blocMedia(nav, "(min-width: 1024px) and (max-width: 1279px)");

  it("🔴 n'est plus calé sur le bord droit de son entrée (il sortait de l'écran par la gauche)", () => {
    expect(bloc).toContain(".nv-panel.nv-small");
    expect(bloc).not.toMatch(/right:\s*-24px/);
  });

  it("est centré sous son entrée, sans toucher `translate` (animé par l'ouverture)", () => {
    expect(bloc).toMatch(/left:\s*50%/);
    expect(bloc).toMatch(/transform:\s*translateX\(-50%\)/);
    expect(bloc).not.toMatch(/(^|[\s;{])translate:/);
  });
});

describe("en-tête : états et mouvement", () => {
  it("les titres des lignes du panneau s'équilibrent (pas de mot orphelin)", () => {
    expect(nav).toMatch(/\.nv-plist b\s*\{[^}]*text-wrap:\s*balance/);
  });

  it("🔴 dans le menu téléphone, le survol ne s'applique qu'aux pointeurs qui survolent", () => {
    const horsSurvol = nav.replace(/@media \(hover: hover\)\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, "");
    expect(horsSurvol).not.toMatch(/\.nv-d-nav summary:hover/);
    expect(horsSurvol).not.toMatch(/\.nv-d-sub a:hover/);
    expect(nav).toMatch(/\.nv-d-nav summary:active/);
  });

  it("la carte vedette ne saute pas au survol en mouvement réduit", () => {
    expect(nav).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.nv-feature:hover\s*\{\s*transform:\s*none/,
    );
  });

  it("l'ombre de l'en-tête au défilement est en CSS seul, sous `@supports`, et n'anime que `box-shadow`", () => {
    expect(nav).toMatch(/@supports \(animation-timeline: scroll\(\)\)\s*\{\s*\.nv-hd\s*\{/);
    const cles = /@keyframes nv-hd-ombre\s*\{([\s\S]*?\})\s*\}/.exec(nav)?.[1] ?? "";
    const proprietes = [...cles.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
    expect(proprietes.length).toBeGreaterThan(0);
    expect(new Set(proprietes)).toEqual(new Set(["box-shadow"]));
  });
});

describe("impression", () => {
  const impression = blocMedia(nav, "print");

  it("l'en-tête ne colle plus et ne garde que le logo", () => {
    expect(impression).toMatch(/\.nv-hd\s*\{[^}]*position:\s*static/);
    for (const cache of [".nv-nav", ".nv-right", ".nv-mright", "[data-cookies-2027]"])
      expect(impression, cache).toContain(cache);
  });

  it("le pied quitte le fond mocha et garde les mentions obligatoires", () => {
    expect(impression).toMatch(/--fond:\s*transparent/);
    const caches = /\.pd-pied \.pd-appel,[\s\S]*?\{\s*display:\s*none/.exec(impression)?.[0] ?? "";
    expect(caches).toContain(".pd-groupes");
    expect(caches).not.toContain(".pd-mentions");
    expect(caches).not.toContain(".pd-copy");
  });
});

describe("feuilles communes : toujours aucune couleur en dur", () => {
  it.each([
    ["nav-2027.css", nav],
    ["socle-2027.css", socle],
  ])("%s", (_nom, css) => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
  });
});

describe("socle : FAQ et boutons", () => {
  /** Corps de la règle dont le sélecteur est exactement celui-ci (vide si la règle n'existe pas). */
  const corps = (selecteur: string): string => {
    const echappe = selecteur.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|\\})\\s*${echappe}\\s*\\{([^}]*)\\}`).exec(socle)?.[1] ?? "";
  };
  const question = ".p27.p27.p27 .p27-faq details:not(.p27-faq-autres) > summary";
  const ferme = corps(`${question}::after`);
  const ouvert = corps(".p27.p27.p27 .p27-faq details[open]:not(.p27-faq-autres) > summary::after");

  it("🔴 une question porte un repère ouvert / fermé par défaut : une croix dessinée qui tourne", () => {
    expect(ferme).toMatch(/content:\s*"";/);
    expect(ferme).toMatch(/width:\s*14px;/);
    expect(ferme).toMatch(/height:\s*14px;/);
    // Les deux barres de la croix : une horizontale, une verticale.
    expect(ferme).toMatch(
      /linear-gradient\(var\(--color-terracotta\)[^;]*center \/ 14px 2px no-repeat/,
    );
    expect(ferme).toMatch(
      /linear-gradient\(var\(--color-terracotta\)[^;]*center \/ 2px 14px no-repeat/,
    );
    expect(ferme).toMatch(/transform:\s*none;/);
    expect(ouvert).toMatch(/transform:\s*rotate\(45deg\);/);
  });

  it("le repère du socle neutralise ceux des pages (ni pastille, ni bordure, ni masque, ni second signe)", () => {
    expect(ferme).toMatch(/position:\s*static;/);
    expect(ferme).toMatch(/border:\s*0;/);
    expect(ferme).toMatch(/border-radius:\s*0;/);
    expect(ferme).toMatch(/box-shadow:\s*none;/);
    expect(ferme).toMatch(/-webkit-mask:\s*none;/);
    expect(ferme).toMatch(/(^|;)\s*mask:\s*none;/);
    expect(corps(`${question}::before`)).toMatch(/content:\s*none;/);
  });

  it("le bouton a un retour d'appui, coupé en mouvement réduit", () => {
    expect(socle).toMatch(/\.p27 \.p27-btn:active\s*\{\s*transform:\s*translateY\(1px\)/);
    expect(socle).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.p27 \.p27-btn:active\s*\{\s*transform:\s*none/,
    );
  });
});
