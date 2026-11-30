/**
 * Tests : file de mise à jour ciblée d'articles publiés (aucun appel Claude, tout est injecté).
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  articlesAMettreAJour,
  executerFileMajArticles,
  intentionDe,
  majArticlesActive,
  majArticlesParJour,
  plafondMajUsd,
  problemesDeContenu,
  slugsMajArticles,
  MAX_ESSAIS_PAR_ARTICLE,
  SLUGS_MAJ_ARTICLES,
  type ArticleAMettreAJour,
  type DependancesFileMaj,
} from "../file-maj-articles";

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

import { bootRepeatableJobs } from "@/server/queue/queues";

const mots = (n: number, m = "mot") => Array.from({ length: n }, () => m).join(" ");
const para = (n: number) => `<p>${mots(n, "concret")}.</p>`;
const BON = `<p>${mots(50, "réponse")}.</p>
<h2>Comment cadrer le projet ?</h2>${para(55)}${para(60)}${para(65)}
<p>Sources : <a href="https://www.insee.fr/a">INSEE</a>, <a href="https://www.cnil.fr/b">CNIL</a>,
<a href="https://www.bpifrance.fr/c">Bpifrance</a>.</p>`;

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
    env: { MAJ_ARTICLES_ACTIVE: "true" },
    reserverQuota: async () => 1,
    coutAujourdhuiUsd: async () => 0,
    candidats: async () => [art("ai-act-impact-eti-france-2026")],
    noter: vi.fn(async () => {}),
    reecrire: vi.fn(async () => ({ html: BON, coutUsd: 0.5 })),
    controlerDoctrine: vi.fn(async () => []),
    enregistrer: vi.fn(async () => true),
    marquerFait: vi.fn(async () => {}),
    ...over,
  };
}

describe("liste fermée", () => {
  it("contient exactement les 8 slugs demandés", () => {
    expect([...SLUGS_MAJ_ARTICLES]).toEqual([
      "ai-act-impact-eti-france-2026",
      "3-quick-wins-ia-operationnels-2026",
      "audit-conformite-ai-act-france-2026",
      "formation-ia-tourcoing-top-10",
      "formation-ia-saint-etienne-guide-pratique",
      "formation-ia-houilles-pme",
      "formation-ia-angers",
      "audit-conformite-ia-rgpd-gonesse",
    ]);
  });
  it("MAJ_ARTICLES_SLUGS ajoute des slugs, sans doublon, bornée à 100", () => {
    expect(slugsMajArticles({}).length).toBe(8);
    const l = slugsMajArticles({ MAJ_ARTICLES_SLUGS: " x-1 ,ai-act-impact-eti-france-2026,,y-2" });
    expect(l).toContain("x-1");
    expect(l).toContain("y-2");
    expect(l.length).toBe(10);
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
  it("écarte les faits, les épuisés et les slugs hors liste, dans l'ordre de la liste", () => {
    const l = articlesAMettreAJour(
      [
        art("formation-ia-angers"),
        art("ai-act-impact-eti-france-2026"),
        art("formation-ia-houilles-pme", { fait: true }),
        art("formation-ia-tourcoing-top-10", { essais: MAX_ESSAIS_PAR_ARTICLE }),
        art("hors-liste"),
      ],
      SLUGS_MAJ_ARTICLES,
    );
    expect(l.map((a) => a.slug)).toEqual(["ai-act-impact-eti-france-2026", "formation-ia-angers"]);
  });
});

describe("intention de recherche", () => {
  it("garde l'intention enregistrée", () => {
    expect(intentionDe(art("x", { intention: "commercial_investigation" }))).toBe(
      "commercial_investigation",
    );
  });
  it("devine : ville → local, sinon informationnelle", () => {
    expect(intentionDe(art("formation-ia-angers", { titre: "Formation IA à Angers" }))).toBe(
      "local",
    );
    expect(intentionDe(art("audit-conformite-ai-act-france-2026", { titre: "Audit AI Act" }))).toBe(
      "informational",
    );
  });
});

describe("problemesDeContenu", () => {
  it("accepte un texte conforme", () => {
    expect(problemesDeContenu(BON, "informational")).toEqual([]);
  });
  it.each(["Qualiopi", "OPCO", "certification", "CPF", "financement public", "Grenoble"])(
    "rejette « %s »",
    (mot) => {
      const html = BON.replace("Sources :", `Nous avons la ${mot} pour vous. Sources :`);
      expect(problemesDeContenu(html, "informational").length).toBeGreaterThan(0);
    },
  );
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
  it("une FAQ n'est acceptée que si elle contient de vraies questions", () => {
    const faqVide = BON + `<h2>FAQ</h2><p>Voici des informations.</p>`;
    expect(problemesDeContenu(faqVide, "informational").join(" ")).toMatch(/FAQ/);
    const faqOk = BON + `<h2>FAQ</h2><h3>Combien de temps faut-il ?</h3><p>Réponse.</p>`;
    expect(problemesDeContenu(faqOk, "informational")).toEqual([]);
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
    expect(d.candidats).not.toHaveBeenCalled();
    expect(d.reserverQuota).toBeDefined();
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("liste épuisée : « rien à faire », aucun appel payant", async () => {
    const d = deps({ candidats: async () => [art("formation-ia-angers", { fait: true })] });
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

  it("quota atteint : aucun appel", async () => {
    const d = deps({ reserverQuota: async () => 2 });
    expect((await executerFileMajArticles(d)).statut).toBe("quota");
    expect(d.reecrire).not.toHaveBeenCalled();
  });

  it("réécrit, enregistre, marque fait, et note l'essai", async () => {
    const d = deps({ candidats: async () => [art("formation-ia-angers")] });
    const r = await executerFileMajArticles(d);
    expect(r.resultats[0]?.statut).toBe("mis-a-jour");
    expect(d.enregistrer).toHaveBeenCalledTimes(1);
    expect(d.marquerFait).toHaveBeenCalledTimes(1);
    expect(d.noter).toHaveBeenCalledWith({ articleId: "formation-ia-angers", coutUsd: 0.5 });
  });

  it("l'intention est déterminée AVANT l'appel et transmise à la réécriture", async () => {
    const d = deps({
      candidats: async () => [art("formation-ia-angers", { titre: "Formation IA Angers" })],
    });
    await executerFileMajArticles(d);
    expect(d.reecrire).toHaveBeenCalledWith(expect.objectContaining({ intention: "local" }));
  });

  it("texte avec « Qualiopi » : refusé, rien n'est écrit, l'ancien reste", async () => {
    const d = deps({
      reecrire: vi.fn(async () => ({
        html: BON.replace("Sources :", "Nous sommes Qualiopi. Sources :"),
        coutUsd: 0.5,
      })),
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
      env: { MAJ_ARTICLES_ACTIVE: "true", MAJ_ARTICLES_PAR_JOUR: "2" },
      candidats: async () => [
        art("ai-act-impact-eti-france-2026"),
        art("formation-ia-angers"),
        art("formation-ia-houilles-pme"),
      ],
    });
    const r = await executerFileMajArticles(d);
    expect(d.reecrire).toHaveBeenCalledTimes(2);
    expect(r.resultats.length).toBe(2);
  });
});

describe("amorçage : un premier passage dès la mise en ligne", () => {
  const amorcages = () =>
    h.ajouts.filter((a) => a.file === "maj-articles" && a.nom === "maj-articles-amorcage");

  afterEach(() => {
    vi.useRealTimers();
    h.ajouts.length = 0;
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
    expect(crons[0]?.options).toMatchObject({ jobId: "maj-articles-quotidienne-cron" });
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
