/**
 * Citations détachées d'UN article : état, plan, empreinte, apply et restore (dépôt en mémoire).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type ArticleCite,
  type LienCitation,
  type ListeCitations,
  ajouterCitations,
  avecCitations,
  citationsACreer,
  empreinteAvecCitations,
  etatDesCitations,
  refusCitations,
  sectionCitations,
  separerCitations,
} from "./citations";
import liste from "./citations.json";
import { type Depot, type LigneJournal, appliquer, restaurer } from "./ecriture";
import { type Proposition, ACTION_OVERRIDE, empreintePlan, resume } from "./plan";
import { construireRapport } from "./rapport";

const SLUG = "audit-ia-venissieux-comprendre-optimiser";
const TR = "87096cc0-ae92-48bd-8cd9-8725f9f3dae2";
const SOURCE = "France Travail (ex Pôle Emploi)";
const REF = { id: "ref-ft", titre: SOURCE };
const lien: LienCitation = {
  id: "c1",
  articleId: "a",
  jobId: "j1",
  externalReferenceId: "ref-ft",
  citationContext: "contexte",
  anchorText: "France Travail",
  createdAt: "2026-06-22T10:00:00.000Z",
};
const autre: LienCitation = { ...lien, id: "c2", externalReferenceId: "ref-bpi" };
const article = (citations = [lien, autre]): ArticleCite => ({
  id: "a",
  translations: [{ id: TR, locale: "fr", slug: SLUG }],
  citations,
});
const une: ListeCitations = { [SLUG]: { traductionFr: TR, sources: [SOURCE] } };
const etats = (a: ArticleCite[], only: Set<string> | null = null) =>
  etatDesCitations(une, a, [REF], only);
const plan = (a: ArticleCite, only: Set<string> | null = null): Proposition[] => {
  const p = ajouterCitations(null, a.id, etats([a], only));
  return p ? [p] : [];
};

/** Dépôt en mémoire : mêmes aides que le script. */
function memoire(liens: LienCitation[]) {
  const journal: LigneJournal[] = [];
  const ordre: string[] = [];
  let horloge = 0;
  const depot: Depot = {
    existe: async (action, cle) => journal.some((l) => l.action === action && l.settingKey === cle),
    lignes: async (actions) => journal.filter((l) => actions.includes(l.action)),
    journalPresent: async (id) => journal.some((l) => l.id === id),
    transaction: (f) =>
      f({
        lire: async () => avecCitations({}, liens),
        ecrire: async (_t, _id, champs) => {
          ordre.push("ecrire");
          const s = separerCitations(champs);
          for (const id of s.detacher)
            liens.splice(
              liens.findIndex((l) => l.id === id),
              1,
            );
          liens.push(...citationsACreer(s.rattacher, liens));
        },
        journaliser: async (e) => {
          ordre.push("journal");
          // La base relit du JSON.
          journal.push({
            ...JSON.parse(JSON.stringify(e)),
            id: `log-${++horloge}`,
            createdAt: new Date(horloge),
          });
          return `log-${horloge}`;
        },
      }),
  };
  return { depot, journal, ordre };
}

describe("citation à détacher", () => {
  it("la liste versionnée porte une seule ligne : Vénissieux, France Travail", () => {
    expect(liste).toEqual(une);
    const catalogue = readFileSync(
      resolve(process.cwd(), "src/data/external-links/national-fr.ts"),
      "utf8",
    );
    expect(catalogue).toContain(`title: "${SOURCE}"`);
  });

  it("à détacher : seule la citation de la source listée", () => {
    const [e] = etats([article()]);
    expect(e).toMatchObject({ etat: "a-detacher", lien: { id: "c1" } });
    expect(plan(article())[0]!.apres).toStrictEqual({ "citation:c1": null });
  });

  it("source désignée par son identifiant : acceptée", () => {
    const l = { [SLUG]: { traductionFr: TR, sources: ["ref-ft"] } };
    expect(etatDesCitations(l, [article()], [REF], null)[0]!.etat).toBe("a-detacher");
  });

  it.each([
    ["id de la traduction", [TR], 1],
    ["id de l'article", ["a"], 1],
    ["ni l'un ni l'autre", ["x"], 0],
  ])("only : %s", (_cas, ids, attendu) => {
    expect(etats([article()], new Set(ids))).toHaveLength(attendu);
  });

  it("déjà détachée : rien à faire, plan vide, aucun refus", () => {
    const e = etats([article([autre])]);
    expect(e[0]!.etat).toBe("deja-detachee");
    expect(plan(article([autre]))).toEqual([]);
    expect(refusCitations(e)).toBeNull();
  });

  it("article absent (ou traduction différente) : signalé et refusé, sauf hors only", () => {
    const e = etats([], new Set([TR]));
    expect(e[0]!.etat).toBe("article-introuvable");
    expect(refusCitations(e)).toContain("article introuvable");
    const autreTraduction = article();
    autreTraduction.translations = [{ id: "autre", locale: "fr", slug: SLUG }];
    expect(etats([autreTraduction])[0]!.etat).toBe("article-introuvable");
    expect(etats([], new Set(["x"]))).toEqual([]);
  });

  it("source inconnue en base : signalée et refusée", () => {
    const e = etatDesCitations(une, [article([autre])], [], null);
    expect(e[0]!.etat).toBe("source-introuvable");
    expect(refusCitations(e)).toContain("source introuvable");
  });

  it("deux citations correspondent : refus, rien à détacher", () => {
    const a = article([lien, { ...lien, id: "c3" }]);
    const e = etats([a]);
    expect(e[0]!.etat).toBe("plusieurs-citations");
    expect(refusCitations(e)).toContain("plusieurs citations");
    expect(plan(a)).toEqual([]);
  });

  it("essai à blanc : section dédiée, compté dans le plan et dans PLAN_SHA", () => {
    const p = plan(article());
    expect(sectionCitations(etats([article()])).join("\n")).toContain(
      `- ${SLUG} · article a · traduction FR ${TR} · « ${SOURCE} » : à détacher (citation c1)`,
    );
    expect(resume(p)).toMatchObject({ a_reecrire: 1, ambigus: 0 });
    expect(construireRapport("dry-run", p, [], "x")).not.toContain("citation:c1");
    const sha = (a: ArticleCite) => empreinteAvecCitations(empreintePlan(plan(a)), etats([a]));
    expect(sha(article())).not.toBe(sha(article([autre])));
    expect(empreinteAvecCitations("abc", [])).toBe("abc");
  });

  it("apply sauvegarde toutes les colonnes AVANT d'écrire ; restore recrée à l'identique", async () => {
    const liens = [lien, autre];
    const m = memoire(liens);
    const p = plan(article(), new Set([TR]));
    expect((await appliquer(m.depot, p, new Set(["article:a"]))).ecrits).toBe(1);
    expect(liens).toEqual([autre]);
    expect(m.ordre).toEqual(["journal", "ecrire"]);
    expect(m.journal[0]).toMatchObject({
      action: ACTION_OVERRIDE,
      settingKey: "article:a",
      oldValue: { "citation:c1": lien },
      newValue: { "citation:c1": null },
    });
    await appliquer(m.depot, p, new Set(["article:a"]));
    expect(m.journal).toHaveLength(1);
    const r = await restaurer(m.depot, new Set([TR]), async () => [], new Set(["a"]));
    expect(r).toMatchObject({ restaures: 1, divergences: [] });
    expect(liens.find((l) => l.id === "c1")).toStrictEqual(lien);
    expect(liens).toHaveLength(2);
  });

  it("passage nommé par son PLAN_SHA : --restore-dernier rend la citation, une seule fois", async () => {
    const liens = [lien, autre];
    const m = memoire(liens);
    const passage = "a".repeat(64);
    await appliquer(m.depot, plan(article()), new Set(["article:a"]), passage);
    const dernier = () => restaurer(m.depot, new Set(["a"]), async () => [], new Set(), passage);
    expect(await dernier()).toMatchObject({ restaures: 1, divergences: [] });
    expect(liens.find((l) => l.id === "c1")).toStrictEqual(lien);
    expect((await dernier()).restaures).toBe(0);
    expect(liens).toHaveLength(2);
  });

  it("restore : aucun doublon si la source a été recitée entre-temps", async () => {
    const liens = [lien];
    const m = memoire(liens);
    await appliquer(m.depot, plan(article([lien])), new Set(["article:a"]));
    liens.push({ ...lien, id: "nouveau" });
    await restaurer(m.depot, null, async () => []);
    expect(liens.map((l) => l.id)).toEqual(["nouveau"]);
  });

  it("le script ne retire que le lien, jamais la référence externe", () => {
    const script = readFileSync(
      resolve(process.cwd(), "scripts/content-gen/retrait-mentions-financement.ts"),
      "utf8",
    );
    expect(script).toMatch(
      /contentCitation\.updateMany\(\{\s*where: \{ articleId: id, id: \{ in: cit\.detacher \} \},\s*data: \{ articleId: null \}/,
    );
    expect(script).not.toMatch(/externalReference\.(create|update|upsert|delete)/i);
    expect(script).not.toContain("isAlive:");
    expect(script).toContain("refusCitations(citations)");
  });
});
