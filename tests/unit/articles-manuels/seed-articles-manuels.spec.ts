// @vitest-environment node
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { db, indexer, empreinte } = vi.hoisted(() => {
  const methodes = [
    "findMany",
    "findFirst",
    "findUnique",
    "create",
    "createMany",
    "update",
    "updateMany",
    "upsert",
    "delete",
    "deleteMany",
  ] as const;
  const modele = () => Object.fromEntries(methodes.map((m) => [m, vi.fn()]));
  const db = {
    article: modele(),
    articleTranslation: modele(),
    articleTag: modele(),
    articleTagOnArticle: modele(),
    externalReference: modele(),
    contentCitation: modele(),
    category: modele(),
    bannedPhrase: modele(),
    $transaction: vi.fn(),
    $disconnect: vi.fn(),
  };
  return { db, indexer: vi.fn(), empreinte: vi.fn() };
});
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/server/content-gen/indexing/enqueue", () => ({ enqueueIndexingForTier1: indexer }));
vi.mock("@/server/content-gen/dedup/persist-article-embedding", () => ({
  persistArticleEmbedding: empreinte,
}));

import {
  DOSSIER_ARTICLES,
  NOTE_MINIMALE,
  evaluerArticle,
  executer,
  lireArticle,
  sansPhrasesOfficielles,
  schemaArticle,
  type ArticleManuel,
} from "../../../scripts/seed-articles-manuels";

const SLUG = "questions-prestataire-ia-essai";
const paragraphe =
  "Vous voulez protéger votre marge et gagner du temps utile. Demandez ce qui sera mis en place dans votre entreprise. " +
  "Un artisan, une association ou une PME n'ont pas les mêmes dossiers. Regardez d'abord les tâches qui reviennent chaque semaine. " +
  "Notez qui les fait et ce que vous attendez du résultat. L'audit et la méthodologie viennent ensuite, chez Axion-IA.com comme ailleurs. ";

function article(surcharge: Partial<ArticleManuel> = {}): ArticleManuel {
  const sections = Array.from(
    { length: 5 },
    (_, i) =>
      `<h2>Prestataire IA : point ${i + 1} à vérifier</h2><p>${paragraphe}</p><p>${paragraphe}</p>`,
  ).join("");
  return {
    slug: SLUG,
    title: "Quelles questions poser à un prestataire IA avant de signer ?",
    metaTitle: "Prestataire IA : les questions avant de signer",
    metaDescription:
      "Prestataire IA : les questions à poser avant de signer, pour protéger votre marge, votre trésorerie et le travail de vos équipes, sans jargon.",
    motCle: "prestataire IA",
    searchIntent: "informational",
    forme: "guide",
    directAnswer:
      "Avant de signer avec un prestataire IA, demandez ce qui sera mis en place, sur quelles tâches, avec quelles données, qui forme vos équipes, comment le résultat sera vérifié et à qui appartient ce qui est produit. Exigez une réponse écrite et des exemples proches de votre activité.",
    bodyHtml:
      `<p>Choisir un prestataire IA engage votre argent et vos équipes. Posez des questions simples avant de signer, et demandez des réponses écrites, proches de votre activité et vérifiables par vous.</p>` +
      sections +
      `<ol><li>Listez les tâches.</li><li>Demandez un exemple.</li><li>Vérifiez les données.</li><li>Lisez le contrat.</li></ol>` +
      `<p>Voyez <a href="/fr/audit">l'audit</a>, <a href="/fr/journee-ia">la Journée IA</a>, <a href="/fr/implementation">la mise en place</a> et <a href="/fr/cas-concrets">les cas concrets</a>.</p>` +
      `<p>Sources lues : <a href="https://www.cnil.fr/fr/a">la CNIL</a>, <a href="https://www.francenum.gouv.fr/b">France Num</a>, <a href="https://www.cybermalveillance.gouv.fr/c">Cybermalveillance</a>.</p>`,
    faq: Array.from({ length: 5 }, (_, i) => ({
      question: `Quelles questions poser au prestataire, point ${i + 1} ?`,
      answer: `Point ${i + 1} : demandez une réponse écrite sur la méthode, les données utilisées, les personnes formées et la façon de vérifier le résultat. Comparez avec vos besoins réels, puis décidez sans vous presser, après avoir relu chaque engagement.`,
    })),
    keyTakeaway: "Demandez des réponses écrites et vérifiables avant de signer.",
    citations: [
      {
        title: "CNIL",
        url: "https://www.cnil.fr/fr/a",
        editeur: "CNIL",
        phrase: "Sources lues",
        extrait: "extrait",
      },
    ],
    tags: ["prestataire IA", "PME", "contrat"],
    serviceSector: "implementations",
    image: {
      titre: "Questions",
      alt: "Tableau des questions à poser",
      legende: "Les questions",
      colonnes: ["Question"],
      lignes: [["Données"]],
    },
    ...surcharge,
  };
}

const dossier = mkdtempSync(path.join(tmpdir(), "articles-manuels-"));
afterAll(() => rmSync(dossier, { recursive: true, force: true }));
const poser = (a: ArticleManuel) =>
  writeFileSync(path.join(dossier, `${a.slug}.json`), JSON.stringify(a));
const lignes: string[] = [];
const lancer = (...args: string[]) =>
  executer(args, {
    dossier,
    log: (l) => lignes.push(l),
    maintenant: new Date("2027-01-05T08:00:00Z"),
  });

const ECRITURES = ["create", "createMany", "update", "updateMany", "upsert"] as const;
const appels = (methodes: readonly string[]) =>
  Object.values(db)
    .filter((m) => typeof m === "object")
    .flatMap((m) =>
      Object.entries(m as Record<string, ReturnType<typeof vi.fn>>)
        .filter(([nom]) => methodes.includes(nom))
        .flatMap(([, f]) => f.mock.calls),
    );

const DE_CE_SCRIPT = {
  publishedAt: new Date("2026-01-01T00:00:00Z"),
  generatedByJobId: null as string | null,
  featuredImage: `/images/articles/${SLUG}.png`,
};

beforeEach(() => {
  vi.clearAllMocks();
  lignes.length = 0;
  db.$transaction.mockImplementation((f: (tx: typeof db) => unknown) => f(db));
  db.bannedPhrase.findMany!.mockResolvedValue([]);
  db.articleTranslation.findMany!.mockResolvedValue([]);
  db.articleTranslation.findFirst!.mockResolvedValue(null);
  db.article.create!.mockResolvedValue({ id: "art-1" });
  db.article.update!.mockResolvedValue({ id: "art-0" });
  db.articleTag.upsert!.mockResolvedValue({ id: "tag-1" });
  db.externalReference.upsert!.mockResolvedValue({ id: "ref-1" });
  db.contentCitation.findUnique!.mockResolvedValue(null);
  indexer.mockResolvedValue({ url: "", indexnowEnqueued: true, googleEnqueued: false });
  empreinte.mockResolvedValue({ persisted: true });
  poser(article());
});

describe("format", () => {
  it("accepte l'article type et refuse les écarts", () => {
    expect(schemaArticle.safeParse(article()).success).toBe(true);
    for (const faux of [
      article({ bodyHtml: "<h1>Titre</h1>" }),
      article({ bodyHtml: '<p style="x">a</p>' }),
      article({ bodyHtml: '<p><a href="javascript:alert(1)">a</a></p>' }),
      article({ slug: "guide-ia" }),
      article({ forme: "comparatif", bodyHtml: "<table><tr><td>9 €</td></tr></table>" }),
    ]) {
      expect(schemaArticle.safeParse(faux).success).toBe(false);
    }
  });

  it("exige la rubrique du blog", () => {
    const { serviceSector: _retire, ...sans } = article();
    expect(schemaArticle.safeParse(sans).success).toBe(false);
  });

  it("exige --only, avec des slugs valides", async () => {
    await expect(lancer()).rejects.toThrow("--only");
    await expect(lancer("--only=../x")).rejects.toThrow("--only");
    await expect(lancer(`--only=${SLUG}`, "--ecrir")).rejects.toThrow("option inconnue");
  });

  it("refuse un fichier invalide sans rien écrire", async () => {
    writeFileSync(path.join(dossier, "casse.json"), "{}");
    expect(await lancer(`--only=${SLUG},casse`, "--ecrire")).toBe(1);
    expect(appels(ECRITURES)).toEqual([]);
  });
});

describe("refus", () => {
  it("refuse une note sous 70 et affiche les critères manqués", async () => {
    poser(
      article({
        title: "Essai",
        metaDescription: "court",
        directAnswer: "court",
        motCle: "absent partout",
        bodyHtml: `<p>${"anticonstitutionnellement ".repeat(400)}audit.</p>`,
        faq: [{ question: "q", answer: "r" }],
        citations: [],
      }),
    );
    expect(await lancer(`--only=${SLUG}`, "--ecrire")).toBe(1);
    expect(lignes.join("\n")).toMatch(/REFUS : note \d+ < 70/);
    expect(lignes.join("\n")).toContain("critère manqué");
    expect(appels(ECRITURES)).toEqual([]);
  });

  it("refuse un mot interdit (doctrine) et une formule refusée", async () => {
    for (const mot of ["Qualiopi", "patron"]) {
      poser(article({ keyTakeaway: `Parlez-en au ${mot}.` }));
      expect(await lancer(`--only=${SLUG}`, "--ecrire")).toBe(1);
    }
    expect(appels(ECRITURES)).toEqual([]);
  });

  it("n'admet un autre montant que 1 490 € que dans une phrase officielle exacte", async () => {
    const garantie =
      "Au moins 10\u00a0000\u00a0€ de gains identifiés par an. Sinon, la journée est remboursée intégralement.";
    const deduction =
      "Le prix de la journée déduit, une seule fois, d’une mise en place d’au moins 5 000 € HT signée dans les 60 jours";
    const limite = "sur la mise en service seulement, jamais sur une formation.";
    const refus = async (ajout: string) =>
      (
        await evaluerArticle(article({ bodyHtml: `${article().bodyHtml}<p>${ajout}</p>` }))
      ).refus.join("\n");

    expect(await refus(`${garantie} ${deduction}, ${limite}`)).toBe("");
    // La limite de la déduction absente, la phrase redevient un prix.
    expect(await refus(`${deduction}.`)).toContain("5 000");
    expect(await refus("La formation coûte 3 500 € HT.")).toContain("3 500");
    expect(await refus("La formation coûte 10 000 € HT.")).toContain("10 000");
    expect(sansPhrasesOfficielles("Texte à 3 500 €.")).toBe("Texte à 3 500 €.");
  });

  it("refuse de remplacer un article qui ne vient pas de ce script, même à blanc", async () => {
    for (const article of [
      { ...DE_CE_SCRIPT, generatedByJobId: "job-1" },
      { ...DE_CE_SCRIPT, featuredImage: "/images/autre.png" },
      { ...DE_CE_SCRIPT, featuredImage: null },
    ]) {
      db.articleTranslation.findMany!.mockResolvedValue([{ slug: SLUG, article }]);
      expect(await lancer(`--only=${SLUG}`, "--ecrire", "--remplacer")).toBe(1);
      expect(await lancer(`--only=${SLUG}`, "--remplacer")).toBe(1);
      // Apparu entre la lecture et l'écriture : la transaction refuse aussi.
      db.articleTranslation.findMany!.mockResolvedValue([]);
      db.articleTranslation.findFirst!.mockResolvedValue({ articleId: "art-0", article });
      await expect(lancer(`--only=${SLUG}`, "--ecrire", "--remplacer")).rejects.toThrow("script");
    }
    expect(appels(ECRITURES)).toEqual([]);
  });

  it("refuse d'écraser un article existant, même à blanc", async () => {
    db.articleTranslation.findMany!.mockResolvedValue([{ slug: SLUG, article: DE_CE_SCRIPT }]);
    expect(await lancer(`--only=${SLUG}`, "--ecrire")).toBe(1);
    expect(await lancer(`--only=${SLUG}`)).toBe(1);
    expect(lignes.join("\n")).toContain("déjà en base");
    expect(appels(ECRITURES)).toEqual([]);
  });
});

describe("écriture", () => {
  it("n'écrit rien par défaut", async () => {
    expect(await lancer(`--only=${SLUG}`)).toBe(0);
    expect(await lancer(`--only=${SLUG}`, "--dry-run")).toBe(0);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(appels(ECRITURES)).toEqual([]);
  });

  it("crée l'article, sa traduction, ses étiquettes et ses sources", async () => {
    expect(await lancer(`--only=${SLUG}`, "--ecrire")).toBe(0);
    const data = db.article.create!.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      status: "published",
      publishedAt: new Date("2027-01-05T08:00:00Z"),
      indexationTier: "tier_1_indexable",
      isNews: false,
      plagiarismScore: null,
      generatedByJobId: null,
      templateVariant: null,
      featuredImage: `/images/articles/${SLUG}.png`,
      featuredImageAltFr: "Tableau des questions à poser",
    });
    expect(data.qualityScore).toBeGreaterThanOrEqual(NOTE_MINIMALE);
    expect(data.seoScore).toEqual(expect.any(Number));
    expect(data.readabilityScore).toEqual(expect.any(Number));
    expect(data.faqJson).toHaveLength(5);
    expect(db.articleTranslation.upsert!.mock.calls[0]![0].create).toMatchObject({
      locale: "fr",
      slug: SLUG,
      excerpt: article().metaDescription,
    });
    expect(db.articleTagOnArticle.upsert).toHaveBeenCalledTimes(3);
    expect(db.externalReference.upsert!.mock.calls[0]![0].create).toMatchObject({
      url: "https://www.cnil.fr/fr/a",
      isAlive: true,
      publisherDomain: "www.cnil.fr",
    });
    expect(db.contentCitation.upsert!.mock.calls[0]![0].create).toMatchObject({
      articleId: "art-1",
      externalReferenceId: "ref-1",
      anchorText: "la CNIL",
    });
    expect(appels(["delete", "deleteMany"])).toEqual([]);
  });

  it("remplace sans supprimer ni changer la date de publication", async () => {
    db.articleTranslation.findMany!.mockResolvedValue([{ slug: SLUG, article: DE_CE_SCRIPT }]);
    db.articleTranslation.findFirst!.mockResolvedValue({
      articleId: "art-0",
      article: DE_CE_SCRIPT,
    });
    expect(await lancer(`--only=${SLUG}`, "--ecrire", "--remplacer")).toBe(0);
    expect(db.article.create).not.toHaveBeenCalled();
    const data = db.article.update!.mock.calls[0]![0].data;
    expect(data).not.toHaveProperty("publishedAt");
    expect(data.generatedByJobId).toBeNull();
    expect(db.contentCitation.updateMany!.mock.calls[0]![0].data).toEqual({ articleId: null });
    expect(appels(["delete", "deleteMany"])).toEqual([]);
  });

  it("prévient les moteurs et pose l'empreinte, sans bloquer si l'un des deux échoue", async () => {
    expect(await lancer(`--only=${SLUG}`)).toBe(0);
    expect(indexer).not.toHaveBeenCalled();
    expect(empreinte).not.toHaveBeenCalled();

    indexer.mockRejectedValue(new Error("file fermée"));
    empreinte.mockRejectedValue(new Error("clé absente"));
    expect(await lancer(`--only=${SLUG}`, "--ecrire")).toBe(0);
    expect(indexer.mock.calls[0]![0]).toMatchObject({ articleId: "art-1", slug: SLUG });
    expect(empreinte.mock.calls[0]![1]).toMatchObject({ articleId: "art-1", provider: "voyage" });
    expect(lignes.join("\n")).toContain("IndexNow en échec");
    expect(lignes.join("\n")).toContain("empreinte en échec");
  });

  it("écrit le titre d'un tableau hors du tableau (<caption> retiré par le site)", async () => {
    const a = article();
    const e = await evaluerArticle({
      ...a,
      bodyHtml: `${a.bodyHtml}<table><caption>Les deux voies</caption><tr><td>a</td></tr></table>`,
    });
    expect(e.bodyHtml).toContain("<p><strong>Les deux voies</strong></p>");
    expect(e.bodyHtml).not.toContain("<caption>");
  });
});

describe("articles du dépôt", () => {
  const racine = path.resolve(__dirname, "../../..");
  const slugs = readdirSync(path.join(racine, DOSSIER_ARTICLES))
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length));

  it("chaque JSON est valide, noté au moins 70, sans mot interdit, avec son image", async () => {
    // Un dossier vide rendrait ce test vert sans rien contrôler.
    expect(slugs.length).toBeGreaterThanOrEqual(7);
    const fautes: string[] = [];
    // Les deux grilles de notation : le worker peut avoir l'équipe éditoriale allumée.
    for (const equipe of ["false", "true"]) {
      vi.stubEnv("CONTENT_EQUIPE_EDITORIALE", equipe);
      for (const slug of slugs) {
        const a = lireArticle(slug, path.join(racine, DOSSIER_ARTICLES));
        const { refus } = await evaluerArticle(a);
        fautes.push(...refus.map((r) => `${slug} (équipe=${equipe}) : ${r}`));
        if (!existsSync(path.join(racine, "public/images/articles", `${slug}.png`))) {
          fautes.push(`${slug} : image public/images/articles/${slug}.png absente`);
        }
      }
    }
    vi.unstubAllEnvs();
    expect(fautes).toEqual([]);
  });
});
