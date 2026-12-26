/**
 * Remplacements exacts : fonctions pures, puis le SCRIPT RÉEL lancé sur une base en mémoire
 * (essai à blanc → écriture → deuxième passage → restauration).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type LigneLue,
  type Remplacement,
  ajouterRemplacements,
  empreinteAvecRemplacements,
  etatDesRemplacements,
  lignesRemplacements,
  refusRemplacements,
  validerListe,
} from "./remplacements";
import listeJson from "./remplacements.json";
import type { Champs } from "./plan";

const LISTE: Remplacement[] = listeJson;
const BLOG = "demarrer-ia-pme-quelle-tache-commencer-2027";
const ACTU = "anciens-chercheurs-openai-anthropic-normes-securite-contournees";
const AVANT_1 = "L'IA prépare, vous validez : rien ne part sans votre accord.";
const APRES_1 = "Relisez toujours ce que l'IA propose : rien ne part sans votre accord.";
const AVANT_2 = "L'IA prépare, vous validez.";
const APRES_2 = "La décision finale revient toujours à cette personne.";

const uuid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [A_BLOG, T_BLOG, A_ACTU, T_ACTU, F_ACTU, A_AUTRE, T_AUTRE] = [1, 2, 3, 4, 5, 6, 7].map(
  uuid,
) as [string, string, string, string, string, string, string];

const DIRECTE = (phrase: string) => `Commencez par une tâche simple. ${phrase} Mesurez ensuite.`;
const REPONSE = (fin: string) =>
  `Nommez une personne responsable. L’IA prépare, la personne décide. ${fin}`;
const FAQ = (fin: string) => [
  { question: "Que disent les chercheurs ?", answer: "Ils demandent des règles.", source: 1 },
  { question: "Comment une PME ou une collectivité peut-elle se protéger ?", answer: REPONSE(fin) },
];

describe("fonctions pures", () => {
  const ligne = (champs: Champs, table: LigneLue["table"] = "article"): LigneLue => ({
    table,
    id: A_BLOG,
    slug: BLOG,
    champs,
  });
  const jouer = (l: LigneLue, only: Set<string> | null = null, liste = LISTE) => {
    const bilan = etatDesRemplacements(liste, [l], only);
    return { bilan, p: ajouterRemplacements(null, `${l.table}:${l.id}`, l.champs, bilan) };
  };

  it("apostrophe droite ou courbe : remplacé, le reste du champ gardé au caractère près", () => {
    for (const phrase of [AVANT_1, AVANT_1.replace("'", "’")]) {
      const { p, bilan } = jouer(ligne({ directAnswer: `L’essai. ${phrase} Qu’en dire ?` }));
      expect(p?.apres).toEqual({ directAnswer: `L’essai. ${APRES_1} Qu’en dire ?` });
      expect(refusRemplacements(bilan)).toBeNull();
    }
  });

  it("absence partout : refus clair, avec l'indice d'une espace insécable", () => {
    const { p, bilan } = jouer(ligne({ directAnswer: "Autre texte." }));
    expect(p).toBeNull();
    expect(refusRemplacements(bilan)).toContain("introuvable");
    const insecable = jouer(ligne({ directAnswer: AVANT_1.replace(" :", "\u00a0:") }));
    expect(insecable.p).toBeNull();
    expect(refusRemplacements(insecable.bilan)).toContain("introuvable");
    expect(lignesRemplacements(insecable.bilan).join("\n")).toContain("d'autres espaces");
  });

  it("doublon dans un champ : refus, rien n'est proposé", () => {
    const { p, bilan } = jouer(ligne({ directAnswer: `${AVANT_1} ${AVANT_1}` }));
    expect(p).toBeNull();
    expect(refusRemplacements(bilan)).toContain("plusieurs fois");
  });

  it("nouveau texte trop long pour la colonne : refus", () => {
    const l = ligne({ metaDescription: `${"x".repeat(98)} ${AVANT_1}` }, "article_translation");
    expect(refusRemplacements(jouer(l).bilan)).toContain("trop long");
  });

  it("phrase présente dans un champ hors liste (corps) : signalée, jamais modifiée", () => {
    const l = ligne({ directAnswer: AVANT_1, expertQuoteText: `Non. ${AVANT_1}` });
    const { p, bilan } = jouer(l);
    expect(Object.keys(p!.apres)).toEqual(["directAnswer"]);
    expect(bilan.ailleurs).toEqual([expect.stringContaining("expertQuoteText")]);
  });

  it("empreinte : inchangée pour un contenu hors liste, différente dès qu'une ligne est visée", () => {
    const l = ligne({ directAnswer: AVANT_1 });
    expect(empreinteAvecRemplacements("s", jouer(l, new Set([A_AUTRE])).bilan)).toBe("s");
    const visee = empreinteAvecRemplacements("s", jouer(l).bilan);
    expect(visee).not.toBe("s");
    const autre = LISTE.map((r) => ({ ...r, apres: `${r.apres} Oui.` }));
    expect(empreinteAvecRemplacements("s", jouer(l, null, autre).bilan)).not.toBe(visee);
  });

  it("la liste versionnée est valide ; corps, double et « après » contenant « avant » refusés", () => {
    const [r] = LISTE as [Remplacement];
    expect(() => validerListe(LISTE)).not.toThrow();
    expect(() => validerListe([{ ...r, table: "article_translation", champ: "body" }])).toThrow(
      /non permis/,
    );
    expect(() => validerListe([r, r])).toThrow(/double/);
    expect(() => validerListe([{ ...r, apres: `Oui. ${r.avant}` }])).toThrow(/contient/);
  });
});

// ───────────────────────────── script réel, base en mémoire ─────────────────────────────

type Ligne = Record<string, unknown> & { id: string };

function base() {
  const publie = { status: "published", publishedAt: new Date(1000) };
  const article = (id: string, champs: object): Ligne => ({
    id,
    ...publie,
    directAnswer: null,
    keyTakeaway: null,
    expertQuoteText: null,
    featuredImageAltFr: null,
    featuredImageAltEn: null,
    faqJson: null,
    ...champs,
  });
  const traduction = (id: string, articleId: string, slug: string, champs: object = {}): Ligne => ({
    id,
    articleId,
    locale: "fr",
    slug,
    title: "Titre",
    excerpt: null,
    body: "<p>Corps.</p>",
    bodyJson: null,
    bodyText: null,
    metaTitle: null,
    metaDescription: null,
    ogImageAlt: null,
    ...champs,
  });
  return {
    article: [
      article(A_BLOG, { directAnswer: DIRECTE(AVANT_1.replace("'", "’")) }),
      article(A_ACTU, { faqJson: FAQ(AVANT_2) }),
      article(A_AUTRE, { directAnswer: "Un texte. L'IA prépare, vous validez." }),
    ],
    articleTranslation: [
      traduction(T_BLOG, A_BLOG, BLOG, { excerpt: DIRECTE(AVANT_1) }),
      traduction(T_ACTU, A_ACTU, ACTU),
      traduction(T_AUTRE, A_AUTRE, "autre-article"),
    ],
    fAQ: [
      {
        id: F_ACTU,
        slug: "comment-se-proteger",
        parentArticleId: A_ACTU,
        ...publie,
        questionFr: "Comment se protéger ?",
        questionEn: "Comment se protéger ?",
        answerFr: `<p>R&amp;D. ${REPONSE(AVANT_2)}</p>`,
        answerEn: `<p>R&amp;D. ${REPONSE(AVANT_2)}</p>`,
        metaTitle: null,
        metaDescription: null,
      },
    ] as Ligne[],
    contentGenAuditLog: [] as Ligne[],
  };
}
type Base = ReturnType<typeof base>;

function clientEnMemoire(b: Base, fini: () => void) {
  const parId = (t: Ligne[]) => ({
    findUnique: async (q: { where: { id: string } }) =>
      structuredClone(t.find((x) => x.id === q.where.id) ?? null),
    update: async (q: { where: { id: string }; data: object }) =>
      void Object.assign(
        t.find((x) => x.id === q.where.id)!,
        structuredClone(q.data),
      ),
  });
  type Q = {
    where?: { id?: { in: string[] }; action?: string & { in: string[] }; settingKey?: string };
  };
  const lire = (t: Ligne[]) => async (q?: Q) =>
    structuredClone(t.filter((x) => !q?.where?.id || q.where.id.in.includes(x.id)));
  const vide = { findMany: async () => [] };
  const journal = b.contentGenAuditLog;
  const c = {
    article: {
      ...parId(b.article),
      findMany: async (q?: Q) =>
        (await lire(b.article)(q)).map((a) => ({
          ...a,
          tags: [],
          translations: structuredClone(b.articleTranslation.filter((t) => t.articleId === a.id)),
          childFaqs: structuredClone(b.fAQ.filter((f) => f.parentArticleId === a.id)),
        })),
    },
    articleTranslation: { ...parId(b.articleTranslation), findMany: lire(b.articleTranslation) },
    fAQ: { ...parId(b.fAQ), findMany: lire(b.fAQ) },
    jobOffer: vide,
    articleTag: vide,
    contentCitation: vide,
    externalReference: vide,
    articleTagOnArticle: vide,
    contentGenAuditLog: {
      findUnique: parId(journal).findUnique,
      findFirst: async (q: Q) =>
        journal.find((l) => l.action === q.where?.action && l.settingKey === q.where?.settingKey) ??
        null,
      findMany: async (q: Q) =>
        journal.filter((l) => q.where?.action?.in.includes(String(l.action))),
      create: async (q: { data: object }) => {
        const id = `log-${journal.length + 1}`;
        journal.push({ id, createdAt: new Date(journal.length + 1), ...structuredClone(q.data) });
        return { id };
      },
    },
    $transaction: async (f: (tx: unknown) => unknown) => f(c),
    $disconnect: async () => fini(),
  };
  return c;
}

async function lancer(b: Base, ...args: string[]) {
  vi.resetModules();
  let fini!: () => void;
  const fin = new Promise<void>((r) => (fini = r));
  vi.doMock("../../../../prisma/generated/client", () => ({
    Prisma: { DbNull: null },
    PrismaClient: class {
      constructor() {
        return clientEnMemoire(b, fini);
      }
    },
  }));
  const sorties: string[] = [];
  const noter = (x: unknown) => void sorties.push(String(x));
  vi.spyOn(console, "log").mockImplementation(noter);
  vi.spyOn(console, "error").mockImplementation(noter);
  const argv = process.argv;
  process.argv = ["node", "script", ...args];
  process.exitCode = 0;
  try {
    await import("../../../../scripts/content-gen/retrait-mentions-financement");
    await fin;
    const sortie = sorties.join("\n");
    return {
      sortie,
      code: process.exitCode,
      sha: /PLAN_SHA=([0-9a-f]{64})/.exec(sortie)?.[1] ?? "",
      ids: /ids de lignes à passer à only : (\S+)/.exec(sortie)?.[1] ?? "",
    };
  } finally {
    process.argv = argv;
    process.exitCode = 0;
  }
}

const contenus = (b: Base) => structuredClone([b.article, b.articleTranslation, b.fAQ]);

describe("script réel sur une base en mémoire", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock("../../../../prisma/generated/client");
  });

  it("essai à blanc, écriture, deuxième passage, restauration", async () => {
    const b = base();
    const origine = contenus(b);
    const essai = await lancer(b);
    expect(essai.code).toBe(0);
    expect(contenus(b)).toEqual(origine);
    expect(essai.ids.split(",").sort()).toEqual([A_BLOG, T_BLOG, A_ACTU, F_ACTU].sort());

    const only = `--only=${essai.ids}`;
    const { sha } = await lancer(b, "--dry-run", only);
    const ecrit = await lancer(b, "--apply", only, `--plan-sha=${sha}`);
    expect(ecrit.sortie).toContain("Écrits : 4");
    expect(ecrit.code).toBe(0);

    // Tout est identique, sauf les deux phrases (statut et dates compris).
    const attendu = base();
    attendu.article[0]!.directAnswer = DIRECTE(APRES_1);
    attendu.articleTranslation[0]!.excerpt = DIRECTE(APRES_1);
    attendu.article[1]!.faqJson = FAQ(APRES_2);
    attendu.fAQ[0]!.answerFr = `<p>R&amp;D. ${REPONSE(APRES_2)}</p>`;
    attendu.fAQ[0]!.answerEn = attendu.fAQ[0]!.answerFr;
    expect(contenus(b)).toEqual(contenus(attendu));
    expect(b.contentGenAuditLog).toHaveLength(4);
    expect(b.contentGenAuditLog.every((l) => l.description === `plan-sha=${sha}`)).toBe(true);

    // Deuxième passage : rien à faire (les deux lignes que le workflow exige après l'écriture).
    const relu = await lancer(b, "--dry-run", only);
    expect(relu.sortie).toContain("à réécrire : 0");
    expect(relu.sortie).toContain("ambigus : 0");
    const encore = await lancer(b, "--apply", only, `--plan-sha=${relu.sha}`);
    expect(encore.code).toBe(0);
    expect(encore.sortie).toContain("Écrits : 0");
    expect(b.contentGenAuditLog).toHaveLength(4);

    const retour = await lancer(b, "--restore-dernier", only, `--plan-sha=${sha}`);
    expect(retour.code).toBe(0);
    expect(retour.sortie).toContain("Restaurés : 4");
    expect(contenus(b)).toEqual(origine);
    expect((await lancer(b, "--dry-run", only)).sha).toBe(sha);
  });

  it("--apply refusé si la phrase est absente ou en double, rien n'est écrit", async () => {
    for (const texte of ["Autre.", `${AVANT_1} ${AVANT_1}`]) {
      const b = base();
      b.article[0]!.directAnswer = texte;
      b.articleTranslation[0]!.excerpt = null;
      const origine = contenus(b);
      const { sha } = await lancer(b, "--dry-run", `--only=${A_BLOG}`);
      const r = await lancer(b, "--apply", `--only=${A_BLOG}`, `--plan-sha=${sha}`);
      expect(r.code).toBe(1);
      expect(r.sortie).toContain("remplacement exact à vérifier");
      expect(contenus(b)).toEqual(origine);
      expect(b.contentGenAuditLog).toEqual([]);
    }
  });

  it("contenu hors liste : même PLAN_SHA que sans aucune liste, phrase laissée", async () => {
    const b = base();
    const avec = await lancer(b, "--dry-run", `--only=${A_AUTRE}`);
    vi.doMock("./remplacements.json", () => ({ default: [] }));
    const sans = await lancer(b, "--dry-run", `--only=${A_AUTRE}`);
    vi.doUnmock("./remplacements.json");
    expect(avec.sha).toMatch(/^[0-9a-f]{64}$/);
    expect(avec.sha).toBe(sans.sha);
    expect(avec.sortie).toBe(sans.sortie);
  });
});
