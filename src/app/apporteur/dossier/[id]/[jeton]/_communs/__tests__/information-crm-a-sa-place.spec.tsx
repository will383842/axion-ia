// C1 : la ligne d'information garde son texte, se lit en 18 px sans graisse, se range à la largeur du
// contenu ; sa feuille de placement ne touche jamais l'espace actuel et ne pose aucun autre fond sur elle.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { InformationCrm, TEXTE_INFORMATION_CRM } from "../InformationCrm";

const css = readFileSync(join(process.cwd(), "src/app/apporteur/information-crm.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/@media[^{]*\{/g, "");

describe("la ligne d'information sur le logiciel", () => {
  it("même texte, 18 px, largeur du contenu, sans fond propre", () => {
    const html = renderToStaticMarkup(<InformationCrm />);
    expect(html).toContain(TEXTE_INFORMATION_CRM.replace(/’/g, "’"));
    expect(html).toContain("text-[18px]");
    expect(html).toContain("max-w-5xl");
    expect(html).not.toMatch(/font-semibold|class="[^"]*\bbg-/);
  });

  it("chaque règle de placement exige un cadre du nouvel espace", () => {
    const selecteurs = [...css.matchAll(/([^{}]+)\{/g)].flatMap((m) =>
      m[1]!.trim().split(/,\s*(?![^()]*\))/),
    );
    expect(selecteurs.length).toBeGreaterThan(4);
    for (const s of selecteurs) expect(s).toContain("[data-cadre-v10]");
  });
});
