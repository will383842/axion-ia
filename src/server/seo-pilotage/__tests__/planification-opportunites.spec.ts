import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import * as planification from "../planification";
import {
  PATTERN_SEO_INGESTION,
  PATTERN_SEO_MESURE_EFFETS,
  PATTERN_SEO_OPPORTUNITES,
  PATTERN_SEO_PROPOSITIONS,
  PATTERN_SEO_PURGE,
  PATTERN_SEO_RATTRAPAGE,
  PATTERN_SEO_RECALCUL,
} from "../planification";

describe("cadences des tâches du lot 1 (opportunités, propositions, mesure d'effets)", () => {
  it("opportunités : hebdomadaire, le lundi, jamais sur la minute 0 ni sur une cadence existante", () => {
    expect(PATTERN_SEO_OPPORTUNITES).toBe("7 10 * * 1");
    const prises = new Set([
      PATTERN_SEO_INGESTION,
      PATTERN_SEO_RATTRAPAGE,
      PATTERN_SEO_PURGE,
      PATTERN_SEO_RECALCUL,
    ]);
    for (const p of [
      PATTERN_SEO_OPPORTUNITES,
      PATTERN_SEO_PROPOSITIONS,
      PATTERN_SEO_MESURE_EFFETS,
    ]) {
      expect(prises.has(p)).toBe(false);
      expect(p.split(" ")[0]).not.toBe("0");
    }
  });

  it.each(["PATTERN_SEO_EMAILS_GSC", "PATTERN_SEO_CLARITY"] as const)(
    "%s : créneau à elle seule, jamais sur la minute 0",
    (nom) => {
      const memes = Object.entries(planification)
        .filter(([cle, valeur]) => cle.startsWith("PATTERN_SEO_") && valeur === planification[nom])
        .map(([cle]) => cle);
      expect(memes).toEqual([nom]);
      expect(planification[nom].split(" ")[0]).not.toBe("0");
    },
  );

  it("queues.ts programme les trois noms, et les nouveaux noms sont à la FIN de la liste", () => {
    const src = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    for (const t of ["opportunites", "propositions", "mesure-effets"]) {
      expect(src).toMatch(new RegExp(`tache: "${t}", pattern: PATTERN_SEO_`));
    }
    const w = readFileSync(
      join(process.cwd(), "src/server/queue/workers/seo-pilotage-worker.ts"),
      "utf8",
    );
    const liste = w.slice(w.indexOf("TACHES_SEO_PILOTAGE = ["), w.indexOf("] as const"));
    const noms = [...liste.matchAll(/"([a-z-]+)"/g)]
      .map((m) => m[1])
      .filter((n) => n !== "entite" && n !== "rapport-mensuel");
    expect(noms.slice(-41, -38)).toEqual(["opportunites", "propositions", "mesure-effets"]);
    // Lots 9, 23, 16, 15, 21, 24, 25, 26, 30, 31, 22, 29 puis les alertes : à la fin (un ancien worker les ignore).
    expect(noms.slice(-38)).toEqual([
      "citabilite",
      "meta-statiques",
      "exploration",
      "exploration-dossiers",
      "sondes",
      "liens",
      "ingestion-gsc-types",
      "apparences-gsc",
      "hote",
      "controle-images",
      "sources-site",
      "propositions-maj",
      "tendances-indexation",
      "stats-exploration-gsc",
      "sondeur-robots",
      "alertes",
      "coherence-plan",
      "battement",
      "inventaire-urls",
      "inspection-hors-liste",
      "jsonld-validateur",
      "bing-releve-jour",
      "etalonnage-marque",
      "motifs-jour",
      "propositions-motifs",
      "gsc-horaire",
      "echantillon-familles",
      "analytique-horaire",
      "enrichis-serie",
      "plans-du-site",
      "sources-trafic",
      "offres-google",
      "veille-google",
      "veille-docs-google",
      "pages-temoins",
      "gsc-ia-generative",
      "emails-gsc",
      "clarity",
    ]);
    expect(noms.slice(0, 8)).toEqual([
      "ingestion-gsc",
      "rattrapage-gsc",
      "purge",
      "recalcul",
      "inspection",
      "robots-ia",
      "panel-geo",
      "bing-releve",
    ]);
  });
});
