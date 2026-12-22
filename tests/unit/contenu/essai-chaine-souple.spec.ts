// @vitest-environment node
/**
 * C44 lot 3 : l'essai de la chaîne souple, en mode --sec (aucun appel réel, aucune base).
 */
import { describe, expect, it, vi } from "vitest";
import {
  PLAFOND_ESSAI_USD,
  afficherBilan,
  choisirTitres,
  codeSortie,
  creerLanceurSec,
  executerEssai,
  lireIdentifiantsCatalogue,
  lireOptions,
  resumeMarkdown,
  type Lanceur,
} from "../../../scripts/contenu/essai-chaine-souple";
import { readFileSync } from "node:fs";
import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";

const catalogue = lireIdentifiantsCatalogue(
  readFileSync("docs/contenu/titres-2027-priorite.csv", "utf8"),
);

describe("choix des titres", () => {
  it("le catalogue compte 200 titres, tous présents dans le plan", () => {
    expect(catalogue).toHaveLength(200);
    for (const id of catalogue) expect(PLAN_COMPLET.some((s) => s.id === id)).toBe(true);
  });
  it("graine fixe : même tirage, 5 titres distincts", () => {
    const a = choisirTitres(catalogue, { graine: 44 });
    expect(a).toEqual(choisirTitres(catalogue, { graine: 44 }));
    expect(new Set(a).size).toBe(5);
    expect(a).not.toEqual(choisirTitres(catalogue, { graine: 45 }));
  });
  it("--ids prime ; un identifiant hors catalogue est refusé", () => {
    expect(choisirTitres(catalogue, { ids: [catalogue[0]!, catalogue[3]!] })).toEqual([
      catalogue[0],
      catalogue[3],
    ]);
    expect(() => choisirTitres(catalogue, { ids: ["ZZZ"] })).toThrow(/absents/);
  });
});

describe("mode sec par défaut", () => {
  it("sans option : sec ; --vrai : vrai ; les deux : refus", () => {
    expect(lireOptions([]).mode).toBe("sec");
    expect(lireOptions(["--vrai"]).mode).toBe("vrai");
    expect(() => lireOptions(["--sec", "--vrai"])).toThrow();
  });
  it("le lanceur sec n'appelle ni le réseau ni la base", async () => {
    const fetchEspion = vi.fn();
    vi.stubGlobal("fetch", fetchEspion);
    const ids = choisirTitres(catalogue, { graine: 44 });
    const bilan = await executerEssai({ mode: "sec", ids, lancer: creerLanceurSec() });
    expect(fetchEspion).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    expect(bilan.lignes).toHaveLength(5);
    expect(bilan.totalUsd).toBeLessThanOrEqual(PLAFOND_ESSAI_USD);
    expect(codeSortie(bilan)).toBe(0);
  });
});

describe("plafond et arrêt", () => {
  it("le plafond est 3 $ en dur et ne se relève pas", async () => {
    expect(PLAFOND_ESSAI_USD).toBe(3);
    const b = await executerEssai({
      mode: "sec",
      ids: catalogue.slice(0, 1),
      lancer: creerLanceurSec(0.1),
      plafondUsd: 99,
    });
    expect(b.plafondUsd).toBe(3);
  });
  it("à 3 $ atteint, il s'arrête et liste ce qui reste", async () => {
    const lancer = vi.fn(creerLanceurSec(1.5));
    const ids = catalogue.slice(0, 5);
    const b = await executerEssai({ mode: "sec", ids, lancer });
    expect(lancer).toHaveBeenCalledTimes(2);
    expect(b.arretPlafond).toBe(true);
    expect(b.totalUsd).toBeCloseTo(3);
    expect(b.restants.map((r) => r.id)).toEqual(ids.slice(2));
    const texte = afficherBilan(b);
    expect(texte).toContain("ARRÊT : plafond atteint");
    expect(texte).toContain(ids[4]!);
  });
  it("le budget restant est transmis au lanceur", async () => {
    const vus: number[] = [];
    const lancer: Lanceur = async (besoin, sujet, reste) => {
      vus.push(reste);
      return creerLanceurSec(1)(besoin, sujet, reste);
    };
    await executerEssai({ mode: "sec", ids: catalogue.slice(0, 3), lancer });
    expect(vus).toEqual([3, 2, 1]);
  });
});

describe("verdicts et résumé", () => {
  it("un défaut de FOND retient ; la forme seule est publiable ; la forme bloquante fait échouer", async () => {
    const lancer: Lanceur = async (besoin, sujet) => {
      const base = (await creerLanceurSec(0.5)(besoin, sujet, 3)).issue;
      if (sujet.id === catalogue[0]) {
        return {
          issue: {
            issue: "abandonne",
            code: "chiffre_hors_dossier",
            raison: "chiffre sans source",
            etatAtteint: "redige",
            coutUsd: 0.5,
          },
          jetonsEntree: 10,
          jetonsSortie: 5,
        } as never;
      }
      if (sujet.id === catalogue[1]) {
        return {
          issue: {
            issue: "abandonne",
            code: "meta_longueur",
            raison: "trop longue",
            etatAtteint: "porte",
            coutUsd: 0.5,
          },
          jetonsEntree: 10,
          jetonsSortie: 5,
        } as never;
      }
      return { issue: base, jetonsEntree: 10, jetonsSortie: 5 };
    };
    const b = await executerEssai({ mode: "sec", ids: catalogue.slice(0, 3), lancer });
    expect(b.lignes.map((l) => l.verdict)).toEqual([
      "retenu pour le FOND",
      "bloqué pour la FORME",
      "publiable",
    ]);
    expect(codeSortie(b)).toBe(1);
  });
  it("le résumé markdown a ses colonnes, sans adresse de console ni nom de client", async () => {
    const b = await executerEssai({
      mode: "sec",
      ids: choisirTitres(catalogue, { graine: 44 }),
      lancer: creerLanceurSec(),
    });
    const md = resumeMarkdown(b, "2026-12-22");
    expect(md).toContain("# C44 : résultat de l'essai de la chaîne souple");
    expect(md).toContain("## Publiés avec avertissements");
    expect(md).toContain("| Identifiant | Titre | Coût | Avertissements de FORME | Verdict |");
    expect(md).toContain("publiable");
    expect(md).toContain("Total :");
    expect(md).not.toMatch(/https?:\/\//);
    expect(md).not.toMatch(/console/i);
    for (const l of b.lignes) expect(md).toContain(`| ${l.id} |`);
  });
});
