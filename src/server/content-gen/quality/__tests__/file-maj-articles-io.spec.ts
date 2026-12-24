/**
 * Tests : branchement réel de la mise à jour ciblée (base, Redis et Claude simulés).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  prisma: {
    article: { findMany: vi.fn() },
    seoModification: { findFirst: vi.fn() },
  },
  redis: { get: vi.fn(), set: vi.fn(), incr: vi.fn(), expire: vi.fn(), incrbyfloat: vi.fn() },
  claude: vi.fn(),
  dossier: vi.fn(),
  refus: vi.fn(),
  ecrire: vi.fn(),
  motif: vi.fn(),
  consigner: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("@/lib/redis", () => ({ redis: m.redis }));
vi.mock("../../providers/blog-claude", () => ({ genererTexteBlogClaude: m.claude }));
vi.mock("../../providers/job-porteur", () => ({
  creerJobPorteur: vi.fn(async () => ({ jobId: "j1", contentType: "blog" })),
}));
vi.mock("../../fact-check/verificateur-deux-phases", () => ({
  constituerDossierPreuves: m.dossier,
  verifierTexteFinal: vi.fn(),
}));
vi.mock("../doctrine-check", () => ({ checkDoctrine: vi.fn() }));
vi.mock("../refus-reecriture-io", () => ({
  articlesAvecRefus: m.refus,
  consignerRefusReecriture: m.consigner,
}));
vi.mock("../file-reecriture-cas-io", () => ({
  ecrireTexteSurPorteSure: m.ecrire,
  ecrireTexteSurPorteSureAvecMotif: async (e: unknown) => {
    const r = await m.ecrire(e);
    return r === true ? { ecrit: true } : { ecrit: false, motif: m.motif() };
  },
  preparerHtmlReecrit: (html: string) => html,
  SECONDES_2_JOURS_FILE: 172_800,
}));

import { FactCheckClaudeError } from "../../clients/claude-search";
import {
  CAMPAGNE_MAJ,
  executerFileMajArticles,
  META_DESCRIPTION_MAX,
  META_DESCRIPTION_MIN,
  MOTS_MIN_MAJ,
} from "../file-maj-articles";
import {
  dependancesFileMaj,
  FAQ_ARTICLES_PAR_PAGE,
  systemeMajArticle,
  consignePreuvesMaj,
  CALENDRIER_SANCTIONS_MAJ,
  CONSIGNES_CAMPAGNE_1C_MAJ,
  FAITS_JURIDIQUES_MAJ,
} from "../file-maj-articles-io";

const MAINTENANT = new Date("2026-12-03T10:00:00Z");
const ARTICLE = {
  id: "a1",
  slug: "formation-ia-angers",
  titre: "Formation IA à Angers",
  html: "<p>ancien</p>",
  intention: null,
  essais: 0,
  fait: false,
};
const DOSSIER = {
  preuves: [
    {
      affirmation: "Une preuve datée",
      chiffre: null,
      url: "https://www.insee.fr/a",
      titreSource: "INSEE",
      extrait: "x",
      consulteLe: "2026-12-03",
      expireLe: "2027-12-03",
    },
  ],
  refusees: 0,
  recherches: 1,
  coutUsd: 0.02,
  sources: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  m.refus.mockResolvedValue(new Set());
  m.redis.get.mockResolvedValue(null);
  m.dossier.mockResolvedValue(DOSSIER);
  m.prisma.seoModification.findFirst.mockResolvedValue(null);
  m.prisma.article.findMany.mockResolvedValue([
    {
      id: ARTICLE.id,
      searchIntent: null,
      translations: [{ slug: ARTICLE.slug, title: ARTICLE.titre, body: ARTICLE.html }],
    },
  ]);
});

describe("candidats", () => {
  it("seuls les refus de la campagne comptent", async () => {
    const l = await dependancesFileMaj(MAINTENANT).candidats([ARTICLE.slug]);
    expect(m.refus).toHaveBeenCalledWith("maj_articles", CAMPAGNE_MAJ);
    expect(l.map((a) => a.id)).toEqual(["a1"]);
  });

  it("article verrouillé : écarté, journalisé, aucun coût", async () => {
    m.prisma.seoModification.findFirst.mockResolvedValue({ etat: "proposee", appliqueeLe: null });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const r = await executerFileMajArticles({
        ...dependancesFileMaj(MAINTENANT),
        env: { MAJ_ARTICLES_ACTIVE: "true", CONTENT_PORTE_QUALITE: "true" },
      });
      expect(r.statut).toBe("rien-a-faire");
      expect(log.mock.calls.join(" ")).toContain("maj-articles.verrouille");
      expect(m.dossier).not.toHaveBeenCalled();
      expect(m.claude).not.toHaveBeenCalled();
      expect(m.redis.incrbyfloat).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});

describe("questionsPrises", () => {
  it("lit les autres articles publiés, par pages, et la consigne les liste", async () => {
    const autre = {
      faqJson: [{ question: "Quelle formation IA à Angers ?", answer: "Réponse." }],
      translations: [{ slug: "autre-slug", body: "<p>x</p>" }],
    };
    m.prisma.article.findMany
      .mockResolvedValueOnce(Array.from({ length: FAQ_ARTICLES_PAR_PAGE }, () => autre))
      .mockResolvedValueOnce([]);
    const d = dependancesFileMaj(MAINTENANT);
    const prises = await d.questionsPrises(ARTICLE);
    expect([...prises.values()]).toEqual([
      { question: "Quelle formation IA à Angers ?", slug: "autre-slug" },
    ]);
    expect(m.prisma.article.findMany).toHaveBeenCalledTimes(2);
    expect(m.prisma.article.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { status: "published", id: { not: "a1" } },
        skip: FAQ_ARTICLES_PAR_PAGE,
        take: FAQ_ARTICLES_PAR_PAGE,
      }),
    );
    m.claude.mockResolvedValue({
      output: "TITRE_SEO: T\nDESCRIPTION_SEO: D\n---HTML---\n<p>c</p>",
      costUsd: 0.2,
    });
    await d.reecrire({ article: ARTICLE, intention: "local", questionsPrises: prises });
    const requete = m.claude.mock.calls[0]![0] as { systemPrompt: string };
    expect(requete.systemPrompt).toContain("déjà prises");
    expect(requete.systemPrompt).toContain("Quelle formation IA à Angers");
  });
});

describe("questions de l'ancienne FAQ", () => {
  const prises = new Map([
    ["quel budget prevoir", { question: "Quel budget prévoir ?", slug: "paie" }],
    ["qui contacter", { question: "Qui contacter ?", slug: "paie-2" }],
    ["quelle formation a angers", { question: "Quelle formation à Angers ?", slug: "autre" }],
    ["quel logiciel choisir", { question: "Quel logiciel choisir ?", slug: "paie-3" }],
  ]);
  const html =
    "<h2>Questions fréquentes</h2><h3>1. Quel budget prévoir ?</h3><p>Réponse assez longue ici.</p>" +
    "<p><strong>Qui contacter ?</strong></p><p>Réponse assez longue ici.</p>";

  it("prises par un article hors thème : présentes en tête dans la consigne système", async () => {
    m.claude.mockResolvedValue({
      output: "TITRE_SEO: T\nDESCRIPTION_SEO: D\n---HTML---\n<p>c</p>",
      costUsd: 0.2,
    });
    await dependancesFileMaj(MAINTENANT).reecrire({
      article: { ...ARTICLE, html },
      intention: "local",
      questionsPrises: prises,
    });
    const { systemPrompt } = m.claude.mock.calls[0]![0] as { systemPrompt: string };
    expect(systemPrompt).toContain(
      "- Quel budget prévoir ?\n- Qui contacter ?\n- Quelle formation à Angers ?\n",
    );
    expect(systemPrompt).not.toContain("Quel logiciel choisir");
  });
});

describe("clés par campagne", () => {
  it("noter et marquerFait écrivent sous la campagne, le coût sans expiration", async () => {
    const d = dependancesFileMaj(MAINTENANT);
    await d.noter({ articleId: "a1", coutUsd: 0.4 });
    await d.marquerFait("a1");
    const cle = `maj-articles:${CAMPAGNE_MAJ}`;
    expect(m.redis.incrbyfloat).toHaveBeenCalledWith(`${cle}:cout`, 0.4);
    expect(m.redis.incrbyfloat).toHaveBeenCalledWith("maj-articles:cout:2026-12-03", 0.4);
    expect(m.redis.incr).toHaveBeenCalledWith(`${cle}:essais:a1`);
    expect(m.redis.set).toHaveBeenCalledWith(`${cle}:fait:a1`, MAINTENANT.toISOString());
    expect(m.redis.expire).not.toHaveBeenCalledWith(`${cle}:cout`, expect.anything());
    await d.coutCampagneUsd();
    expect(m.redis.get).toHaveBeenCalledWith(`${cle}:cout`);
  });
});

describe("reecrire", () => {
  const appeler = () =>
    dependancesFileMaj(MAINTENANT).reecrire({ article: ARTICLE, intention: "local" });

  it("dossier en échec payé : son coût est porté par l'erreur (compté dans le plafond)", async () => {
    m.dossier.mockRejectedValue(
      new FactCheckClaudeError("tronquée", "reponse_invalide", undefined, 0.31, "max_tokens"),
    );
    const err = await appeler().catch((e: unknown) => e);
    expect((err as { coutUsd: number }).coutUsd).toBeCloseTo(0.31, 5);
  });

  it("dossier d'abord, preuves dans la consigne, coûts additionnés, méta découpées", async () => {
    m.claude.mockResolvedValue({
      output: "TITRE_SEO: Titre\nDESCRIPTION_SEO: Description\n---HTML---\n<p>corps</p>",
      costUsd: 0.2,
    });
    const r = await appeler();
    expect(r).toMatchObject({
      html: "<p>corps</p>",
      metaTitre: "Titre",
      metaDescription: "Description",
      dossier: DOSSIER,
    });
    expect(r.coutUsd).toBeCloseTo(0.22, 5);
    const requete = m.claude.mock.calls[0]![0] as { systemPrompt: string; maxTokens: number };
    expect(requete.maxTokens).toBe(12000);
    expect(requete.systemPrompt).toContain("Une preuve datée");
  });

  it("sortie illisible : erreur nommée qui porte le coût déjà payé", async () => {
    m.claude.mockResolvedValue({ output: "<p>sans en-tête</p>", costUsd: 0.2 });
    await expect(appeler()).rejects.toMatchObject({
      name: "SortieMajIllisible",
      coutUsd: expect.closeTo(0.22, 5),
    });
  });

  it("dossier en échec : l'erreur porte un coût nul, aucune rédaction", async () => {
    m.dossier.mockRejectedValueOnce(new Error("recherche indisponible"));
    await expect(appeler()).rejects.toMatchObject({ coutUsd: 0 });
    expect(m.claude).not.toHaveBeenCalled();
  });

  it("un refus consigné porte le préfixe de la campagne", async () => {
    await dependancesFileMaj(MAINTENANT).consignerRefus?.({
      article: ARTICLE,
      html: "<p>n</p>",
      raison: "doctrine",
    });
    expect(m.consigner).toHaveBeenCalledWith(
      expect.objectContaining({ raison: `[${CAMPAGNE_MAJ}] doctrine` }),
    );
  });

  it("le motif d'un refus est gardé (borné) pour l'essai suivant, sous la campagne", async () => {
    await dependancesFileMaj(MAINTENANT).consignerRefus?.({
      article: ARTICLE,
      html: "<p>n</p>",
      raison: "Contrôle de contenu : FAQ absente ".repeat(100),
    });
    const appel = m.redis.set.mock.calls.find((c) => String(c[0]).includes(":motif:"));
    expect(appel?.[0]).toBe(`maj-articles:${CAMPAGNE_MAJ}:motif:a1`);
    expect(String(appel?.[1]).length).toBeLessThanOrEqual(600);
    expect(appel?.[2]).toBe("EX");
  });

  it("candidats : le motif gardé revient sur l'article", async () => {
    m.redis.get.mockImplementation(async (k: string) =>
      k.includes(":motif:") ? "FAQ absente" : null,
    );
    const l = await dependancesFileMaj(MAINTENANT).candidats([ARTICLE.slug]);
    expect(l[0]?.motifPrecedent).toBe("FAQ absente");
  });

  it("reecrire : le motif de l'essai précédent est dans la consigne de rédaction", async () => {
    m.claude.mockResolvedValue({
      output: "TITRE_SEO: T\nDESCRIPTION_SEO: D\n---HTML---\n<p>c</p>",
      costUsd: 0.1,
    });
    await dependancesFileMaj(MAINTENANT).reecrire({
      article: { ...ARTICLE, essais: 1, motifPrecedent: "FAQ absente" },
      intention: "local",
    });
    const s = (m.claude.mock.calls[0]![0] as { systemPrompt: string }).systemPrompt;
    expect(s).toContain("FAQ absente");
    expect(s).toMatch(/refusé/i);
  });

  it("reecrire : sans motif, aucune section de motif", async () => {
    m.claude.mockResolvedValue({
      output: "TITRE_SEO: T\nDESCRIPTION_SEO: D\n---HTML---\n<p>c</p>",
      costUsd: 0.1,
    });
    await dependancesFileMaj(MAINTENANT).reecrire({ article: ARTICLE, intention: "local" });
    const s = (m.claude.mock.calls[0]![0] as { systemPrompt: string }).systemPrompt;
    expect(s).not.toMatch(/essai précédent/i);
  });

  it("la consigne porte les faits juridiques prudents et les interdits de forme", () => {
    const s = systemeMajArticle("informational");
    expect(s).toContain("FAITS JURIDIQUES");
    expect(s).toMatch(/CNIL/);
    expect(s).toContain("2026/1744");
    expect(s).toMatch(/2 décembre 2027/);
    expect(s).toMatch(/2 août 2028/);
    expect(s).toContain("8 juillet 2026");
    expect(s).toMatch(/27 juillet 2026/);
    // Article 4 : remplacé, obligation de moyens qui pèse toujours sur fournisseurs ET déployeurs.
    expect(s).toMatch(/fournisseurs et les déployeurs/);
    expect(s).toMatch(/obligation de moyens/);
    expect(s).toMatch(/garantir un niveau précis/);
    expect(s).not.toMatch(/ni supprimé ni reporté/);
    // Article 99 : petites entreprises, plafond au montant le plus bas ; 35 M€ / 7 % inchangés.
    expect(s).toMatch(/montant le plus bas/);
    expect(s).toContain("annexe III reportée au 2 décembre 2027, annexe I au 2 août 2028");
    expect(s).toMatch(
      /petites entreprises de taille intermédiaire \(nouveau paragraphe 6 bis\), chaque amende des paragraphes 4 et 5/,
    );
    expect(s).not.toMatch(/pour ces entreprises, chaque amende/);
    expect(s).toMatch(/il a été remplacé/);
    expect(s).toContain("24 juillet 2026");
    expect(s).toMatch(/restent inchangés/);
    expect(s).toMatch(/ni transférée/);
    expect(s).toMatch(/faits fournis/);
    expect(s).toMatch(/35 millions d'euros ou 7 %/);
    expect(s).toMatch(/aucun montant en euros/);
    expect(s).toContain("{{price:journee-ia|flat}}");
    expect(s).toMatch(/TPE\/PME/);
    expect(s).toMatch(/1400 à 1600 mots, jamais moins de 1300/);
    expect(s).toMatch(/de 1300 à 1800 mots/);
    expect(s).toMatch(/réponse directe de 45 à 55 mots/);
    expect(s).toMatch(/148 à 152 caractères/);
    // Aucun contrôle n'est affaibli : les bornes de contrôle restent 1100 mots, 140-160 caractères.
    expect(MOTS_MIN_MAJ).toBe(1100);
    expect([META_DESCRIPTION_MIN, META_DESCRIPTION_MAX]).toEqual([140, 160]);
  });

  it("la consigne porte les interdits de la campagne : formation, notes internes, dates, CNIL", () => {
    const s = systemeMajArticle("informational");
    expect(s).toMatch(/ne la présente jamais comme obligatoire au sens strict/);
    expect(s).toMatch(/PROUVER/);
    expect(s).toMatch(/aucun format ni justificatif n'est imposé/);
    expect(s).toMatch(/seulement recommandé/);
    expect(s).toMatch(/« dossier de preuves », « consignes », « le dossier ne mentionne pas »/);
    expect(s).toMatch(/ne contient que des dates, jamais un montant d'amende/);
    expect(s).toMatch(/n'énonce aucune priorité de contrôle de la CNIL/);
    expect(s).toMatch(/« TPE\/PME » \(ni « TPE-PME »\)/);
  });

  it("campagne 1c : amendes, dates des sanctions, sujets écartés", () => {
    const s = systemeMajArticle("informational");
    expect(s).toMatch(/aucun exemple chiffré d'amende calculé pour une entreprise/);
    expect(s).toMatch(/montant le plus ÉLEVÉ/);
    expect(s).toMatch(
      /6 bis ne vise que les paragraphes 4 et 5 de l'article 99, jamais les pratiques interdites/,
    );
    expect(s).toMatch(/article 99 s'applique depuis le 2 août 2025/);
    expect(s).toMatch(/n'écris jamais qu'il s'applique au 2 août 2026/);
    expect(s).toMatch(/Seules les amendes de l'article 101 s'appliquent à partir du 2 août 2026/);
    expect(s).toMatch(/article 50\) : 2 août 2026/);
    expect(s).toMatch(/paragraphe 2, pour les systèmes déjà sur le marché : 2 décembre 2026/);
    expect(s).toMatch(/aucun justificatif n'est imposé/);
    expect(s).toMatch(/Aucune question de la FAQ ne porte sur le prix/);
  });

  it("campagne 1c : les consignes ajoutées n'emploient aucun mot refusé par la porte qualité", () => {
    // Même motif que le contrôle « mention interdite », laissé tel quel dans file-maj-articles.ts.
    const motsInterdits =
      /qualiopi|\bopco\b|\bcpf\b|certification|certifi[ée]|financement|grenoble|certifiante|certificat/i;
    expect(CONSIGNES_CAMPAGNE_1C_MAJ).not.toMatch(motsInterdits);
    expect(CALENDRIER_SANCTIONS_MAJ).not.toMatch(motsInterdits);
    expect(CONSIGNES_CAMPAGNE_1C_MAJ).not.toMatch(/\b(RNCP|RS)\b/);
    expect(FAITS_JURIDIQUES_MAJ).toContain(CALENDRIER_SANCTIONS_MAJ);
  });

  it("les trois consignes absolues « sans chiffre » exceptent les faits juridiques fournis, bloc présent", () => {
    const exception = "hors faits juridiques fournis ci-dessus";
    const systeme = systemeMajArticle("informational");
    // L'exception renvoie à « ci-dessus » : le bloc de faits est bien dans le prompt, avant les consignes.
    expect(systeme).toContain("FAITS JURIDIQUES");
    expect(systeme).toContain("annexe III reportée au 2 décembre 2027");
    expect(systeme.toLowerCase()).toContain(`sources : ${exception}`);
    const avecPreuves = consignePreuvesMaj({
      preuves: [{ affirmation: "a", url: "https://x.fr" }],
    } as never);
    expect(avecPreuves).toMatch(/Hors faits juridiques fournis ci-dessus, n'écris AUCUN chiffre/);
    const vide = consignePreuvesMaj({ preuves: [] } as never);
    expect(vide).toContain(`${exception}, écris tout le texte sans aucun chiffre`);
    // L'ordre du prompt réel : faits d'abord, consignes ensuite.
    const complet = `${systeme}${avecPreuves}`;
    expect(complet.indexOf("FAITS JURIDIQUES")).toBeLessThan(
      complet.indexOf("Hors faits juridiques"),
    );
    // Aucun contrôle affaibli : le reste de la règle reste absolu.
    expect(avecPreuves).toMatch(
      /S'il manque une preuve pour une affirmation, écris la phrase SANS chiffre/,
    );
  });

  it("la consigne système annonce le rédacteur, la FAQ, le tableau et le format", () => {
    const s = systemeMajArticle("informational");
    expect(s).toContain("Tu es rédacteur pour Axion-IA.com, une entreprise française");
    expect(s).not.toContain("Manon");
    expect(s).toMatch(/FAQ OBLIGATOIRE/);
    expect(s).toMatch(/<thead>/);
    expect(s).toContain("---HTML---");
  });
});

describe("enregistrer", () => {
  it("transmet le dossier et les méta au chemin d'écriture sûr", async () => {
    m.ecrire.mockResolvedValue(true);
    await dependancesFileMaj(MAINTENANT).enregistrer({
      article: ARTICLE,
      html: "<p>n</p>",
      metaTitre: "Titre",
      metaDescription: "Description",
      dossier: DOSSIER,
    });
    expect(m.ecrire).toHaveBeenCalledWith(
      expect.objectContaining({
        dossier: DOSSIER,
        metaTitre: "Titre",
        metaDescription: "Description",
        clesCoutEnPlus: [`maj-articles:${CAMPAGNE_MAJ}:cout`],
      }),
    );
  });
});

describe("refus à l'écriture : motif exact journalisé, sanctions légales tolérées", () => {
  it("journalise le motif (sans contenu) et le rend à la file", async () => {
    m.ecrire.mockResolvedValue(false);
    m.motif.mockReturnValue("conformite:relecture-humaine:prix-hors-ssot");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const r = await dependancesFileMaj(MAINTENANT).enregistrer({
        article: ARTICLE,
        html: "<p>contenu secret</p>",
        metaTitre: "T",
        metaDescription: "D",
      });
      expect(r).toEqual({ ecrit: false, motif: "conformite:relecture-humaine:prix-hors-ssot" });
      const ligne = log.mock.calls.map((c) => String(c[0])).join(" ");
      expect(ligne).toContain("maj-articles.non-enregistre");
      expect(ligne).toContain("conformite:relecture-humaine:prix-hors-ssot");
      expect(ligne).not.toContain("contenu secret");
    } finally {
      log.mockRestore();
    }
  });

  it("demande la tolérance des sanctions légales à l'écriture", async () => {
    m.ecrire.mockResolvedValue(true);
    await dependancesFileMaj(MAINTENANT).enregistrer({
      article: ARTICLE,
      html: "<p>n</p>",
      metaTitre: "T",
      metaDescription: "D",
    });
    expect(m.ecrire).toHaveBeenCalledWith(
      expect.objectContaining({ sanctionsLegalesTolerees: true }),
    );
  });
});

describe("reprise unique après une coupure max_tokens", () => {
  const cle = `maj-articles:${CAMPAGNE_MAJ}`;
  const trace = (erreur: string, statut = "erreur-reecriture") =>
    JSON.stringify({ slug: ARTICLE.slug, statut, etape: "redaction", erreur });
  const etat = (essais: string, tr: string | null) =>
    m.redis.get.mockImplementation(async (k: string) =>
      k === `${cle}:essais:a1` ? essais : k === `maj-articles:trace:${ARTICLE.slug}` ? tr : null,
    );

  it("3 essais brûlés par une coupure : UN essai de plus, une seule fois", async () => {
    etat("3", trace("FactCheckClaudeError:reponse_invalide:max_tokens"));
    m.redis.set.mockResolvedValue("OK");
    const l = await dependancesFileMaj(MAINTENANT).candidats([ARTICLE.slug]);
    expect(l[0]?.essais).toBe(2);
    expect(m.redis.set).toHaveBeenCalledWith(
      `${cle}:reprise-coupure:a1`,
      expect.any(String),
      "EX",
      expect.any(Number),
      "NX",
    );
  });

  it("reprise déjà accordée (marqueur présent) : l'article reste fermé, pas de boucle", async () => {
    etat("3", trace("FactCheckClaudeError:reponse_invalide:max_tokens"));
    m.redis.set.mockResolvedValue(null);
    const l = await dependancesFileMaj(MAINTENANT).candidats([ARTICLE.slug]);
    expect(l[0]?.essais).toBe(3);
  });

  it("une autre erreur ne rouvre rien", async () => {
    etat("3", trace("ProviderError:rate_limit"));
    const l = await dependancesFileMaj(MAINTENANT).candidats([ARTICLE.slug]);
    expect(l[0]?.essais).toBe(3);
    expect(m.redis.set).not.toHaveBeenCalled();
  });

  it("moins de 3 essais : rien à rouvrir", async () => {
    etat("2", trace("FactCheckClaudeError:reponse_invalide:max_tokens"));
    const l = await dependancesFileMaj(MAINTENANT).candidats([ARTICLE.slug]);
    expect(l[0]?.essais).toBe(2);
    expect(m.redis.set).not.toHaveBeenCalled();
  });
});

describe("plafond de sortie de la réécriture", () => {
  it("proportionné à la longueur de l'article, borné", async () => {
    const { plafondSortieReecriture } = await import("../file-maj-articles-io");
    expect(plafondSortieReecriture("x".repeat(100))).toBe(12_000);
    expect(plafondSortieReecriture("x".repeat(30_000))).toBeGreaterThan(12_000);
    expect(plafondSortieReecriture("x".repeat(10_000_000))).toBe(24_000);
  });
});
