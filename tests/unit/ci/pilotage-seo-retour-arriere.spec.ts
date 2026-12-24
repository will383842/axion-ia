// RETOUR-ARRIERE-SEO : chaque interrupteur SEO a son retour arrière écrit dans R37.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const runbook = readFileSync("docs/runbooks/R37-pilotage-seo-interrupteurs.md", "utf8");
const [avant = "", section = ""] = runbook.split(
  "\n## Retour arrière, interrupteur par interrupteur",
);
const ecrits = new Map(
  [...section.matchAll(/^\|\s*`([A-Z0-9_]+)`\s*\|\s*(.+?)\s*\|$/gm)].map((m) => [m[1]!, m[2]!]),
);
const duTableau = [...avant.matchAll(/^\|\s*`([A-Z0-9_]+)`\s*\|/gm)].map((m) => m[1]!);

/** Lus par le code, absents du tableau des interrupteurs posables. */
const HORS_TABLEAU = [
  "BING_VOLUMES_ENABLED",
  "CONTENT_CHAINE_SUIVI",
  "CONTENT_SUIVI_MOTS_CLES",
  "EXPLORATION_SONDEUR_ROBOTS_ENABLED",
  "GSC_SITEMAP_SUBMIT_ENABLED",
  "INDEXATION_STAGNANT_ALERT_ENABLED",
  "JSONLD_VALIDATEUR_ENABLED",
  "SEO_CORRECTEUR_ENABLED",
  "SEO_CORRECTIONS_AUTO_ENABLED",
  "SEO_DEPLOIEMENTS_RELEVE_ENABLED",
  "SEO_INSPECTION_HORS_LISTE_ENABLED",
  "SEO_JOURNAL_DEPLOIEMENTS_ENABLED",
  "SEO_MOTIFS_ALERTE_ENABLED",
  "SEO_MOTIFS_JOUR_ENABLED",
  "SEO_PROPOSITIONS_MOTIFS_ENABLED",
  "SEO_VERIFICATEUR_ENABLED",
];

describe("R37 : retour arrière écrit pour chaque interrupteur", () => {
  it("la section et le tableau sont lus", () => {
    expect(duTableau.length).toBeGreaterThanOrEqual(25);
    expect(ecrits.size).toBeGreaterThan(duTableau.length);
  });

  it.each([...duTableau, ...HORS_TABLEAU])("%s", (cle) => {
    expect(ecrits.get(cle)?.length ?? 0).toBeGreaterThan(20);
  });

  it("aucun retour arrière pour un interrupteur que plus rien ne lit", () => {
    const cles = [...ecrits.keys()];
    const lus = execFileSync(
      "git",
      ["grep", "-ohwF", ...cles.flatMap((c) => ["-e", c]), "--", "src", "scripts", "prisma"],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    );
    const vus = new Set(lus.split("\n"));
    expect(cles.filter((c) => !vus.has(c))).toEqual([]);
  });
});
