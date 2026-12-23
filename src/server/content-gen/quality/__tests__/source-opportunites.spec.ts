/**
 * Tests : source « opportunités » de la file `maj-articles` (lot 22) — MODE PROPOSITION.
 * Module pur : aucune base, aucun Redis, aucun Claude.
 */
import { describe, expect, it, vi } from "vitest";
import {
  MAX_PROPOSITIONS_PAR_SEMAINE,
  jobDeValidation,
  proposerOpportunites,
  selectionnerPropositions,
  slugsValides,
  sourceOpportunitesActive,
  type DependancesSourceOpportunites,
  type OpportuniteContenu,
  type PropositionMaj,
} from "../source-opportunites";
import { slugsForcesDe } from "../file-maj-articles-worker";

const ACTIF = { MAJ_ARTICLES_ACTIVE: "true", MAJ_ARTICLES_OPPORTUNITES: "true" } as const;

const opp = (slug: string, gain: number, source: OpportuniteContenu["source"] = "declin") =>
  ({ slug, source, gainClics: gain, confiance: 0.8, motif: "m" }) satisfies OpportuniteContenu;

function deps(
  over: Partial<DependancesSourceOpportunites> = {},
): DependancesSourceOpportunites & { ecrits: PropositionMaj[] } {
  const ecrits: PropositionMaj[] = [];
  return {
    env: ACTIF,
    lireOpportunites: vi.fn(async () => [opp("a", 10), opp("b", 50), opp("c", 30), opp("d", 40)]),
    propositionsDeLaSemaine: vi.fn(async () => []),
    enregistrerProposition: vi.fn(async (p: PropositionMaj) => void ecrits.push(p)),
    semaine: "2026-W49",
    ecrits,
    ...over,
  };
}

describe("interrupteurs", () => {
  it("éteint par défaut", () => {
    expect(sourceOpportunitesActive({})).toBe(false);
    expect(sourceOpportunitesActive({ MAJ_ARTICLES_OPPORTUNITES: "true" })).toBe(false);
    expect(sourceOpportunitesActive({ MAJ_ARTICLES_ACTIVE: "true" })).toBe(false);
    expect(sourceOpportunitesActive({ ...ACTIF, MAJ_ARTICLES_ACTIVE: "1" })).toBe(false);
    expect(sourceOpportunitesActive(ACTIF)).toBe(true);
  });

  it("MAJ_ARTICLES_ACTIVE éteint : rien n'est lu ni écrit", async () => {
    const d = deps({ env: { MAJ_ARTICLES_OPPORTUNITES: "true" } });
    const r = await proposerOpportunites(d);
    expect(r.statut).toBe("desactive");
    expect(d.lireOpportunites).not.toHaveBeenCalled();
    expect(d.propositionsDeLaSemaine).not.toHaveBeenCalled();
    expect(d.enregistrerProposition).not.toHaveBeenCalled();
  });
});

describe("plafond hebdomadaire", () => {
  it("jamais plus de 3 articles par semaine, les plus gros gains d'abord", async () => {
    const d = deps();
    const r = await proposerOpportunites(d);
    expect(MAX_PROPOSITIONS_PAR_SEMAINE).toBe(3);
    expect(r.statut).toBe("propose");
    expect(d.ecrits.map((p) => p.slug)).toEqual(["b", "d", "c"]);
  });

  it("compte ce qui a déjà été proposé la même semaine", async () => {
    const deja: PropositionMaj[] = [2, 3].map((i) => ({
      slug: `x${i}`,
      source: "declin",
      semaine: "2026-W49",
      etat: "a_valider",
      gainClics: 1,
      motif: "m",
    }));
    const d = deps({ propositionsDeLaSemaine: vi.fn(async () => deja) });
    await proposerOpportunites(d);
    expect(d.ecrits).toHaveLength(1);
  });

  it("n'en repropose aucune quand le plafond est atteint ni un slug déjà proposé", () => {
    const deja = (s: string): PropositionMaj => ({
      slug: s,
      source: "declin",
      semaine: "2026-W49",
      etat: "a_valider",
      gainClics: 1,
      motif: "m",
    });
    expect(
      selectionnerPropositions([opp("z", 9)], [deja("1"), deja("2"), deja("3")], "2026-W49"),
    ).toEqual([]);
    expect(
      selectionnerPropositions([opp("1", 9), opp("2", 5)], [deja("1")], "2026-W49").map(
        (p) => p.slug,
      ),
    ).toEqual(["2"]);
  });

  it("dédoublonne un slug présent dans les deux sources et écarte les slugs invalides", () => {
    const r = selectionnerPropositions(
      [opp("a", 5), opp("a", 9, "bien_classee_jamais_citee"), opp("Pas Valide!", 99), opp("", 99)],
      [],
      "2026-W49",
    );
    expect(r.map((p) => p.slug)).toEqual(["a"]);
    expect(r[0]?.gainClics).toBe(9);
  });
});

describe("aucune application sans validation de Will", () => {
  it("toute proposition naît « a_valider » et la sélection n'en valide aucune", async () => {
    const d = deps();
    await proposerOpportunites(d);
    expect(d.ecrits.every((p) => p.etat === "a_valider")).toBe(true);
    expect(slugsValides(d.ecrits)).toEqual([]);
  });

  it("seules les propositions validées donnent des slugs, 3 au plus", () => {
    const p = (slug: string, etat: PropositionMaj["etat"]): PropositionMaj => ({
      slug,
      source: "declin",
      semaine: "2026-W49",
      etat,
      gainClics: 1,
      motif: "m",
    });
    expect(
      slugsValides([p("a", "validee"), p("b", "a_valider"), p("c", "rejetee"), p("d", "validee")]),
    ).toEqual(["a", "d"]);
    expect(slugsValides(["a", "b", "c", "d", "e"].map((s) => p(s, "validee")))).toHaveLength(3);
  });
});

describe("compatibilité avec l'ancien worker (AGENTS.md, « DEUX conteneurs »)", () => {
  it("le job posé ne porte que { tick, slugs } : la forme existante", () => {
    const job = jobDeValidation(["a", "b"], "2026-12-04T10:00:00Z");
    expect(Object.keys(job).sort()).toEqual(["slugs", "tick"]);
    expect(slugsForcesDe(job)).toEqual(["a", "b"]);
  });

  it("n'élargit pas la liste fermée : aucun import de la file ni de Redis ou Prisma", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const src = readFileSync(
      join(process.cwd(), "src/server/content-gen/quality/source-opportunites.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/from "@\/lib\/(prisma|redis)"/);
    expect(src).not.toMatch(/process\.env\[?\.?["']?MAJ_ARTICLES_SLUGS/);
  });
});
