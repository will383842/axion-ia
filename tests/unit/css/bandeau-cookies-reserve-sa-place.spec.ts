// @vitest-environment node
// Le bandeau des cookies est fixé en bas de l'écran. Sans place réservée, il couvrait le bouton final
// des pages courtes sans pied de page (portail : enquête, émargement, signature, mon compte), même après
// défilement jusqu'au bout : le visiteur ne pouvait pas cliquer avant d'avoir répondu au bandeau.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ID_BANNIERE_CONSENTEMENT } from "@/lib/analytics/surface-console";

type Noeud = { type: string; name?: string; params?: string; selector?: string; parent?: Noeud };
type Declaration = { prop: string; value: string; parent: Noeud };
// `postcss` n'est pas une dépendance directe : on prend celle de Tailwind.
const exiger = createRequire(join(process.cwd(), "package.json"));
const postcss = createRequire(exiger.resolve("@tailwindcss/postcss"))("postcss") as {
  parse(css: string): { walkDecls(f: (d: Declaration) => void): void };
};

/** Bandeau le plus haut mesuré (Inter, Liberation Sans, DejaVu Sans), de 320 à 1920 px, hors tunnel Meta. */
const HAUTEUR_MAX_PX = { petit: 153, grand: 198 };

function reserves(prop: string) {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  const trouvees: { selecteur: string; medias: string[]; px: number }[] = [];
  postcss.parse(css).walkDecls((d) => {
    const selecteur = d.parent.selector ?? "";
    if (d.prop !== prop || !selecteur.includes(ID_BANNIERE_CONSENTEMENT)) return;
    const medias: string[] = [];
    for (let n = d.parent.parent; n; n = n.parent) if (n.name === "media") medias.push(n.params!);
    trouvees.push({ selecteur, medias, px: Number.parseFloat(d.value) * 16 });
  });
  return trouvees;
}

describe.each([
  ["padding-bottom", "body"],
  ["scroll-padding-bottom", "html"],
])("bandeau des cookies affiché : %s sur %s", (prop, element) => {
  const regles = reserves(prop);
  const petit = regles.filter((r) => !r.medias.some((m) => m.includes("min-width")));
  const grand = regles.filter((r) => r.medias.some((m) => m.includes("min-width: 640px")));

  it("réserve au moins la hauteur du bandeau, sur petit et sur grand écran", () => {
    expect(petit).toHaveLength(1);
    expect(grand).toHaveLength(1);
    expect(petit[0]!.px).toBeGreaterThanOrEqual(HAUTEUR_MAX_PX.petit);
    expect(grand[0]!.px).toBeGreaterThanOrEqual(HAUTEUR_MAX_PX.grand);
  });

  it("seulement quand le bandeau est visible, jamais sur la console ni à l'impression", () => {
    expect(regles).toHaveLength(2);
    for (const { selecteur, medias } of regles) {
      expect(selecteur.startsWith(`${element}:has(`)).toBe(true);
      // Le script en ligne cache le bandeau par l'attribut `hidden` quand un choix existe.
      expect(selecteur).toContain(":not([hidden])");
      // La console masque le bandeau par `display: none` : il reste dans la page, donc `:has` le verrait.
      for (const coquille of [".admin-layout", ".admin-layout-v2", ".cc-app"]) {
        expect(selecteur).toContain(coquille);
      }
      expect(medias.some((m) => m.startsWith("screen"))).toBe(true);
    }
  });
});
