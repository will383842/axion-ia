/**
 * Espace formateur v2027, lot C (accueil « À faire ») : clé éteinte = enfants tels quels ; clé allumée = feuilles,
 * conteneur `.efc` et résumé ; feuille sans hex, cloisonnée ; aucun `<main>` ajouté. Et les feuilles A et B ne visent
 * plus aucune classe Tailwind (classes dédiées seulement).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HabillageC } from "@/app/[locale]/espace-formateur/_habillage-c";

const RACINE = resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");
const sansCommentaires = (c: string) => c.replace(/\/\*[\s\S]*?\*\//g, "");

describe("HabillageC", () => {
  it("clé éteinte : enfants tels quels", () => {
    const html = renderToStaticMarkup(
      <HabillageC actif={false} missions={1} aSigner={1} aTraiter={1}>
        <h1>À faire</h1>
      </HabillageC>,
    );
    expect(html).toBe("<h1>À faire</h1>");
  });
  it("clé allumée : feuilles, conteneur et résumé, aucun <main>", () => {
    const html = renderToStaticMarkup(
      <HabillageC actif missions={2} aSigner={0} aTraiter={1}>
        <h1>À faire</h1>
      </HabillageC>,
    );
    expect(html).toContain("espace-formateur-c.css");
    expect(html).toContain("espace-formateur-b.css");
    expect(html).toContain('class="efc"');
    expect(html).toContain("<span>missions</span>");
    expect(html).toContain("<span>à traiter</span>");
    expect(html).not.toMatch(/<main[\s>]/);
  });
});

describe("feuilles de l'espace formateur", () => {
  it("lot C : aucun hex, toutes les règles sous .p27 .efc", () => {
    const css = sansCommentaires(lire("public/refonte/pages/espace-formateur-c.css"));
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    const sel = [...css.matchAll(/(?:^|})\s*([^{}@]+)\{/g)].map((m) => m[1]!.trim());
    expect(sel.length).toBeGreaterThan(10);
    for (const b of sel) for (const s of b.split(",")) expect(s.trim()).toMatch(/^\.p27 \.efc/);
  });
  it.each(["a", "b", "c"])("lot %s : aucun sélecteur ne vise une classe Tailwind", (l) => {
    const css = sansCommentaires(lire(`public/refonte/pages/espace-formateur-${l}.css`));
    const sel = [...css.matchAll(/(?:^|})\s*([^{}@]+)\{/g)].map((m) => m[1]!).join(" ");
    expect(sel).not.toMatch(
      /\.(text-(sm|xs|lg|fg-muted)|rounded(-[a-z]+)?|border-border|opacity-\d+|shadow-card|space-y-\d|mt-\d+|underline|tabular-nums|overflow-x-auto)\b/,
    );
  });
});
