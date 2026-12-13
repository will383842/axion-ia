/**
 * Aucun texte du hub ne dépend d'une animation, du JavaScript ni d'un jeton absent pour être lisible.
 * Cause relevée sur la capture pleine page : `color: var(--ivory)` invalide (jeton `--color-*` absent de la
 * sortie Tailwind) → texte hérité du corps (jeton --color-fg) sur fond sombre.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (c: string) => readFileSync(join(process.cwd(), c), "utf8");
const CSS_HUB = lire("src/components/equipe/hub-maquette/hub-maquette.css");
const GLOBALS = lire("src/app/globals.css");

/** Blocs `selecteur { corps }` à plat (les @media sont aplatis par la regex, suffisant ici). */
function regles(css: string): Array<{ sel: string; corps: string }> {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    sel: m[1]!.trim(),
    corps: m[2]!,
  }));
}

describe("hub équipe : textes toujours visibles", () => {
  it("les jetons du thème sont tous émis (@theme static)", () => {
    expect(GLOBALS).toMatch(/^@theme static \{/m);
    expect(GLOBALS).not.toMatch(/^@theme \{/m);
  });

  it("chaque var(--color-*) de la feuille du hub est déclarée dans le thème", () => {
    const theme = GLOBALS.slice(GLOBALS.indexOf("@theme static {"));
    const utilises = new Set([...CSS_HUB.matchAll(/var\((--color-[a-z0-9-]+)/g)].map((m) => m[1]!));
    const manquants = [...utilises].filter((v) => !new RegExp(`^\\s*${v}:`, "m").test(theme));
    expect(manquants).toEqual([]);
  });

  it("aucune section, titre, libellé ni bouton du hub ne démarre à opacity: 0 (seuls les champs radio, les fiches et les ondes)", () => {
    const fautifs = regles(CSS_HUB)
      .filter((r) => /(^|;|\s)opacity:\s*0\s*;?(\s|$)/.test(r.corps))
      .map((r) => r.sel)
      .filter(
        (s) =>
          !/input|tact-r|\.fiche|\.onde|::before|::after|:not\(|:has\(|%/.test(s) &&
          !/\.hubm \.(?:bulle|fiche|tip)/.test(s),
      );
    expect(fautifs).toEqual([]);
  });

  it("aucune animation d'apparition ni minuterie au défilement ne masque du contenu", () => {
    expect(CSS_HUB).not.toMatch(/animation-timeline|view-timeline|scroll-timeline|@starting-style/);
    expect(CSS_HUB).not.toMatch(/animation:[^;]*\b(?:both|backwards)\b/);
    expect(CSS_HUB).not.toMatch(/IntersectionObserver/);
  });

  it("les couleurs de texte des fonds sombres ne reposent pas sur l'héritage du corps seul", () => {
    for (const sel of [".hubm .carte-sec {", ".hubm .leg h3 {"]) {
      const i = CSS_HUB.indexOf(sel);
      expect(i, sel).toBeGreaterThan(-1);
      expect(CSS_HUB.slice(i, CSS_HUB.indexOf("}", i))).toMatch(/color:\s*var\(--ivory\)/);
    }
  });
});
