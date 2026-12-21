/**
 * Lot A (espace formateur, refonte 2027) : l'habillage ne change rien clé éteinte, et sa feuille reste cloisonnée.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HabillageA } from "../_habillage-a";

const css = readFileSync("public/refonte/pages/espace-formateur-a.css", "utf8");

describe("HabillageA", () => {
  it("clé éteinte : rend les enfants tels quels", () => {
    const html = renderToStaticMarkup(
      <HabillageA actif={false} variante="dossier">
        <h1>Mon dossier</h1>
      </HabillageA>,
    );
    expect(html).toBe("<h1>Mon dossier</h1>");
  });
  it("clé allumée : un conteneur et la feuille du lot, rien d'autre", () => {
    const html = renderToStaticMarkup(
      <HabillageA actif variante="dossier">
        <h1>Mon dossier</h1>
      </HabillageA>,
    );
    expect(html).toContain('<div class="efa"><h1>Mon dossier</h1></div>');
    expect(html).toContain("espace-formateur-a.css");
    expect(html).not.toMatch(new RegExp("<" + "main[\\s>]"));
  });
});

describe("espace-formateur-a.css", () => {
  const sansCommentaires = css.replace(/\/\*[\s\S]*?\*\//g, "");
  it("aucun hex : jetons de globals.css seulement", () => {
    expect(sansCommentaires).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
  it("toute règle est sous `.p27 .efa` : rien ne fuit hors du lot A", () => {
    const selecteurs = sansCommentaires
      .replace(/@media[^{]*\{/g, "")
      .split("}")
      .map((b) => b.split("{")[0]?.trim() ?? "")
      .filter((x) => x !== "" && !x.startsWith("@"))
      .flatMap((x) => x.split(","))
      .map((x) => x.trim());
    expect(selecteurs.length).toBeGreaterThan(20);
    for (const s of selecteurs) expect(s, s).toMatch(/^\.p27 \.efa/);
  });
});
