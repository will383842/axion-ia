/**
 * Tests : file de mise à jour ciblée d'articles publiés (aucun appel Claude, tout est injecté).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  articlesAMettreAJour,
  executerFileMajArticles,
  intentionDe,
  libellesPourTrace,
  nomErreur,
  majArticlesActive,
  majArticlesParJour,
  plafondMajUsd,
  problemesDeContenu,
  slugsMajArticles,
  MAX_ESSAIS_PAR_ARTICLE,
  SLUGS_DEJA_FAITS,
  SLUGS_MAJ_ARTICLES,
  type ArticleAMettreAJour,
  type DependancesFileMaj,
  type TraceMajArticle,
  RAISON_NON_ENREGISTRE,
  avecCout,
  lireSortieMaj,
  problemesDeMeta,
  SortieMajIllisible,
  PLAFOND_CAMPAGNE_USD,
} from "../file-maj-articles";
import { dependancesFileMaj } from "../file-maj-articles-io";
import { slugsForcesDe } from "../file-maj-articles-worker";
import { redis } from "@/lib/redis";

// ── Amorçage de la file (voir le bloc `describe` en fin de fichier) ──────────
// `bootRepeatableJobs` vit dans `src/server/queue/queues.ts`, qui instancie les files
// BullMQ au chargement et importe les modules e-mail. On mocke la file et la connexion
// pour ne mesurer QUE la planification : aucun Redis, aucune base, aucun réseau.
//
// Le mock enregistre chaque `add` (file, nom, données, options) : c'est ce journal qui
// permet de distinguer l'amorçage du cron quotidien, tous deux posés sur `maj-articles`.
const h = vi.hoisted(() => ({
  ajouts: [] as Array<{
    file: string;
    nom: string;
    donnees: unknown;
    options: Record<string, unknown> | undefined;
  }>,
}));

vi.mock("bullmq", () => ({
  Queue: class {
    readonly nom: string;
    readonly add = vi.fn(
      async (nom: string, donnees: unknown, options?: Record<string, unknown>) => {
        h.ajouts.push({ file: this.nom, nom, donnees, options });
        return { id: "tache" };
      },
    );
    readonly getRepeatableJobs = vi.fn(async () => []);
    readonly removeRepeatable = vi.fn(async () => undefined);
    readonly removeRepeatableByKey = vi.fn(async () => undefined);
    constructor(nom: string) {
      this.nom = nom;
    }
  },
}));

vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({ status: "ready" }),
  getBullConnectionOrThrow: () => ({ status: "ready" }),
  isBullmqDisabled: () => false,
}));

// ── Porteur de coût (voir le `describe` « un porteur de coût par article ») ──
// Le branchement réel crée un porteur PAR article. On simule Claude et la fabrique de porteurs
// pour observer les `jobId` réellement remis à chaque réécriture, sans réseau ni base.
const sim = vi.hoisted(() => {
  const etat = { html: "<p>court</p>", coutUsd: 0.5, jobIds: [] as string[], n: 0 };
  return {
    etat,
    claude: vi.fn(async (a: { jobId: string }) => {
      etat.jobIds.push(a.jobId);
      return { output: etat.html, coutUsd: etat.coutUsd };
    }),
    porteur: vi.fn(async () => ({ jobId: `job-${++etat.n}`, contentType: "blog" })),
  };
});

vi.mock("../../providers/blog-claude", () => ({ genererTexteBlogClaude: sim.claude }));
vi.mock("../../providers/job-porteur", () => ({ creerJobPorteur: sim.porteur }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("../doctrine-check", () => ({
  checkDoctrine: vi.fn(async () => ({ blockingViolations: [] })),
}));
vi.mock("../../fact-check/verificateur-deux-phases", () => ({
  constituerDossierPreuves: vi.fn(async () => ({
    preuves: [],
    refusees: 0,
    recherches: 0,
    coutUsd: 0,
    sources: [],
  })),
  verifierTexteFinal: vi.fn(),
}));
vi.mock("../file-reecriture-cas-io", () => ({
  ecrireTexteSurPorteSure: vi.fn(async () => true),
  preparerHtmlReecrit: (html: string) => html,
  SECONDES_2_JOURS_FILE: 172_800,
}));

import { bootRepeatableJobs, PATTERN_MAJ_ARTICLES } from "@/server/queue/queues";
import { FUSEAU_SEO_PILOTAGE } from "@/server/seo-pilotage/planification";

const mots = (n: number, m = "mot") => Array.from({ length: n }, () => m).join(" ");
const para = (n: number) => `<p>${mots(n, "concret")}.</p>`;
const TABLEAU = `<table><thead><tr><th>Étape</th><th>Rôle</th></tr></thead><tbody>
<tr><td>Cadrage</td><td>Direction</td></tr><tr><td>Essai</td><td>Équipe</td></tr>
<tr><td>Suivi</td><td>Référent</td></tr></tbody></table>`;
const faq = (n: number) =>
  `<h2>Questions fréquentes</h2>${Array.from(
    { length: n },
    (_, i) => `<h3>Que faut-il prévoir au point ${i + 1} ?</h3>${para(45)}`,
  ).join("")}`;
function texte(o: { questions?: number; tableau?: boolean; remplissage?: number } = {}): string {
  return `<p>${mots(50, "réponse")}.</p>
<h2>Comment cadrer le projet ?</h2>${para(55)}${para(60)}${para(65)}
${Array.from({ length: o.remplissage ?? 8 }, () => para(80)).join("")}
${o.tableau === false ? "" : TABLEAU}
<p>Sources : <a href="https://www.insee.fr/a">INSEE</a>, <a href="https://www.cnil.fr/b">CNIL</a>,
<a href="https://www.bpifrance.fr/c">Bpifrance</a>.</p>
${faq(o.questions ?? 6)}`;
}
const BON = texte();
const TITRE = "Comment cadrer un projet d'IA en entreprise ?";
const DESCRIPTION =
  "Cadrer un projet d'IA demande un objectif clair, des données propres et une équipe impliquée. Voici les étapes à suivre et les pièges à éviter.";
const sortie = (html = BON, coutUsd = 0.5) => ({
  html,
  metaTitre: TITRE,
  metaDescription: DESCRIPTION,
  coutUsd,
});

const art = (slug: string, over: Partial<ArticleAMettreAJour> = {}): ArticleAMettreAJour => ({
  id: slug,
  slug,
  titre: `Comment faire ${slug} ?`,
  html: "<p>ancien texte 2026</p>",
  intention: null,
  essais: 0,
  fait: false,
  ...over,
});

function deps(over: Partial<DependancesFileMaj> = {}): DependancesFileMaj {
  return {
    env: { MAJ_ARTICLES_ACTIVE: "true", CONTENT_PORTE_QUALITE: "true" },
    reserverQuota: vi.fn(async () => 1),
    coutAujourdhuiUsd: vi.fn(async () => 0),
    coutCampagneUsd: vi.fn(async () => 0),
    candidats: async () => [art("ai-act-impact-eti-france-2026")],
    noter: vi.fn(async () => {}),
    questionsPrises: vi.fn(async () => new Map()),
    reecrire: vi.fn(async () => sortie()),
    controlerDoctrine: vi.fn(async () => []),
    enregistrer: vi.fn(async () => true),
    marquerFait: vi.fn(async () => {}),
    ...over,
  };
}

describe("liste fermée", () => {
  it("n'inclut jamais un article déjà fait, même ajouté par l'env, ni forcé", async () => {
    expect([...SLUGS_DEJA_FAITS]).toEqual([
      "3-quick-wins-ia-operationnels-2026",
      "audit-conformite-ai-act-france-2026",
      "formation-ia-saint-etienne-guide-pratique",
      "formation-ia-houilles-pme",
      "formation-ia-angers",
      "audit-conformite-ia-rgpd-gonesse",
    ]);
    for (const fait of SLUGS_DEJA_FAITS) {
      expect(slugsMajArticles({ MAJ_ARTICLES_SLUGS: `${fait},autre` })).not.toContain(fait);
      expect([...SLUGS_MAJ_ARTICLES]).not.toContain(fait);
    }
    const candidats = vi.fn(async (_s?: ReadonlyArray<string>) => []);
    await executerFileMajArticles(deps({ candidats, slugsForces: [...SLUGS_DEJA_FAITS, "autre"] }));
    expect(candidats).toHaveBeenCalledWith(["autre"]);
  });

  it("contient exactement les 2 slugs restants (les 6 publiés ne sont jamais refaits)", () => {
    expect([...SLUGS_MAJ_ARTICLES]).toEqual([
      "ai-act-impact-eti-france-2026",
      "formation-ia-tourcoing-top-10",
    ]);
  });
  it("MAJ_ARTICLES_SLUGS ajoute des slugs, sans doublon, bornée à 100", () => {
    expect(slugsMajArticles({}).length).toBe(2);
    const l = slugsMajArticles({ MAJ_ARTICLES_SLUGS: " x-1 ,ai-act-impact-eti-france-2026,,y-2" });
    expect(l).toContain("x-1");
    expect(l).toContain("y-2");
    expect(l.length).toBe(4);
    const beaucoup = Array.from({ length: 300 }, (_, i) => `s-${i}`).join(",");
    expect(slugsMajArticles({ MAJ_ARTICLES_SLUGS: beaucoup }).length).toBe(100);
  });
});

describe("réglages", () => {
  it("éteinte par défaut, seule la valeur « true » allume", () => {
    expect(majArticlesActive({})).toBe(false);
    expect(majArticlesActive({ MAJ_ARTICLES_ACTIVE: "1" })).toBe(false);
    expect(majArticlesActive({ MAJ_ARTICLES_ACTIVE: "true" })).toBe(true);
  });
  it("rythme 1 à 100, défaut 1", () => {
    expect(majArticlesParJour({})).toBe(1);
    expect(majArticlesParJour({ MAJ_ARTICLES_PAR_JOUR: "0" })).toBe(1);
    expect(majArticlesParJour({ MAJ_ARTICLES_PAR_JOUR: "500" })).toBe(100);
    expect(majArticlesParJour({ MAJ_ARTICLES_PAR_JOUR: "7" })).toBe(7);
    expect(majArticlesParJour({ MAJ_ARTICLES_PAR_JOUR: "abc" })).toBe(1);
  });
  it("plafond 60 $ par défaut", () => {
    expect(plafondMajUsd({})).toBe(60);
    expect(plafondMajUsd({ MAJ_ARTICLES_PLAFOND_USD: "-3" })).toBe(60);
    expect(plafondMajUsd({ MAJ_ARTICLES_PLAFOND_USD: "10" })).toBe(10);
  });
});

describe("articlesAMettreAJour", () => {
  it("trois essais au plus par article", () => {
    expect(MAX_ESSAIS_PAR_ARTICLE).toBe(3);
  });

  it("écarte les faits, les épuisés et les slugs hors liste, dans l'ordre de la liste", () => {
    const l = articlesAMettreAJour(
      [
        art("formation-ia-tourcoing-top-10"),
        art("ai-act-impact-eti-france-2026"),
        art("audit-conformite-ia-rgpd-gonesse", { fait: true }),
        art("formation-ia-tourcoing-top-10", { essais: 3 }),
        art("hors-liste"),
      ],
      SLUGS_MAJ_ARTICLES,
    );
    expect(l.map((a) => a.slug)).toEqual([
      "ai-act-impact-eti-france-2026",
      "formation-ia-tourcoing-top-10",
    ]);
  });
});

describe("intention de recherche", () => {
  it("garde l'intention enregistrée", () => {
    expect(intentionDe(art("x", { intention: "commercial_investigation" }))).toBe(
      "commercial_investigation",
    );
  });
  it("devine : ville → local, sinon informationnelle", () => {
    expect(
      intentionDe(art("formation-ia-tourcoing-top-10", { titre: "Formation IA à Angers" })),
    ).toBe("local");
    expect(intentionDe(art("audit-conformite-ia-rgpd-gonesse", { titre: "Audit AI Act" }))).toBe(
      "informational",
    );
  });
});

describe("problemesDeContenu", () => {
  it("accepte un texte conforme", () => {
    expect(problemesDeContenu(BON, "informational")).toEqual([]);
  });
  it.each(["Qualiopi", "OPCO", "certification", "CPF", "financement public"])(
    "rejette « %s »",
    (mot) => {
      const html = BON.replace("Sources :", `Nous avons la ${mot} pour vous. Sources :`);
      expect(problemesDeContenu(html, "informational").length).toBeGreaterThan(0);
    },
  );
  it("accepte Grenoble (siège) citée avec toute la France", () => {
    const html = BON.replace(
      "Sources :",
      "Notre siège est à Grenoble et nous intervenons partout en France. Sources :",
    );
    expect(html).toContain("Grenoble");
    expect(problemesDeContenu(html, "informational")).toEqual([]);
  });
  it("rejette « Aucun gain garanti » et « Williams seul »", () => {
    expect(
      problemesDeContenu(BON + "<p>Aucun gain garanti.</p>", "informational").length,
    ).toBeGreaterThan(0);
    expect(
      problemesDeContenu(BON + "<p>Williams seul fait le travail.</p>", "informational").length,
    ).toBeGreaterThan(0);
  });
  it("rejette un lien vers une page qui n'existe pas", () => {
    for (const lien of ["/fr/glossaire/base-vectorielle", "/fr/guides/mettre-en-place-ia-pme"]) {
      expect(
        problemesDeContenu(BON + `<p><a href="${lien}">x</a></p>`, "informational").length,
      ).toBeGreaterThan(0);
    }
  });
  it("exige une réponse directe de 40 à 60 mots en tête", () => {
    const court = BON.replace(mots(50, "réponse"), mots(10, "réponse"));
    expect(problemesDeContenu(court, "informational").join(" ")).toMatch(/réponse directe/);
  });
  it("exige au moins 3 passages citables", () => {
    const peu = `<p>${mots(50)}.</p>${para(20)}${para(20)}<p><a href="https://a.fr/1">a</a> <a href="https://b.fr/1">b</a> <a href="https://c.fr/1">c</a></p>`;
    expect(problemesDeContenu(peu, "informational").join(" ")).toMatch(/passages citables/);
  });
  it("exige des sources externes pour une intention informationnelle", () => {
    const sans = BON.replace(/<a [^>]*>[^<]*<\/a>/g, "x");
    expect(problemesDeContenu(sans, "informational").join(" ")).toMatch(/intention/i);
  });
  it("FAQ obligatoire de 6 à 8 questions, chacune avec sa réponse", () => {
    const pb = (html: string) => problemesDeContenu(html, "informational").join(" ");
    expect(pb(texte({ questions: 2, remplissage: 11 }))).toMatch(/FAQ/);
    expect(pb(texte({ questions: 9 }))).toMatch(/FAQ/);
    expect(pb(texte({ questions: 8 }))).toBe("");
    expect(pb(BON.replace("<h2>Questions fréquentes</h2>", ""))).toMatch(/FAQ obligatoire/);
    const sansReponse = BON.replace(/(point 1 \?<\/h3>)<p>[^<]*<\/p>/, "$1<p> </p>");
    expect(pb(sansReponse)).toMatch(/FAQ/);
    expect(pb(BON.replace("point 1 ?", "point 1"))).toMatch(/FAQ/);
  });
  it("exige un tableau avec en-tête et 3 lignes", () => {
    const pb = (html: string) => problemesDeContenu(html, "informational").join(" ");
    expect(pb(texte({ tableau: false }))).toMatch(/tableau/);
    expect(pb(BON.replace("<tr><td>Suivi</td><td>Référent</td></tr>", ""))).toMatch(/tableau/);
  });
  it("refuse un texte d'environ 900 mots", () => {
    const p = problemesDeContenu(texte({ remplissage: 4 }), "informational");
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(/trop court/);
  });
  it.each(["rédigé par une IA", "généré par IA", "générée avec une intelligence artificielle"])(
    "refuse la mention « %s »",
    (mention) => {
      const p = problemesDeContenu(`${BON}<p>Ce texte est ${mention}.</p>`, "informational");
      expect(p.join(" ")).toMatch(/par une IA/);
    },
  );
});

describe("lireSortieMaj", () => {
  it("découpe le titre, la description et le HTML (même sous une clôture de code)", () => {
    const brut = `TITRE_SEO: ${TITRE}\nDESCRIPTION_SEO: ${DESCRIPTION}\n---HTML---\n<p>Corps.</p>`;
    const attendu = { metaTitre: TITRE, metaDescription: DESCRIPTION, html: "<p>Corps.</p>" };
    expect(lireSortieMaj(brut)).toEqual(attendu);
    expect(lireSortieMaj(`\`\`\`html\n${brut}`)).toEqual(attendu);
  });
  it.each([
    "<p>Corps seul.</p>",
    "TITRE_SEO: t\n---HTML---\n<p>x</p>",
    "TITRE_SEO: t\nDESCRIPTION_SEO: d\n<p>x</p>",
    "TITRE_SEO: t\nDESCRIPTION_SEO: d\n---HTML---\n   ",
  ])("illisible : %j", (brut) => {
    expect(() => lireSortieMaj(brut)).toThrow(SortieMajIllisible);
  });
});

describe("problemesDeMeta", () => {
  it("accepte des méta conformes", () => {
    expect(problemesDeMeta(TITRE, DESCRIPTION)).toEqual([]);
  });
  it("refuse un titre de 55 caractères, la marque, une description courte, un mot interdit", () => {
    expect(problemesDeMeta("a".repeat(55), DESCRIPTION).join(" ")).toMatch(/titre SEO/);
    expect(
      problemesDeMeta("Cadrer un projet avec Axion-IA en 2027", DESCRIPTION).join(" "),
    ).toMatch(/sans « Axion-IA »/);
    expect(problemesDeMeta(TITRE, "Trop courte.").join(" ")).toMatch(/description SEO/);
    expect(
      problemesDeMeta("Projet d'IA Qualiopi : comment le cadrer ?", DESCRIPTION).join(" "),
    ).toMatch(/méta/);
    expect(
      problemesDeMeta("Projet d'IA au succès garanti : le cadrer", DESCRIPTION).join(" "),
    ).toMatch(/garanti/);
  });
});

describe("questions de FAQ déjà portées ailleurs", () => {
  const prises = new Map([
    ["que faut-il prevoir au point 1", { question: "Que faut-il prévoir ?", slug: "autre-slug" }],
  ]);

  it("refus qui nomme la question et le slug ; rien n'est écrit", async () => {
    const consignerRefus = vi.fn(async () => {});
    const d = deps({ consignerRefus, questionsPrises: async () => prises });
    const r = await executerFileMajArticles(d);
    expect(r.resultats[0]?.statut).toBe("refuse-par-controle");
    expect(r.resultats[0]?.problemes?.join(" ")).toContain("Que faut-il prévoir au point 1 ?");
    expect(r.resultats[0]?.problemes?.join(" ")).toContain("autre-slug");
    expect(d.enregistrer).not.toHaveBeenCalled();
    expect(d.reecrire).toHaveBeenCalledWith(expect.objectContaining({ questionsPrises: prises }));
  });

  it("lecture en panne : aucun appel payant", async () => {
    const d = deps({
      questionsPrises: async () => {
        throw new Error("base");
      },
    });
    const r = await executerFileMajArticles(d);
    expect(r.resultats[0]?.statut).toBe("erreur-reecriture");
    expect(d.reecrire).not.toHaveBeenCalled();
    expect(d.enregistrer).not.toHaveBeenCalled();
  });
});

describe("campagne", () => {
  it("porte éteinte : reecrire jamais appelé, aucun refus consigné", async () => {
    const consignerRefus = vi.fn(async () => {});
    for (const porte of [undefined, "false", "1"]) {
      const d = deps({
        env: { MAJ_ARTICLES_ACTIVE: "true", CONTENT_PORTE_QUALITE: porte },
        consignerRefus,
      });
      expect((await executerFileMajArticles(d)).statut).toBe("desactive");
      expect(d.reecrire).not.toHaveBeenCalled();
      expect(d.reserverQuota).not.toHaveBeenCalled();
      expect(d.noter).not.toHaveBeenCalled();
    }
    expect(consignerRefus).not.toHaveBeenCalled();
  });
  it("plafond de campagne atteint : reecrire n'est jamais appelé", async () => {
    const d = deps({ coutCampagneUsd: async () => PLAFOND_CAMPAGNE_USD });
    expect((await executerFileMajArticles(d)).statut).toBe("plafond");
    expect(d.reecrire).not.toHaveBeenCalled();
    expect(d.noter).not.toHaveBeenCalled();
  });
  it("le coût du passage s'ajoute au coût de campagne lu au départ", async () => {
    let n = 0;
    const d = deps({
      env: {
        MAJ_ARTICLES_ACTIVE: "true",
        CONTENT_PORTE_QUALITE: "true",
        MAJ_ARTICLES_PAR_JOUR: "3",
      },
      reserverQuota: async () => ++n,
      coutCampagneUsd: async () => PLAFOND_CAMPAGNE_USD - 0.5,
      candidats: async () => [
        art("formation-ia-tourcoing-top-10"),
        art("audit-conformite-ia-rgpd-gonesse"),
      ],
    });
    expect((await executerFileMajArticles(d)).resultats).toHaveLength(1);
    expect(d.reecrire).toHaveBeenCalledTimes(1);
  });
  it("une erreur après dépense : le coût payé est noté", async () => {
    const d = deps({
      reecrire: async () => {
        throw avecCout(new SortieMajIllisible(), 0.4);
      },
    });
    const r = await executerFileMajArticles(d);
    expect(r.resultats[0]).toMatchObject({ erreur: "SortieMajIllisible", coutUsd: 0.4 });
    expect(d.noter).toHaveBeenCalledWith({
      articleId: "ai-act-impact-eti-france-2026",
      coutUsd: 0.4,
    });
  });
  it("méta non conformes : refusé, rien n'est écrit", async () => {
    const d = deps({ reecrire: async () => ({ ...sortie(), metaTitre: "a".repeat(55) }) });
    expect((await executerFileMajArticles(d)).resultats[0]?.statut).toBe("refuse-par-controle");
    expect(d.enregistrer).not.toHaveBeenCalled();
  });
  it("enregistrer reçoit les méta", async () => {
    const d = deps();
    await executerFileMajArticles(d);
    expect(d.enregistrer).toHaveBeenCalledWith(
      expect.objectContaining({ metaTitre: TITRE, metaDescription: DESCRIPTION }),
    );
  });
});

describe("executerFileMajArticles", () => {
  it("éteinte : aucun appel, aucune lecture", async () => {
    const d = deps({
      env: {},
      candidats: vi.fn(async () => [art("ai-act-impact-eti-france-2026")]),
    });
    const r = await executerFileMajArticles(d);
    expect(r.statut).toBe("desactive");
    // Éteinte : ni lecture, ni quota, ni coût, ni appel payant.
    expect(d.candidats).not.toHaveBeenCalled();
    expect(d.coutAujourdhuiUsd).not.toHaveBeenCalled();
    expect(d.reserverQuota).not.toHaveBeenCalled();
    expect(d.noter).not.toHaveBeenCalled();
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("liste épuisée : « rien à faire », aucun appel payant", async () => {
    const d = deps({
      candidats: async () => [art("formation-ia-tourcoing-top-10", { fait: true })],
    });
    const r = await executerFileMajArticles(d);
    expect(r.statut).toBe("rien-a-faire");
    expect(d.reecrire).not.toHaveBeenCalled();
    expect(d.noter).not.toHaveBeenCalled();
  });

  it("plafond atteint : aucun appel", async () => {
    const d = deps({ coutAujourdhuiUsd: async () => 60 });
    expect((await executerFileMajArticles(d)).statut).toBe("plafond");
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("le coût n'est compté qu'une fois : `noter` alimente le compteur lu par le plafond (20 × 3 $ sous 60 $)", async () => {
    let compteur = 0; // comme Redis : `noter` y écrit, `coutAujourdhuiUsd` le relit
    let n = 0;
    const slugs = [...SLUGS_MAJ_ARTICLES];
    const arts = Array.from({ length: 20 }, (_, i) =>
      art(slugs[i % slugs.length]!, { id: `id${i}` }),
    );
    const faits = new Set<string>();
    const d = deps({
      env: {
        MAJ_ARTICLES_ACTIVE: "true",
        CONTENT_PORTE_QUALITE: "true",
        MAJ_ARTICLES_PAR_JOUR: "20",
        MAJ_ARTICLES_PLAFOND_USD: "60",
      },
      candidats: async () => arts.map((a) => ({ ...a, fait: faits.has(a.id) })),
      reserverQuota: vi.fn(async () => ++n),
      coutAujourdhuiUsd: vi.fn(async () => compteur),
      reecrire: vi.fn(async () => sortie(BON, 3)),
      noter: vi.fn(async ({ coutUsd }: { articleId: string; coutUsd: number }) => {
        compteur += coutUsd;
      }),
      marquerFait: vi.fn(async (id: string) => {
        faits.add(id);
      }),
    });
    const r = await executerFileMajArticles({ ...d, coutCampagneUsd: async () => -100 });
    expect(d.reecrire).toHaveBeenCalledTimes(20);
    expect(r.resultats).toHaveLength(20);
  });

  it("quota atteint : aucun appel", async () => {
    const d = deps({ reserverQuota: async () => 2 });
    expect((await executerFileMajArticles(d)).statut).toBe("quota");
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("réécrit, enregistre, marque fait, et note l'essai", async () => {
    const d = deps({ candidats: async () => [art("formation-ia-tourcoing-top-10")] });
    const r = await executerFileMajArticles(d);
    expect(r.resultats[0]?.statut).toBe("mis-a-jour");
    expect(d.enregistrer).toHaveBeenCalledTimes(1);
    expect(d.marquerFait).toHaveBeenCalledTimes(1);
    expect(d.noter).toHaveBeenCalledWith({
      articleId: "formation-ia-tourcoing-top-10",
      coutUsd: 0.5,
    });
  });

  it("l'intention est déterminée AVANT l'appel et transmise à la réécriture", async () => {
    const d = deps({
      candidats: async () => [
        art("formation-ia-tourcoing-top-10", { titre: "Formation IA Angers" }),
      ],
    });
    await executerFileMajArticles(d);
    expect(d.reecrire).toHaveBeenCalledWith(expect.objectContaining({ intention: "local" }));
  });

  it("texte avec « Qualiopi » : refusé, rien n'est écrit, l'ancien reste", async () => {
    const d = deps({
      reecrire: vi.fn(async () =>
        sortie(BON.replace("Sources :", "Nous sommes Qualiopi. Sources :")),
      ),
    });
    const r = await executerFileMajArticles(d);
    expect(r.resultats[0]?.statut).toBe("refuse-par-controle");
    expect(d.enregistrer).not.toHaveBeenCalled();
    expect(d.marquerFait).not.toHaveBeenCalled();
    expect(d.noter).toHaveBeenCalledTimes(1);
  });

  it("le contrôle doctrine refuse : rien n'est écrit", async () => {
    const d = deps({ controlerDoctrine: vi.fn(async () => ["naming Axion-IA"]) });
    const r = await executerFileMajArticles(d);
    expect(r.resultats[0]?.statut).toBe("refuse-par-doctrine");
    expect(d.enregistrer).not.toHaveBeenCalled();
  });

  it("refus de la porte qualité : non enregistré, pas marqué fait", async () => {
    const d = deps({ enregistrer: vi.fn(async () => false) });
    const r = await executerFileMajArticles(d);
    expect(r.resultats[0]?.statut).toBe("non-enregistre");
    expect(d.marquerFait).not.toHaveBeenCalled();
  });

  it("erreur de réécriture : essai compté, rien n'est écrit", async () => {
    const d = deps({
      reecrire: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    const r = await executerFileMajArticles(d);
    expect(r.resultats[0]?.statut).toBe("erreur-reecriture");
    expect(d.noter).toHaveBeenCalledTimes(1);
    expect(d.enregistrer).not.toHaveBeenCalled();
  });

  it("rythme : traite jusqu'à N articles par passage", async () => {
    let n = 0;
    const d = deps({
      reserverQuota: async () => ++n,
      env: {
        MAJ_ARTICLES_ACTIVE: "true",
        CONTENT_PORTE_QUALITE: "true",
        MAJ_ARTICLES_PAR_JOUR: "2",
      },
      candidats: async () => [
        art("ai-act-impact-eti-france-2026"),
        art("formation-ia-tourcoing-top-10"),
        art("audit-conformite-ia-rgpd-gonesse"),
      ],
    });
    const r = await executerFileMajArticles(d);
    expect(d.reecrire).toHaveBeenCalledTimes(2);
    expect(r.resultats.length).toBe(2);
  });
});

describe("un porteur de coût par article", () => {
  beforeEach(() => {
    sim.etat.jobIds.length = 0;
    sim.etat.n = 0;
    sim.etat.html = `TITRE_SEO: ${TITRE}\nDESCRIPTION_SEO: ${DESCRIPTION}\n---HTML---\n${BON}`;
    sim.claude.mockClear();
    sim.porteur.mockClear();
  });

  it("un passage de deux articles : chaque réécriture part avec un jobId différent", async () => {
    // Branchement réel : seules les lectures et le quota sont simulés. C'est `reecrire` — donc
    // la fabrique de porteurs — qui est sous test.
    const io = dependancesFileMaj(new Date("2027-03-04T10:07:00.000Z"));
    const d: DependancesFileMaj = {
      ...io,
      env: {
        MAJ_ARTICLES_ACTIVE: "true",
        CONTENT_PORTE_QUALITE: "true",
        MAJ_ARTICLES_PAR_JOUR: "2",
      },
      candidats: async () => [
        art("ai-act-impact-eti-france-2026"),
        art("formation-ia-tourcoing-top-10"),
      ],
      coutAujourdhuiUsd: async () => 0,
      coutCampagneUsd: async () => 0,
      reserverQuota: async () => 1,
      noter: async () => {},
      questionsPrises: async () => new Map(),
      tracer: async () => {},
      enregistrer: async () => true,
      marquerFait: async () => {},
    };

    const r = await executerFileMajArticles(d);

    expect(r.resultats.map((x) => x.slug)).toEqual([
      "ai-act-impact-eti-france-2026",
      "formation-ia-tourcoing-top-10",
    ]);
    expect(sim.claude).toHaveBeenCalledTimes(2);
    // Le plafond d'un porteur est cumulé PAR `jobId` : un porteur partagé entre les articles
    // d'un même passage ferait refuser les suivants (« plafond_job »).
    expect(sim.porteur).toHaveBeenCalledTimes(2);
    expect(sim.etat.jobIds).toHaveLength(2);
    expect(new Set(sim.etat.jobIds).size).toBe(2);
  });
});

describe("amorçage : un premier passage dès la mise en ligne", () => {
  const amorcages = () =>
    h.ajouts.filter((a) => a.file === "maj-articles" && a.nom === "maj-articles-amorcage");

  beforeEach(() => {
    vi.stubEnv("MAJ_ARTICLES_ACTIVE", "true");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    h.ajouts.length = 0;
  });

  it("interrupteur éteint : aucun amorçage (le jobId du jour ne doit pas être consommé)", async () => {
    vi.stubEnv("MAJ_ARTICLES_ACTIVE", "false");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-03-04T06:05:00.000Z"));
    await bootRepeatableJobs();
    expect(amorcages()).toHaveLength(0);
    // Le cron, lui, reste posé : il sort tout seul quand la file est éteinte.
    expect(h.ajouts.filter((x) => x.nom === "maj-articles-quotidienne")).toHaveLength(1);
  });

  it("aucun job de campagne à part : l'amorçage traite la liste par défaut des 2 slugs", async () => {
    await bootRepeatableJobs();
    expect(h.ajouts.filter((a) => a.nom === "maj-articles-campagne")).toHaveLength(0);
    // L'amorçage ne force aucun slug : le passage prend la liste fermée (et les extras de l'env).
    const charge = amorcages()[0]?.donnees as { tick: string };
    expect(slugsForcesDe(charge)).toEqual([]);
    const candidats = vi.fn(async (_slugs?: ReadonlyArray<string>) => []);
    await executerFileMajArticles(deps({ candidats }));
    expect(candidats).toHaveBeenCalledWith([...SLUGS_MAJ_ARTICLES]);
    expect(SLUGS_MAJ_ARTICLES).toHaveLength(2);
  });

  it("ajoute le passage du jour sous un jobId daté, sans toucher au cron", async () => {
    // Instant figé à 23 h 41 UTC, tout près de la bascule de jour. La date attendue
    // est celle du jour UTC (`toISOString`), pas une date locale : c'est le contrat,
    // et il doit tenir quel que soit le fuseau de la machine.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-03-04T23:41:00.000Z"));

    await bootRepeatableJobs();

    const jourUtc = new Date().toISOString().slice(0, 10);
    const poses = amorcages();
    expect(poses.length).toBe(1);
    expect(poses[0]?.options).toMatchObject({
      jobId: `maj-articles-amorcage-${jourUtc}`,
      attempts: 1,
      removeOnComplete: { count: 50 },
      removeOnFail: { count: 100 },
    });
    // Un passage unique, pas un second cron : pas de `repeat`, sinon le jobId
    // cesserait de dédoublonner et l'amorçage se reposerait chaque jour.
    expect(poses[0]?.options?.["repeat"]).toBeUndefined();
    // Mêmes données que le cron : la charge ne porte qu'un horodatage.
    expect(poses[0]?.donnees).toEqual({ tick: "2027-03-04T23:41:00.000Z" });

    // Le cron de 10 h 07 reste posé, inchangé, à côté de l'amorçage.
    const crons = h.ajouts.filter(
      (a) => a.file === "maj-articles" && a.nom === "maj-articles-quotidienne",
    );
    expect(crons.length).toBe(1);
    // Le cron est posé avec SON rythme, pas seulement un jobId : tous les jours à 10 h 07,
    // heure de Paris. On épingle les deux valeurs, puis on vérifie qu'elles sont bien celles
    // transmises à la file.
    expect(PATTERN_MAJ_ARTICLES).toBe("7 10 * * *");
    expect(FUSEAU_SEO_PILOTAGE).toBe("Europe/Paris");
    expect(crons[0]?.options).toMatchObject({
      jobId: "maj-articles-quotidienne-cron",
      repeat: { pattern: PATTERN_MAJ_ARTICLES, tz: FUSEAU_SEO_PILOTAGE },
    });
    expect(crons[0]?.donnees).toEqual({ tick: "2027-03-04T23:41:00.000Z" });
  });

  it("deux démarrages le même jour donnent le même jobId — donc un seul passage", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-03-04T06:05:00.000Z"));
    await bootRepeatableJobs();
    vi.setSystemTime(new Date("2027-03-04T18:55:00.000Z"));
    await bootRepeatableJobs();

    const poses = amorcages();
    expect(poses.length).toBe(2);
    expect(poses.map((p) => p.options?.["jobId"])).toEqual([
      "maj-articles-amorcage-2027-03-04",
      "maj-articles-amorcage-2027-03-04",
    ]);
  });

  it("le lendemain, le jobId change : un amorçage par jour au plus", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-03-04T06:05:00.000Z"));
    await bootRepeatableJobs();
    vi.setSystemTime(new Date("2027-03-05T06:05:00.000Z"));
    await bootRepeatableJobs();

    expect(amorcages().map((p) => p.options?.["jobId"])).toEqual([
      "maj-articles-amorcage-2027-03-04",
      "maj-articles-amorcage-2027-03-05",
    ]);
  });
});

describe("refus consignés pour la liste « Refusés à valider »", () => {
  const sujet = () => art("ai-act-impact-eti-france-2026");

  it("contrôle de contenu : consigne avant, après et raison", async () => {
    const consignerRefus = vi.fn(async () => {});
    const r = await executerFileMajArticles(
      deps({ consignerRefus, reecrire: async () => sortie("<p>court</p>", 0.1) }),
    );
    expect(r.resultats[0]?.statut).toBe("refuse-par-controle");
    expect(consignerRefus).toHaveBeenCalledWith(
      expect.objectContaining({
        article: sujet(),
        html: "<p>court</p>",
        raison: expect.stringContaining("Contrôle de contenu"),
      }),
    );
  });

  it("doctrine : consigne le texte et les violations", async () => {
    const consignerRefus = vi.fn(async () => {});
    const r = await executerFileMajArticles(
      deps({ consignerRefus, controlerDoctrine: async () => ["promesse : garantie"] }),
    );
    expect(r.resultats[0]?.statut).toBe("refuse-par-doctrine");
    expect(consignerRefus).toHaveBeenCalledWith(
      expect.objectContaining({
        html: BON,
        raison: "Contrôle doctrine : promesse : garantie",
      }),
    );
  });

  it("porte qualité (écriture refusée) : consigne, sans marquer fait", async () => {
    const consignerRefus = vi.fn(async () => {});
    const marquerFait = vi.fn(async () => {});
    const r = await executerFileMajArticles(
      deps({ consignerRefus, marquerFait, enregistrer: async () => false }),
    );
    expect(r.resultats[0]?.statut).toBe("non-enregistre");
    expect(consignerRefus).toHaveBeenCalledWith(
      expect.objectContaining({ html: BON, raison: RAISON_NON_ENREGISTRE }),
    );
    expect(marquerFait).not.toHaveBeenCalled();
  });

  it("écriture refusée avec motif : le motif entre dans la trace et la raison, jamais le texte", async () => {
    const consignerRefus = vi.fn(async () => {});
    const tracer = vi.fn(async () => {});
    const r = await executerFileMajArticles(
      deps({
        consignerRefus,
        tracer,
        enregistrer: async () => ({
          ecrit: false,
          motif: "conformite:relecture-humaine:prix-hors-ssot",
        }),
      }),
    );
    expect(r.resultats[0]).toMatchObject({
      statut: "non-enregistre",
      etape: "porte-qualite",
      erreur: "conformite:relecture-humaine:prix-hors-ssot",
    });
    expect(tracer).toHaveBeenCalledWith(
      expect.objectContaining({ erreur: "conformite:relecture-humaine:prix-hors-ssot" }),
    );
    expect(consignerRefus).toHaveBeenCalledWith(
      expect.objectContaining({
        raison: `${RAISON_NON_ENREGISTRE} [conformite:relecture-humaine:prix-hors-ssot]`,
      }),
    );
  });

  it("succès : rien n'est consigné ; une panne de la liste ne change pas le résultat", async () => {
    const consignerRefus = vi.fn(async () => {});
    await executerFileMajArticles(deps({ consignerRefus }));
    expect(consignerRefus).not.toHaveBeenCalled();
    const r = await executerFileMajArticles(
      deps({
        controlerDoctrine: async () => ["x"],
        consignerRefus: async () => {
          throw new Error("table absente");
        },
      }),
    );
    expect(r.resultats[0]?.statut).toBe("refuse-par-doctrine");
  });
});

describe("trace par article (M7-10)", () => {
  it("erreur de la porte ou du fournisseur : nom ET code, jamais le message", async () => {
    class BlogClaudeRefusError extends Error {
      override name = "BlogClaudeRefusError";
      constructor(
        m: string,
        readonly code: string,
      ) {
        super(m);
      }
    }
    const r = await executerFileMajArticles(
      deps({
        reecrire: async () => {
          throw new BlogClaudeRefusError("clé sk-ant-SECRET refusée", "eteint");
        },
      }),
    );
    expect(r.resultats[0]?.erreur).toBe("BlogClaudeRefusError:eteint");
    expect(JSON.stringify(r)).not.toContain("SECRET");
    expect(nomErreur(Object.assign(new Error("x"), { code: "a b; SECRET" }))).toBe("Error");
  });

  it("réécriture en erreur : étape « redaction » et NOM de l'erreur, jamais le message", async () => {
    const tracer = vi.fn(async () => {});
    class ErreurApiTest extends Error {
      override name = "ErreurApiTest";
    }
    const r = await executerFileMajArticles(
      deps({
        tracer,
        reecrire: async () => {
          throw new ErreurApiTest("sk-ant-SECRET message brut");
        },
      }),
    );
    expect(r.resultats[0]).toMatchObject({
      statut: "erreur-reecriture",
      etape: "redaction",
      erreur: "ErreurApiTest",
    });
    expect(JSON.stringify(r)).not.toContain("SECRET");
    expect(tracer).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "ai-act-impact-eti-france-2026", etape: "redaction" }),
    );
    expect(JSON.stringify(tracer.mock.calls)).not.toContain("SECRET");
  });

  it("le nom d'erreur porte la sous-cause sûre (reponse_invalide:max_tokens)", () => {
    const e = Object.assign(new Error("x"), {
      name: "FactCheckClaudeError",
      code: "reponse_invalide",
      detail: "max_tokens",
    });
    expect(nomErreur(e)).toBe("FactCheckClaudeError:reponse_invalide:max_tokens");
    expect(nomErreur(Object.assign(e, { detail: "a b; SECRET" }))).toBe(
      "FactCheckClaudeError:reponse_invalide",
    );
  });

  it("un refus par contrôle garde les libellés des problèmes dans la trace, texte masqué", async () => {
    const tracer = vi.fn(async (_t: TraceMajArticle) => {});
    await executerFileMajArticles(
      deps({
        tracer,
        reecrire: async () => ({
          html: "<p>court</p>",
          metaTitre: "t",
          metaDescription: "d",
          coutUsd: 0.1,
        }),
      }),
    );
    const t = tracer.mock.calls[0]![0];
    expect(t.statut).toBe("refuse-par-controle");
    expect(t.problemes?.length).toBe(t.nbProblemes);
    expect(t.problemes?.every((p) => p.length <= 160)).toBe(true);
    expect(libellesPourTrace(["question « Texte privé ? » en double sk-ant-SECRET"])).toEqual([
      "question « … » en double [clé masquée]",
    ]);
  });

  it("une erreur sans nom exploitable donne un nom neutre", async () => {
    const r = await executerFileMajArticles(
      deps({
        reecrire: async () => {
          throw "chaîne brute sk-ant-SECRET";
        },
      }),
    );
    expect(r.resultats[0]?.erreur).toBe("ErreurInconnue");
  });

  it("étape atteinte selon l'issue : vérification, porte qualité, écriture", async () => {
    const t = async (over: Partial<DependancesFileMaj>) =>
      (await executerFileMajArticles(deps(over))).resultats[0]?.etape;
    expect(await t({ reecrire: async () => sortie("<p>court</p>", 0) })).toBe("verification");
    expect(await t({ controlerDoctrine: async () => ["x : y"] })).toBe("verification");
    expect(await t({ enregistrer: async () => false })).toBe("porte-qualite");
    expect(await t({})).toBe("ecriture");
  });

  it("une panne de la trace ne change pas le résultat", async () => {
    const r = await executerFileMajArticles(
      deps({
        tracer: async () => {
          throw new Error("redis down");
        },
      }),
    );
    expect(r.resultats[0]?.statut).toBe("mis-a-jour");
  });
});

describe("passage ciblé forcé (M7-10)", () => {
  it("traite les slugs forcés (même hors liste fermée), sans doublon, borné par MAJ_ARTICLES_PAR_JOUR", async () => {
    const candidats = vi.fn(async (slugs?: ReadonlyArray<string>) =>
      (slugs ?? []).map((s) => art(s)),
    );
    let n = 0;
    const r = await executerFileMajArticles(
      deps({
        slugsForces: ["hors-liste-a", "hors-liste-b", "hors-liste-a"],
        candidats,
        reserverQuota: async () => ++n,
      }),
    );
    expect(candidats).toHaveBeenCalledWith(["hors-liste-a", "hors-liste-b"]);
    // MAJ_ARTICLES_PAR_JOUR vaut 1 par défaut : un seul article malgré deux slugs forcés.
    expect(r.resultats.map((x) => x.slug)).toEqual(["hors-liste-a"]);
  });

  it("idempotent : un slug déjà fait n'est pas retraité ; plafond respecté", async () => {
    const d = deps({
      slugsForces: ["hors-liste-a"],
      candidats: async () => [art("hors-liste-a", { fait: true })],
    });
    expect((await executerFileMajArticles(d)).statut).toBe("rien-a-faire");
    expect(d.reecrire).not.toHaveBeenCalled();
    const p = deps({ slugsForces: ["hors-liste-a"], coutAujourdhuiUsd: async () => 60 });
    expect((await executerFileMajArticles(p)).statut).toBe("plafond");
    expect(p.reecrire).not.toHaveBeenCalled();
  });

  it("éteinte : le forçage n'allume rien", async () => {
    const d = deps({ env: {}, slugsForces: ["hors-liste-a"] });
    expect((await executerFileMajArticles(d)).statut).toBe("desactive");
    expect(d.reecrire).not.toHaveBeenCalled();
  });
});

describe("slugsForcesDe (charge du worker)", () => {
  it("charge absente ou mal formée : liste vide", () => {
    expect(slugsForcesDe(undefined)).toEqual([]);
    expect(slugsForcesDe({})).toEqual([]);
    expect(slugsForcesDe({ slugs: "x" } as unknown as { slugs: string[] })).toEqual([]);
  });

  it("garde les slugs valides, sans doublon ; écarte types, majuscules et chemins", () => {
    const brut = [1, "A", "../x", "ok", "ok"] as unknown as string[];
    expect(slugsForcesDe({ slugs: brut })).toEqual(["ok"]);
  });

  it("borne à 100 slugs", () => {
    const slugs = Array.from({ length: 150 }, (_, i) => `slug-${i}`);
    const r = slugsForcesDe({ slugs });
    expect(r).toHaveLength(100);
    expect(r[99]).toBe("slug-99");
  });
});

describe("traceur Redis par article", () => {
  it("écrit maj-articles:trace:<slug> pour 30 jours, sans message d'erreur", async () => {
    const set = vi.spyOn(redis, "set").mockResolvedValue("OK");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const io = dependancesFileMaj(new Date("2027-03-04T10:07:00.000Z"));
      await io.tracer?.({
        slug: "formation-ia-angers",
        statut: "erreur-reecriture",
        etape: "verification",
        erreur: "BlogClaudeRefusError:eteint",
      });
      expect(set).toHaveBeenCalledTimes(1);
      const [cle, valeur, mode, duree] = set.mock.calls[0] as unknown as [
        string,
        string,
        string,
        number,
      ];
      expect(cle).toBe("maj-articles:trace:formation-ia-angers");
      expect(mode).toBe("EX");
      expect(duree).toBe(2592000);
      const v = JSON.parse(valeur) as Record<string, unknown>;
      expect(v.slug).toBe("formation-ia-angers");
      expect(v.erreur).toBe("BlogClaudeRefusError:eteint");
      expect(valeur).not.toMatch(/message/i);
    } finally {
      set.mockRestore();
      log.mockRestore();
    }
  });
});
