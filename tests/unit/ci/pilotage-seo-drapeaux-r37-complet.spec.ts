// Le tableau de R37 est la référence : chaque interrupteur qu'il annonce « posable » doit l'être par
// coolify-drapeau.yml (liste fermée, une seule fois) avec la garde de cible que le tableau annonce.
// Ce test LIT le tableau : un interrupteur ajouté au runbook sans l'être au workflow rougit ici
// (c'est ainsi que trois clés — SEO_COHERENCE_PLAN_ENABLED, SEO_BATTEMENT_ENABLED,
// EXPLORATION_STATS_GSC_ENABLED — étaient annoncées sans pouvoir être allumées).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const runbook = readFileSync("docs/runbooks/R37-pilotage-seo-interrupteurs.md", "utf8");

type Ligne = { cle: string; cible: string };

/** Lignes du tableau : « | `CLE` | cible | … ». */
function lireTableau(texte: string): Ligne[] {
  const lignes: Ligne[] = [];
  for (const l of texte.split("\n")) {
    const m = l.match(/^\|\s*`([A-Z][A-Z0-9_]+)`\s*\|\s*\**([a-z-]+)\**\s*\|/);
    if (m) lignes.push({ cle: m[1]!, cible: m[2]! });
  }
  return lignes;
}

/** Clés d'une garde `[[ "$CLE" =~ ^(A|B)$ ]] && [ "$CIBLE" != "<cible>" ]` (ou `= "CLE"`). */
function clesGardees(cible: string): string[] {
  const cles: string[] = [];
  const re =
    /if \[\[? "\$CLE" (?:=~ \^\(?([^$]*?)\)?\$|= "([A-Z0-9_]+)") \]\]? && \[ "\$CIBLE" != "([a-z-]+)" \]/g;
  for (const m of drapeau.matchAll(re)) {
    if (m[3] !== cible) continue;
    const brut = m[1] ?? m[2] ?? "";
    cles.push(...brut.split("|").filter(Boolean));
  }
  return cles;
}

const tableau = lireTableau(runbook);
// CONTENT_PILOTAGE_SEO est une consigne : le workflow ne refuse aucune cible (voir R37).
const POSABLES = tableau.filter((l) => l.cle !== "CONTENT_PILOTAGE_SEO");

describe("R37 ↔ coolify-drapeau.yml : tout interrupteur du tableau est posable", () => {
  it("le tableau est lu (garde contre un format qui changerait)", () => {
    expect(POSABLES.length).toBeGreaterThanOrEqual(18);
    for (const l of POSABLES) expect(["worker", "site", "les-deux"]).toContain(l.cible);
  });

  it.each(POSABLES.map((l) => [l.cle, l.cible] as const))(
    "%s (%s) est dans la liste fermée, une seule fois",
    (cle) => {
      expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))?.length).toBe(1);
    },
  );

  it.each(POSABLES.map((l) => [l.cle, l.cible] as const))(
    "%s est gardé sur la cible « %s » du tableau",
    (cle, cible) => {
      if (cible === "worker") expect(clesGardees("worker")).toContain(cle);
      else if (cible === "site") expect(clesGardees("site")).toContain(cle);
      else {
        expect(clesGardees("worker")).not.toContain(cle);
        expect(clesGardees("site")).not.toContain(cle);
        expect(clesGardees("les-deux")).toContain(cle);
      }
    },
  );

  it("aucune clé n'est gardée sur « worker » sans figurer au tableau (pas de fantôme)", () => {
    const connues = new Set(tableau.map((l) => l.cle));
    // Les gardes worker historiques hors pilotage SEO (plan 365, chaîne éditoriale) ne sont pas dans R37.
    const fantomes = clesGardees("worker").filter(
      (c) => /^(SEO_|EXPLORATION_|GSC_|SOURCES_SITE)/.test(c) && !connues.has(c),
    );
    expect(fantomes).toEqual([]);
  });
});
