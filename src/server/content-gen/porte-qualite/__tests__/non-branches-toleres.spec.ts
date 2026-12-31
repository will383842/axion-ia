/**
 * Décision explicite de Will (2026-12-05, 22 h) : les six contrôles de la porte JAMAIS ÉCRITS
 * (B02, B04, B09, B10, B12, B16) ne bloquent plus tant qu'ils n'existent pas. Liste FERMÉE.
 * Tout le reste (critère écrit, même non évalué) bloque comme avant.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CRITERES, IDS_BLOQUANTS_PREVUS } from "../registre";
import { evaluerPorte, evaluerPorteAvec } from "../porte";
import { IDS_NON_BRANCHES_TOLERES } from "../non-branches";
import type { Critere } from "../types";
import { contenuValide, contexteValide } from "./fixtures";

const SIX = ["B02", "B04", "B09", "B10", "B12", "B16"];

describe("liste fermée des six contrôles jamais écrits", () => {
  it("est exactement B02, B04, B09, B10, B12, B16 et figée", () => {
    expect([...IDS_NON_BRANCHES_TOLERES]).toEqual(SIX);
    expect(Object.isFrozen(IDS_NON_BRANCHES_TOLERES)).toBe(true);
  });
  it("la copie de la chaîne (module pur) est identique", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/content-gen/chaine/contrat-porte.ts"),
      "utf8",
    );
    const m = /NON_BRANCHES_TOLERES: ReadonlyArray<string> = \[([^\]]+)\]/.exec(src);
    expect(m).not.toBeNull();
    expect([...m![1]!.matchAll(/"(B\d\d)"/g)].map((x) => x[1])).toEqual(SIX);
  });
  it("aucun des six n'est écrit au registre aujourd'hui (sinon la liste est périmée)", () => {
    const ecrits = new Set(CRITERES.map((c) => c.id));
    for (const id of SIX) expect(ecrits.has(id)).toBe(false);
  });
});

describe("verdict de la porte réelle", () => {
  it("contenu sain : publiable, les six consignés « non évalué, pas encore branché », aucun motif", () => {
    const v = evaluerPorte(contenuValide(), contexteValide());
    expect(v.verdict).toBe("publiable");
    expect(v.motifs).toEqual([]);
    expect(v.nonBranchesToleres?.map((n) => n.id)).toEqual(SIX);
    for (const n of v.nonBranchesToleres ?? []) {
      expect(n.raison).toMatch(/non évalué, pas encore branché/i);
    }
    expect(v.criteresAbsents).toEqual(expect.arrayContaining(SIX));
  });
  it("un critère écrit en échec bloque toujours", () => {
    const v = evaluerPorte(contenuValide({ titre: "IA et Qualiopi" }), contexteValide());
    expect(v.verdict).toBe("bloque");
    expect(v.motifs.some((m) => m.id === "B01")).toBe(true);
  });
  it("un critère écrit NON ÉVALUÉ (source indisponible, ex. B06) bloque toujours", () => {
    const v = evaluerPorte(
      contenuValide(),
      contexteValide({ voisinsSemantiques: { etat: "indisponible", raison: "x" } }),
    );
    expect(v.verdict).toBe("bloque");
    expect(v.motifs.find((m) => m.id === "B06")?.statut).toBe("non_evalue");
  });
  it("un critère prévu hors de la liste fermée et absent bloque (ex. B99 attendu)", () => {
    const v = evaluerPorteAvec(contenuValide(), contexteValide(), {
      idsAttendus: [...IDS_BLOQUANTS_PREVUS, "B99"],
    });
    expect(v.verdict).toBe("bloque");
    expect(v.motifs.find((m) => m.id === "B99")?.statut).toBe("non_evalue");
  });
  it.each(SIX)("%s devenu écrit REBLOQUE de lui-même s'il n'est pas évalué ou échoue", (id) => {
    const ecrit = (statut: "echec" | "non_evalue"): Critere => ({
      id,
      libelle: "test",
      famille: "doctrine",
      gravite: "bloquant",
      classe: "dur",
      derogation: false,
      seuil: () => "x",
      evaluer: () => ({ statut, raison: "r", preuves: [] }),
    });
    for (const statut of ["echec", "non_evalue"] as const) {
      const v = evaluerPorteAvec(contenuValide(), contexteValide(), {
        registre: [...CRITERES, ecrit(statut)],
      });
      expect(v.verdict).toBe("bloque");
      expect(v.motifs.some((m) => m.id === id)).toBe(true);
      expect(v.nonBranchesToleres?.some((n) => n.id === id)).toBe(false);
    }
  });
  it("un critère écrit qui LÈVE une erreur bloque (échec fermé), même parmi les six", () => {
    const casse: Critere = {
      id: "B09",
      libelle: "t",
      famille: "doctrine",
      gravite: "bloquant",
      classe: "dur",
      derogation: false,
      seuil: () => "x",
      evaluer: () => {
        throw new Error("boum");
      },
    };
    const v = evaluerPorteAvec(contenuValide(), contexteValide(), {
      registre: [...CRITERES, casse],
    });
    expect(v.verdict).toBe("bloque");
  });
  it("réglages illisibles : bloque, rien n'est toléré", () => {
    const v = evaluerPorte(contenuValide(), contexteValide({ reglages: {} as never }));
    expect(v.verdict).toBe("bloque");
    expect(v.nonBranchesToleres ?? []).toEqual([]);
  });
});

describe("la mention IA reste affichée (article publié sans relecture humaine)", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  it("le bandeau ne dépend d'aucun état de relecture et dit « rédigé avec l'aide de l'IA »", () => {
    const src = lire("src/components/marketing/AiContentDisclaimer.tsx");
    expect(src).toMatch(/rédigé avec l'aide de l'IA/);
    expect(src).not.toMatch(/reviewedBy|reviewed\b|isReviewed/);
    expect(src).toMatch(
      /interface AiContentDisclaimerProps\s*{\s*readonly locale: "fr" \| "en";\s*readonly className\?: string;\s*}/,
    );
  });
  it.each(["GuidePilier"])("le gabarit %s rend le bandeau sans condition", (g) => {
    const src = lire(`src/components/article-v2/gabarits/Gabarit${g}.tsx`);
    const lignes = src.split("\n");
    const i = lignes.findIndex((l) => l.includes("<AiContentDisclaimer"));
    expect(i).toBeGreaterThan(-1);
    expect(lignes[i]!.trim()).toBe("<AiContentDisclaimer locale={loc} />");
    expect(lignes[i - 1]!).not.toMatch(/&&|\?|:\s*$/);
  });
  it("la brève 2027 rend la mention IA sans condition", () => {
    const lignes = lire("src/app/[locale]/actualites/[slug]/_v2027/Corps.tsx").split("\n");
    const i = lignes.findIndex((l) => l.includes("{MENTION_IA_2027}"));
    expect(i).toBeGreaterThan(0);
    expect(lignes[i - 1]!.trim()).toBe('<p className="ac-ia">');
    expect(lignes[i - 2]!.trim()).not.toMatch(/&&|\?|:\s*$/);
  });
  it("l'article de blog 2027 rend la mention IA sans condition", () => {
    const lignes = lire("src/app/[locale]/blog/_v2027/CorpsArticle.tsx").split("\n");
    const i = lignes.findIndex((l) => l.includes("Article rédigé avec l’aide d’une IA générative"));
    expect(i).toBeGreaterThan(0);
    expect(lignes[i - 1]!.trim()).toBe('<p className="a-ia">');
    expect(lignes[i - 2]!.trim()).toBe("{p.complements?.infographies}");
  });
});

describe("l'automatique ne simule jamais une validation humaine", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  it.each([
    "src/server/queue/workers/content-gen-worker.ts",
    "src/server/queue/workers/content-publish-worker.ts",
    "src/server/content-gen/plan-365/publication-auto.ts",
    "src/server/content-gen/porte-qualite/point-final.ts",
  ])("%s ne pose jamais reviewedBy à une valeur non nulle", (f) => {
    const src = lire(f);
    const affectations = [...src.matchAll(/reviewedBy\s*:\s*([^,}\n]+)/g)].map((m) => m[1]!.trim());
    for (const a of affectations) {
      // lecture (`review.reviewedBy`), ou remise à zéro : jamais une chaîne ni un identifiant.
      expect(a === "null" || a === "review.reviewedBy" || /^[a-zA-Z_.]*reviewedBy$/.test(a)).toBe(
        true,
      );
    }
  });
});
