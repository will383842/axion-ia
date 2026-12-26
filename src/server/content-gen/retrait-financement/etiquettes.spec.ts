/**
 * Étiquettes détachées des articles listés : état, plan, empreinte, apply et restore (dépôt en mémoire).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type Depot,
  type LigneJournal,
  appliquer,
  refusEcritureSansOnly,
  restaurer,
} from "./ecriture";
import {
  type ArticleAvecEtiquettes,
  type ListeEtiquettes,
  ajouterDetachements,
  avecEtiquettes,
  empreinteAvecEtiquettes,
  etatDesEtiquettes,
  sectionEtiquettes,
  separerEtiquettes,
} from "./etiquettes";
import liste from "./etiquettes.json";
import {
  type Champs,
  type Proposition,
  ACTION_OVERRIDE,
  ACTION_RETRAIT,
  empreintePlan,
} from "./plan";
import { construireRapport } from "./rapport";

const NOM = "financement formation";
const SLUG = "formation-ia-gonesse";
const tag = { id: "t1", nom: NOM };
const autre = { id: "t2", nom: "financement formation IA" };
const article = (id: string, slug: string, etiquettes = [tag]): ArticleAvecEtiquettes => ({
  id,
  translations: [{ id: `tr-${id}`, locale: "fr", slug }],
  etiquettes,
});
const une: ListeEtiquettes = { [SLUG]: [NOM] };
const etats = (a: ArticleAvecEtiquettes[], l = une, only: Set<string> | null = null) =>
  etatDesEtiquettes(l, a, [NOM, autre.nom], only);
const plan = (a: ArticleAvecEtiquettes, l = une): Proposition[] => {
  const p = ajouterDetachements(null, a.id, etats([a], l));
  return p ? [p] : [];
};
const sha = (a: ArticleAvecEtiquettes[], l: ListeEtiquettes) => {
  const e = etats(a, l);
  const p = a.flatMap((x) => ajouterDetachements(null, x.id, e) ?? []);
  return empreinteAvecEtiquettes(empreintePlan(p), e);
};

/** Dépôt en mémoire : mêmes aides que le script (`avecEtiquettes`, `separerEtiquettes`). */
function memoire(liens: Set<string>) {
  const journal: LigneJournal[] = [];
  let ecritures = 0;
  let horloge = 0;
  const colonnes: Champs = { keyTakeaway: "Texte" };
  const depot: Depot = {
    existe: async (action, cle) => journal.some((l) => l.action === action && l.settingKey === cle),
    lignes: async (actions) => journal.filter((l) => actions.includes(l.action)),
    journalPresent: async (id) => journal.some((l) => l.id === id),
    transaction: (f) =>
      f({
        lire: async () =>
          avecEtiquettes(
            colonnes,
            [tag, autre].filter((t) => liens.has(t.id)),
          ),
        ecrire: async (_t, _id, champs) => {
          ecritures++;
          const s = separerEtiquettes(champs);
          Object.assign(colonnes, s.colonnes);
          for (const id of s.detacher) liens.delete(id);
          for (const id of s.rattacher) liens.add(id);
        },
        journaliser: async (e) => {
          journal.push({ ...e, id: `log-${++horloge}`, createdAt: new Date(horloge) });
          return `log-${horloge}`;
        },
      }),
  };
  return { depot, journal, ecritures: () => ecritures };
}

describe("étiquettes à détacher", () => {
  it("la liste versionnée porte exactement les quatre articles", () => {
    expect(liste).toEqual({
      "formation-ia-clichy-sous-bois-optimisez-competences": [NOM],
      "formation-ia-gonesse": [NOM],
      "formation-ia-fontenay-aux-roses": [NOM],
      "formation-intelligence-artificielle-entreprise-grenoble": ["financement formation IA"],
    });
  });

  it("présente sur un article listé : à détacher (espaces et casse ignorés)", () => {
    const a = article("a", SLUG, [{ id: "t1", nom: "  Financement Formation " }, autre]);
    const [e] = etats([a]);
    expect(e!.etat).toBe("a-detacher");
    expect(e!.liens.map((x) => x.id)).toEqual(["t1"]);
  });

  it("absente de l'article : déjà détachée, aucune proposition", () => {
    const a = article("a", SLUG, []);
    expect(etats([a])[0]!.etat).toBe("deja-detachee");
    expect(plan(a)).toEqual([]);
  });

  it("aucune étiquette de ce nom en base, ou article inconnu : signalé", () => {
    expect(etatDesEtiquettes(une, [article("a", SLUG, [])], [], null)[0]!.etat).toBe(
      "etiquette-introuvable",
    );
    expect(etats([])[0]!.etat).toBe("article-introuvable");
  });

  it("article non listé portant la même étiquette : rien", () => {
    const a = article("b", "autre-article");
    expect(ajouterDetachements(null, "b", etats([article("a", SLUG), a]))).toBeNull();
  });

  it("étiquette au nom proche : rien", () => {
    expect(plan(article("a", SLUG, [autre]))).toEqual([]);
  });

  it("filtre only respecté", () => {
    const a = article("a", SLUG);
    expect(etats([a], une, new Set(["x"]))).toEqual([]);
    expect(etats([a], une, new Set(["a"]))[0]!.etat).toBe("a-detacher");
  });

  it.each([
    ["retenu par l'id de la traduction française", ["tr-a"], 1],
    ["retenu par l'id de l'article", ["a"], 1],
    ["écarté si aucun des deux n'est dans only", ["x", "tr-x", "tr-en"], 0],
  ])("only : %s", (_cas, ids, attendu) => {
    const a = article("a", SLUG);
    a.translations.push({ id: "tr-en", locale: "en", slug: "ai-training-gonesse" });
    expect(etats([a], une, new Set(ids))).toHaveLength(attendu);
  });

  it("only null : inchangé", () => {
    expect(etats([article("a", SLUG)], une, null)[0]!.etat).toBe("a-detacher");
  });

  it("détachement retenu par la traduction : sauvegarde d'override, restauré par elle", async () => {
    const liens = new Set(["t1"]);
    const m = memoire(liens);
    const p = plan(article("a", SLUG));
    expect((await appliquer(m.depot, p, new Set(["article:a"]))).ecrits).toBe(1);
    expect(m.journal[0]!.action).toBe(ACTION_OVERRIDE);
    const only = new Set(["tr-a"]);
    expect((await restaurer(m.depot, only, async () => [])).restaures).toBe(0);
    expect((await restaurer(m.depot, only, async () => [], new Set(["a"]))).restaures).toBe(1);
    expect([...liens]).toEqual(["t1"]);
  });

  it("restore par la traduction : jamais les textes de l'article, et il le dit", async () => {
    const m = memoire(new Set());
    m.journal.push({
      id: "ancienne",
      action: ACTION_RETRAIT,
      settingKey: "article:a",
      oldValue: { keyTakeaway: "Avant", "etiquette:t1": tag },
      newValue: { keyTakeaway: "Texte", "etiquette:t1": null },
      createdAt: new Date(0),
    });
    const r = await restaurer(m.depot, new Set(["tr-a"]), async () => [], new Set(["a"]));
    expect(r.restaures).toBe(0);
    expect(r.divergences[0]).toContain("id de l'article");
  });

  it.each(["apply", "restore"] as const)(
    "garde : %s sans only ou avec only vide refusé",
    (mode) => {
      expect(refusEcritureSansOnly(mode, null)).toContain(`--${mode} exige --only`);
      expect(refusEcritureSansOnly(mode, new Set())).toContain(`--${mode} exige --only`);
      expect(refusEcritureSansOnly(mode, new Set(["a"]))).toBeNull();
    },
  );

  it("garde : dry-run sans only permis", () => {
    expect(refusEcritureSansOnly("dry-run", null)).toBeNull();
    expect(refusEcritureSansOnly("dry-run", new Set())).toBeNull();
  });

  it("restore par la traduction : une autre table portant l'id de l'article n'est pas touchée", async () => {
    const m = memoire(new Set());
    m.journal.push({
      id: "ancienne",
      action: ACTION_RETRAIT,
      settingKey: "faq:a",
      oldValue: { "etiquette:t1": tag },
      newValue: { "etiquette:t1": null },
      createdAt: new Date(0),
    });
    const r = await restaurer(m.depot, new Set(["tr-a"]), async () => [], new Set(["a"]));
    expect(r).toMatchObject({ restaures: 0, divergences: [] });
    expect(m.ecritures()).toBe(0);
  });

  it("PLAN_SHA change quand la liste change ; inchangé sans liste", () => {
    const a = [article("a", SLUG), article("b", "autre-article")];
    expect(sha(a, une)).not.toBe(sha(a, { ...une, "autre-article": [NOM] }));
    expect(sha(a, une)).not.toBe(sha(a, { [SLUG]: [NOM, "inconnue"] }));
    expect(sha(a, {})).toBe(empreintePlan([]));
  });

  it("apply retire le seul lien listé, sauvegarde id et nom ; restore rattache", async () => {
    const liens = new Set(["t1", "t2"]);
    const m = memoire(liens);
    const p = plan(article("a", SLUG, [tag, autre]));
    expect((await appliquer(m.depot, p)).ecrits).toBe(1);
    expect([...liens]).toEqual(["t2"]);
    expect(m.journal[0]).toMatchObject({
      action: ACTION_RETRAIT,
      settingKey: "article:a",
      oldValue: { "etiquette:t1": tag },
      newValue: { "etiquette:t1": null },
    });
    // Relance avec le même plan : aucune écriture de plus.
    await appliquer(m.depot, p);
    expect(m.ecritures()).toBe(1);
    const r = await restaurer(m.depot, null, async () => ["/fr/blog/x"]);
    expect(r).toMatchObject({ restaures: 1, divergences: [], urls: ["/fr/blog/x"] });
    expect([...liens].sort()).toEqual(["t1", "t2"]);
  });

  it("passage nommé par son PLAN_SHA : --restore-dernier rattache l'étiquette, une seule fois", async () => {
    const liens = new Set(["t1", "t2"]);
    const m = memoire(liens);
    const passage = "a".repeat(64);
    await appliquer(m.depot, plan(article("a", SLUG, [tag, autre])), new Set(), passage);
    const dernier = () => restaurer(m.depot, new Set(["a"]), async () => [], new Set(), passage);
    expect(await dernier()).toMatchObject({ restaures: 1, divergences: [] });
    expect([...liens].sort()).toEqual(["t1", "t2"]);
    expect((await dernier()).restaures).toBe(0);
    expect(m.ecritures()).toBe(2);
  });

  it("article déjà traité : le détachement a sa propre sauvegarde et se restaure", async () => {
    const liens = new Set(["t1"]);
    const m = memoire(liens);
    m.journal.push({
      id: "ancienne",
      action: ACTION_RETRAIT,
      settingKey: "article:a",
      oldValue: {},
      newValue: {},
      createdAt: new Date(0),
    });
    expect((await appliquer(m.depot, plan(article("a", SLUG)))).ecrits).toBe(1);
    expect(liens.size).toBe(0);
    await restaurer(m.depot, null, async () => []);
    expect([...liens]).toEqual(["t1"]);
  });

  it("le rapport montre article, étiquette et état", () => {
    const a = article("a", SLUG);
    expect(sectionEtiquettes(etats([a])).join("\n")).toContain(
      `- ${SLUG} · article a · traduction FR tr-a · « ${NOM} » : à détacher`,
    );
    expect(construireRapport("dry-run", plan(a), [], "x")).not.toContain("etiquette:t1");
  });

  it("le script ne retire que le lien, jamais la ligne ArticleTag", () => {
    const script = readFileSync(
      resolve(process.cwd(), "scripts/content-gen/retrait-mentions-financement.ts"),
      "utf8",
    );
    expect(script).toContain("deleteMany: { tagId: { in: detacher } }");
    expect(script).not.toMatch(/articleTag\.(delete|deleteMany|update)\b/);
  });
});
