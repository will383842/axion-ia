// « Quel métier ? » et « Quelle taille ? » : écrits et essayés, montrés seulement le jour où le canal
// saura filtrer.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FiltresTrouver } from "../Filtres";
import { CANAL_SAIT_FILTRER } from "../filtres-canal";

const html = renderToStaticMarkup(<FiltresTrouver />);
const pastilles = [...html.matchAll(/<label[^>]*>[\s\S]*?<\/label>/g)].map((m) =>
  m[0].replace(/<[^>]+>/g, "").trim(),
);

describe("filtres à venir", () => {
  it("le canal ne sait pas encore : la constante est fausse, la page ne les monte pas", () => {
    expect(CANAL_SAIT_FILTRER).toBe(false);
    const vue = readFileSync(join(__dirname, "../VueTrouver.tsx"), "utf8");
    expect(vue).toContain("CANAL_SAIT_FILTRER ? <FiltresTrouver");
  });

  it("toutes les pastilles, visibles, sans défilement de côté, 18 px et 48 px", () => {
    expect(pastilles).toEqual([
      "Tous",
      "Artisans",
      "Commerces",
      "Restaurants",
      "Garages",
      "Cabinets",
      "Industrie",
      "Associations",
      "Toutes",
      "Très petite, 1 à 9 personnes",
      "Petite, 10 à 49",
      "Moyenne, 50 à 249",
      "Grande, 250 et plus",
    ]);
    expect(html).toContain("Quel métier ?");
    expect(html).toContain("Quelle taille ?");
    expect(html).toContain("flex-wrap");
    expect(html).not.toMatch(/overflow-x|nowrap/);
    expect(html).toContain("min-h-[48px]");
    expect(html).toContain("text-[18px]");
  });

  it("sans JavaScript : des boutons radio, « Tous » et « Toutes » choisis", () => {
    expect(html.match(/type="radio"/g)).toHaveLength(13);
    expect(html.match(/checked=""/g)).toHaveLength(2);
  });
});
