/**
 * Options de la ligne de commande, périmètre `--only` et gardes du script.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { refusEcritureSansOnly } from "./ecriture";
import { type ListeEtiquettes, empreinteAvecEtiquettes, etatDesEtiquettes } from "./etiquettes";
import { deciderArticle, gardeOnly, idsInconnus, lireOptions, sectionIdsInconnus } from "./options";
import type { Proposition } from "./plan";

const A = "69d87206-f479-40b5-8cd2-719cf333c79b";
const B = "11111111-2222-3333-4444-555555555555";
const proposition = { cle: "article:a" } as Proposition;

describe("lireOptions : --only vide ou mal formé refusé dans tous les modes", () => {
  const mauvais: [string, string[]][] = [
    ["vide", ["--only="]],
    ["virgule seule", ["--only=,"]],
    ["virgule finale", [`--only=${A},`]],
    ["sans valeur", ["--only"]],
    ["séparé par un espace", ["--only", A]],
    ["pas un uuid", ["--only=pas-un-uuid"]],
    ["un uuid et un intrus", [`--only=${A},x`]],
    ["répété", [`--only=${A}`, "--only="]],
  ];
  for (const mode of ["--dry-run", "--apply", "--restore"])
    it.each(mauvais)(`${mode} : %s`, (_cas, args) => {
      expect(() => lireOptions([mode, ...args])).toThrow(/--only/);
    });

  it("un uuid ou une liste de deux : acceptés", () => {
    expect(lireOptions(["--restore", `--only=${A}`]).only).toEqual(new Set([A]));
    expect(lireOptions(["--apply", `--only=${A}, ${B}`]).only).toEqual(new Set([A, B]));
  });

  it("sans --only : dry-run permis, restore refusé à l'écriture", () => {
    const essai = lireOptions([]);
    expect(essai).toMatchObject({ mode: "dry-run", only: null });
    expect(refusEcritureSansOnly(essai.mode, essai.only)).toBeNull();
    const retour = lireOptions(["--restore"]);
    expect(refusEcritureSansOnly(retour.mode, retour.only)).toContain("--restore exige --only");
  });

  it("un uuid en majuscules est accepté et ressort en minuscules", () => {
    const maj = A.toUpperCase();
    expect(maj).not.toBe(A);
    expect(lireOptions(["--restore", `--only=${maj}`]).only).toEqual(new Set([A]));
  });

  it.each(["--onyl=x", "--aply", "--plan-sha", "--report", A, "--"])(
    "argument inconnu « %s » refusé",
    (arg) => {
      expect(() => lireOptions(["--dry-run", arg])).toThrow(/Argument inconnu/);
    },
  );

  it("tous les arguments connus, dont ceux du workflow", () => {
    expect(
      lireOptions([
        "--apply",
        "--overrides=o.json",
        "--report=r.md",
        "--urls=u.txt",
        "--plan-sha=abc",
        `--only=${A}`,
      ]),
    ).toEqual({
      mode: "apply",
      planSha: "abc",
      only: new Set([A]),
      rapport: "r.md",
      overrides: "o.json",
      urls: "u.txt",
    });
  });

  it("deux modes refusés", () => {
    expect(() => lireOptions(["--apply", "--restore"])).toThrow(/Un seul mode/);
  });
});

describe("périmètre", () => {
  it("gardeOnly : tout sans only, sinon les seuls ids listés", () => {
    expect(gardeOnly(null)(A)).toBe(true);
    expect(gardeOnly(new Set([A]))(A)).toBe(true);
    expect(gardeOnly(new Set([A]))(B)).toBe(false);
  });

  it("article non retenu : l'étiquette seule, les textes ne sont pas lus", () => {
    const textes = vi.fn(() => proposition);
    const seule = vi.fn(() => proposition);
    expect(deciderArticle(false, textes, seule)).toEqual({
      finale: proposition,
      seule: proposition,
    });
    expect(textes).not.toHaveBeenCalled();
    expect(deciderArticle(false, textes, () => null)).toEqual({ finale: null, seule: null });
  });

  it("article retenu : textes et étiquettes, jamais marqué « étiquette seule »", () => {
    const seule = vi.fn(() => proposition);
    expect(deciderArticle(true, () => proposition, seule)).toEqual({
      finale: proposition,
      seule: null,
    });
    expect(seule).not.toHaveBeenCalled();
  });

  it("ids de --only sans contenu : listés", () => {
    expect(idsInconnus(new Set([A, B]), [A])).toEqual([B]);
    expect(idsInconnus(null, [A])).toEqual([]);
    expect(sectionIdsInconnus([B]).join("\n")).toContain(`- ${B}`);
    expect(sectionIdsInconnus([])).toEqual([]);
  });
});

describe("article introuvable et --only", () => {
  const liste: ListeEtiquettes = { present: ["n"], absent: ["n"] };
  const articles = [
    {
      id: A,
      translations: [{ id: B, locale: "fr", slug: "present" }],
      etiquettes: [{ id: "t", nom: "n" }],
    },
  ];
  const etats = (only: Set<string> | null, l = liste) =>
    etatDesEtiquettes(l, articles, ["n"], only);

  it("sans only : signalé", () => {
    expect(etats(null).map((e) => e.etat)).toEqual(["a-detacher", "article-introuvable"]);
  });

  it("avec only : ni affiché ni dans l'empreinte", () => {
    expect(etats(new Set([A])).map((e) => e.slug)).toEqual(["present"]);
    const ailleurs = new Set(["99999999-9999-9999-9999-999999999999"]);
    expect(etats(ailleurs)).toEqual([]);
    expect(empreinteAvecEtiquettes("x", etats(ailleurs))).toBe("x");
  });

  it("tous les articles trouvés : empreinte inchangée (valeurs figées avant ce correctif)", () => {
    const complet: ListeEtiquettes = { present: ["n"] };
    expect(empreinteAvecEtiquettes("x", etats(null, complet))).toBe(
      "390a475a8642c423288ab41aef488bdae8b9bed6835d5426cb79cc9f1852ddc1",
    );
    expect(empreinteAvecEtiquettes("x", etats(new Set(["z"]), complet))).toBe("x");
  });
});

// Le script ouvre une base à l'import : ses gardes se verrouillent par lecture de la source, sans les
// commentaires (une ligne mise en commentaire doit rougir).
describe("gardes du script", () => {
  const script = readFileSync(
    resolve(process.cwd(), "scripts/content-gen/retrait-mentions-financement.ts"),
    "utf8",
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\s+/g, " ");
  const position = (texte: string): number => {
    const i = script.indexOf(texte);
    expect(i, texte).toBeGreaterThan(-1);
    return i;
  };

  it("options lues par le module testé, périmètre par gardeOnly", () => {
    position("const o = lireOptions(process.argv.slice(2));");
    position("const garde = gardeOnly(o.only);");
  });

  it("apply et restore sans --only : refusés avant toute lecture du plan et avant la restauration", () => {
    const garde = position(
      "const refus = refusEcritureSansOnly(o.mode, o.only); if (refus) throw new Error(refus);",
    );
    expect(garde).toBeLessThan(position("await construirePlan(o)"));
    expect(garde).toBeLessThan(position("await restaurer("));
  });

  it.each([
    ["traductions", "if (!garde(t.id)) continue;"],
    ["FAQ", "if (!garde(f.id)) continue;"],
    ["offres", "if (!garde(j.id)) continue;"],
    ["articles", "deciderArticle( garde(a.id),"],
  ])("filtre only : %s", (_cas, texte) => {
    position(texte);
  });

  it("only transmis aux étiquettes et à la restauration", () => {
    expect(script).toMatch(/etatDesEtiquettes\([^;]*?, o\.only, \);/);
    position("await restaurer(depot, o.only, urlsDe,");
  });

  it("étiquette seule : retenue puis transmise à l'écriture", () => {
    position("if (seule) { propositions.push(seule); detachementsSeuls.add(seule.cle); }");
    position("await appliquer(depot, propositions, detachementsSeuls, sha);");
  });

  it("restore-dernier : le PLAN_SHA demandé est transmis à la restauration", () => {
    position('const passage = o.mode === "restore-dernier" ? o.planSha : null;');
    position("await restaurer(depot, o.only, urlsDe, parTraductionFr, passage);");
  });

  it("PLAN_SHA couvre étiquettes, citations et remplacements, et --plan-sha est comparé avant d'écrire", () => {
    position(
      "const sha = empreinteAvecRemplacements( empreinteAvecCitations( empreinteAvecEtiquettes(empreintePlan(propositions), etiquettes), citations, ), remplacements, );",
    );
    const absent = position("if (!o.planSha) throw new Error(");
    const different = position("if (o.planSha !== sha) throw new Error(");
    const ecriture = position("await appliquer(");
    expect(absent).toBeLessThan(ecriture);
    expect(different).toBeLessThan(ecriture);
  });

  it("restauration : traductions françaises seulement, et leurs articles", () => {
    position(
      'where: { id: { in: [...o.only] }, locale: "fr" }, select: { id: true, articleId: true },',
    );
    position("new Map(traductions.map((t) => [t.articleId, t.id]))");
  });

  it("restauration : l'étiquette est rattachée", () => {
    position(
      "rattacher.length > 0 ? { createMany: { data: rattacher.map((tagId) => ({ tagId })), skipDuplicates: true, }, } : {}",
    );
  });

  it("ids inconnus signalés au journal et au rapport", () => {
    position("signalerInconnus(inconnus);");
    position("signalerInconnus(absents);");
    position("...sectionIdsInconnus(inconnus),");
  });
});
