import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { OG_IMAGE_HAUTEUR, OG_IMAGE_LARGEUR } from "@/lib/og-format";

/**
 * Le cadre `.visuel__cadre` doit avoir le ratio exact des couvertures générées
 * (OG_IMAGE_LARGEUR × OG_IMAGE_HAUTEUR). Sinon `object-fit: cover` rogne l'image
 * et le logo / le texte des couvertures touchent le bord.
 */
const css = readFileSync(join(process.cwd(), "src/styles/article-v2/socle.css"), "utf8");

function regles(source: string): { selecteur: string; corps: string }[] {
  const sortie: { selecteur: string; corps: string }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    sortie.push({ selecteur: m[1]!.trim(), corps: m[2]! });
  }
  return sortie;
}

describe("ratio du cadre de couverture d'article", () => {
  const cibles = regles(css).filter((r) => /\.visuel__cadre(?![\w-])/.test(r.selecteur));

  it("cible au moins une règle .visuel__cadre avec un aspect-ratio", () => {
    expect(cibles.some((r) => /aspect-ratio/.test(r.corps))).toBe(true);
  });

  it("chaque aspect-ratio de .visuel__cadre égale la dimension des couvertures", () => {
    for (const r of cibles) {
      for (const d of r.corps.matchAll(/aspect-ratio\s*:\s*([^;]+);/g)) {
        const [l, h] = d[1]!.split("/").map((x) => Number(x.trim()));
        expect(l! * OG_IMAGE_HAUTEUR, `${r.selecteur} : ${d[1]}`).toBe(h! * OG_IMAGE_LARGEUR);
      }
    }
  });
});
