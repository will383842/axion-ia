import { beforeEach, describe, expect, it, vi } from "vitest";

// Toute touche à la base ou à Google est un échec du test quand le robot est éteint.
const accesBase = vi.fn();
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    accesBase();
    return {};
  },
}));
const tacheIngestion = vi.fn();
const tacheRattrapage = vi.fn();
const tachePurge = vi.fn();
vi.mock("@/server/seo-pilotage/ingestion", () => ({
  tacheIngestionGsc: tacheIngestion,
  tacheRattrapageGsc: tacheRattrapage,
  tachePurge,
}));
const tacheRobotsIa = vi.fn();
const tachePanelGeo = vi.fn();
vi.mock("@/server/seo-pilotage/geo", () => ({ tacheRobotsIa }));
const tacheRecalcul = vi.fn();
vi.mock("@/server/seo-pilotage/recalcul", () => ({ tacheRecalcul }));
const tacheInspection = vi.fn();
vi.mock("@/server/seo-pilotage/inspection/tache", () => ({ tacheInspection }));
const tacheOpportunites = vi.fn();
vi.mock("@/server/seo-pilotage/opportunites/tache", () => ({ tacheOpportunites }));
const tacheClarity = vi.fn();
vi.mock("@/server/seo-pilotage/clarity/tache", () => ({ tacheClarity }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
const lireMode = vi.fn(async () => "observation");
vi.mock("@/server/seo-pilotage/interrupteur", async (orig) => ({
  ...(await orig<typeof import("@/server/seo-pilotage/interrupteur")>()),
  lireModePilotage: lireMode,
}));
vi.mock("bullmq", () => ({ Worker: class {} }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

const { runSeoPilotageJob: lancer } = await import("../seo-pilotage-worker");
const runSeoPilotageJob = (j: never) =>
  lancer(j, tachePanelGeo as never, (async () => null) as never);
const job = (tache: unknown) => ({ data: { tache } }) as never;

describe("worker seo-pilotage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.CONTENT_PILOTAGE_SEO;
    process.env.DATABASE_URL = "postgresql://u:p@db:5432/x";
    tacheIngestion.mockResolvedValue({ tache: "ingestion-gsc", issue: "termine", motif: "ok" });
    tacheRattrapage.mockResolvedValue({ tache: "rattrapage-gsc", issue: "termine", motif: "ok" });
    tacheRobotsIa.mockResolvedValue({
      tache: "robots-ia",
      issue: "fait",
      lignes: 3,
      incomplets: 0,
    });
    tachePanelGeo.mockResolvedValue({
      tache: "panel-geo",
      issue: "fait",
      posees: 3,
      dejaFaites: 0,
      arret: null,
    });
    tacheRecalcul.mockResolvedValue({ issue: "fait", routesMisesAJour: 0, motsCles: 0 });
    tacheOpportunites.mockResolvedValue({
      issue: "fait",
      semaine: "2026-11-30",
      propositions: 2,
      signalements: 1,
      ecrites: 3,
    });
    tacheInspection.mockResolvedValue({
      inspectees: 0,
      ecrites: 0,
      inchangees: 0,
      echecs: 0,
      arret: "fini",
    });
    tachePurge.mockResolvedValue({
      semainesCumulees: 0,
      semainesEnAttente: 0,
      joursSupprimes: 0,
      semainesSupprimees: 0,
      requetesRetirees: 0,
    });
  });

  it("éteint (par défaut) : aucune lecture de base, aucun appel, aucune écriture", async () => {
    for (const t of [
      "ingestion-gsc",
      "rattrapage-gsc",
      "purge",
      "recalcul",
      "inspection",
      "robots-ia",
      "panel-geo",
      "bing-releve",
      "bing-releve-jour",
      "opportunites",
      "propositions",
      "mesure-effets",
      "citabilite",
      "meta-statiques",
      "liens",
      "ingestion-gsc-types",
      "apparences-gsc",
      "hote",
      "controle-images",
      "sources-site",
      "stats-exploration-gsc",
      "sondeur-robots",
      "alertes",
      "etalonnage-marque",
      "gsc-horaire",
      "echantillon-familles",
      "sources-trafic",
      "gsc-ia-generative",
      "emails-gsc",
      "clarity",
    ]) {
      expect(await runSeoPilotageJob(job(t))).toEqual({
        issue: "saute",
        motif: "interrupteur_eteint",
      });
    }
    for (const v of ["1", "TRUE", "yes"]) {
      process.env.CONTENT_PILOTAGE_SEO = v;
      expect(await runSeoPilotageJob(job("ingestion-gsc"))).toMatchObject({ issue: "saute" });
    }
    expect(accesBase).not.toHaveBeenCalled();
    expect(tacheIngestion).not.toHaveBeenCalled();
    expect(tacheRattrapage).not.toHaveBeenCalled();
    expect(tachePurge).not.toHaveBeenCalled();
    expect(tacheRecalcul).not.toHaveBeenCalled();
    expect(tacheInspection).not.toHaveBeenCalled();
    expect(tacheOpportunites).not.toHaveBeenCalled();
  });

  it("clarity : une mesure absente ou partielle s'écrit au journal, un relevé entier non", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    const journal = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fait = { issue: "fait", alertes: [], absentes: [], partielles: [] };
    tacheClarity.mockResolvedValueOnce(fait);
    expect(await runSeoPilotageJob(job("clarity"))).toEqual({ issue: "fait", tache: "clarity" });
    expect(journal).not.toHaveBeenCalled();
    tacheClarity.mockResolvedValueOnce({ ...fait, absentes: ["rage"], partielles: ["morts"] });
    await runSeoPilotageJob(job("clarity"));
    expect(journal.mock.calls.flat()).toEqual([
      "[seo-pilotage-worker] clarity mesure_absente : rage",
      "[seo-pilotage-worker] clarity mesure_partielle : morts",
    ]);
    journal.mockRestore();
  });

  it("build stub : saut, base non touchée", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await runSeoPilotageJob(job("purge"))).toEqual({ issue: "saute", motif: "stub" });
    expect(accesBase).not.toHaveBeenCalled();
    expect(tachePurge).not.toHaveBeenCalled();
  });

  it("table absente (P2021 ou P2022) : saut sans échec, pour chaque tâche", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    for (const code of ["P2021", "P2022"]) {
      const err = Object.assign(new Error("table absente"), { code });
      tacheIngestion.mockRejectedValueOnce(err);
      tacheRattrapage.mockRejectedValueOnce(err);
      tachePurge.mockRejectedValueOnce(err);
      tacheRecalcul.mockRejectedValueOnce(err);
      tacheInspection.mockRejectedValueOnce(err);
      tacheRobotsIa.mockRejectedValueOnce(err);
      tachePanelGeo.mockRejectedValueOnce(err);
      tacheOpportunites.mockRejectedValueOnce(err);
      for (const t of [
        "opportunites",
        "ingestion-gsc",
        "rattrapage-gsc",
        "purge",
        "recalcul",
        "inspection",
        "robots-ia",
        "panel-geo",
      ]) {
        expect(await runSeoPilotageJob(job(t))).toEqual({
          issue: "saute",
          motif: "tables_absentes",
        });
      }
    }
  });

  it("inspection : un quota Google atteint se journalise, dit le passage interrompu, sans échec", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    tacheInspection.mockResolvedValueOnce({
      inspectees: 3,
      pagesDuPassage: 3,
      ecrites: 1,
      inchangees: 2,
      echecs: 0,
      arret: "quota_google",
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await runSeoPilotageJob(job("inspection"))).toEqual({
      issue: "fait",
      tache: "inspection",
      interrompuApres: 3,
    });
    expect(warn.mock.calls.some((c) => String(c[0]).includes("quota_google"))).toBe(true);
    warn.mockRestore();
  });

  it("rattrapage par lot : rend « fait », un échec est journalisé en erreur", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    tacheRattrapage.mockResolvedValueOnce({
      tache: "rattrapage-gsc",
      issue: "lot",
      arret: "echec",
      jours: [
        { issue: "reussi", jour: "2026-11-23" },
        { issue: "echec", jour: "2026-11-22", code: "quota" },
      ],
    });
    expect(await runSeoPilotageJob(job("rattrapage-gsc"))).toEqual({
      issue: "fait",
      tache: "rattrapage-gsc",
    });
    expect(String(err.mock.calls[0]?.[0])).toContain("1 échec(s) (quota), arrêt echec");
    err.mockRestore();
    warn.mockRestore();
  });

  it("une autre erreur de base remonte (la tâche échoue et se voit)", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    tacheIngestion.mockRejectedValueOnce(Object.assign(new Error("autre"), { code: "P2002" }));
    await expect(runSeoPilotageJob(job("ingestion-gsc"))).rejects.toThrow("autre");
  });

  it("allumé : aiguille chaque tâche vers sa fonction", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    await runSeoPilotageJob(job("ingestion-gsc"));
    await runSeoPilotageJob(job("rattrapage-gsc"));
    await runSeoPilotageJob(job("purge"));
    expect(await runSeoPilotageJob(job("inspection"))).toEqual({
      issue: "fait",
      tache: "inspection",
    });
    expect(tacheInspection).toHaveBeenCalledTimes(1);
    expect(tacheIngestion).toHaveBeenCalledTimes(1);
    expect(tacheRattrapage).toHaveBeenCalledTimes(1);
    expect(tachePurge).toHaveBeenCalledTimes(1);
  });

  it("recalcul (P6a) : aiguillé quand allumé ; historique insuffisant = saut sans échec", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    expect(await runSeoPilotageJob(job("recalcul"))).toEqual({ issue: "fait", tache: "recalcul" });
    tacheRecalcul.mockResolvedValueOnce({ issue: "saute", motif: "historique_insuffisant" });
    expect(await runSeoPilotageJob(job("recalcul"))).toEqual({
      issue: "saute",
      motif: "historique_insuffisant",
    });
    expect(tacheRecalcul).toHaveBeenCalledTimes(2);
  });

  it("robots-ia : éteint, aucune lecture de base ni appel Cloudflare ; allumé, aiguillée ; indisponible : saute", async () => {
    expect(await runSeoPilotageJob(job("robots-ia"))).toEqual({
      issue: "saute",
      motif: "interrupteur_eteint",
    });
    expect(accesBase).not.toHaveBeenCalled();
    expect(tacheRobotsIa).not.toHaveBeenCalled();
    process.env.CONTENT_PILOTAGE_SEO = "true";
    expect(await runSeoPilotageJob(job("robots-ia"))).toEqual({
      issue: "fait",
      tache: "robots-ia",
    });
    tacheRobotsIa.mockResolvedValueOnce({
      tache: "robots-ia",
      issue: "saute",
      motif: "Cloudflare ne répond pas.",
      anormal: true,
    });
    expect(await runSeoPilotageJob(job("robots-ia"))).toEqual({
      issue: "saute",
      motif: "Cloudflare ne répond pas.",
    });
    for (const code of ["P2021", "P2022"]) {
      tacheRobotsIa.mockRejectedValueOnce(Object.assign(new Error("table"), { code }));
      expect(await runSeoPilotageJob(job("robots-ia"))).toEqual({
        issue: "saute",
        motif: "tables_absentes",
      });
    }
  });

  it("exploration : éteinte par défaut (même allumé le pilotage), saute sans appel réseau", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    delete process.env.EXPLORATION_MAISON_ENABLED;
    expect(await runSeoPilotageJob(job("exploration"))).toEqual({
      issue: "saute",
      motif: "exploration_eteinte",
    });
  });

  it("exploration-dossiers : éteinte par défaut, saute sans appel réseau", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    delete process.env.EXPLORATION_DOSSIERS_ENABLED;
    expect(await runSeoPilotageJob(job("exploration-dossiers"))).toEqual({
      issue: "saute",
      motif: "exploration_dossiers_eteinte",
    });
  });

  it("bing-releve : allumé sans réglage Bing ni clé, saute sans appel ni écriture", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    delete process.env.BING_RELEVE_ENABLED;
    delete process.env.BING_WMT_API_KEY;
    expect(await runSeoPilotageJob(job("bing-releve"))).toEqual({
      issue: "saute",
      motif: "bing_releve_eteint",
    });
    process.env.BING_RELEVE_ENABLED = "true";
    expect(await runSeoPilotageJob(job("bing-releve"))).toEqual({
      issue: "saute",
      motif: "clé Bing absente du worker",
    });
    delete process.env.BING_RELEVE_ENABLED;
  });

  it("bing-releve : l'étape volumes exige les deux interrupteurs, et son échec ne change pas l'issue du relevé", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    delete process.env.BING_RELEVE_ENABLED;
    process.env.BING_WMT_API_KEY = "cle-secrete-test";
    const volumes = vi.fn(async () => ({ issue: "fait" as const }));
    const lancerAvec = () =>
      lancer(
        job("bing-releve"),
        tachePanelGeo as never,
        (async () => null) as never,
        { volumesMotsCles: volumes } as never,
      );
    // Relevé éteint : l'étape ne tourne pas.
    expect(await lancerAvec()).toEqual({ issue: "saute", motif: "bing_releve_eteint" });
    expect(volumes).not.toHaveBeenCalled();
    // Relevé allumé : l'étape est appelée ; son exception ne change pas l'issue du relevé.
    process.env.BING_RELEVE_ENABLED = "true";
    const attendu = { issue: "saute", motif: "lecture Bing indisponible" };
    expect(await lancerAvec()).toEqual(attendu);
    expect(volumes).toHaveBeenCalledTimes(1);
    volumes.mockRejectedValueOnce(new Error("https://x/?apikey=cle-secrete-test"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await lancerAvec()).toEqual(attendu);
    expect(JSON.stringify(err.mock.calls)).not.toContain("cle-secrete-test");
    err.mockRestore();
    // Clé absente : l'étape n'est pas appelée.
    delete process.env.BING_WMT_API_KEY;
    volumes.mockClear();
    expect(await lancerAvec()).toEqual({ issue: "saute", motif: "clé Bing absente du worker" });
    expect(volumes).not.toHaveBeenCalled();
    delete process.env.BING_RELEVE_ENABLED;
  });

  it("panel-geo : éteint, rien ne part ; allumé, aiguillée ; une liste non validée saute", async () => {
    expect(await runSeoPilotageJob(job("panel-geo"))).toEqual({
      issue: "saute",
      motif: "interrupteur_eteint",
    });
    expect(tachePanelGeo).not.toHaveBeenCalled();
    process.env.CONTENT_PILOTAGE_SEO = "true";
    expect(await runSeoPilotageJob(job("panel-geo"))).toEqual({
      issue: "fait",
      tache: "panel-geo",
    });
    tachePanelGeo.mockResolvedValueOnce({
      tache: "panel-geo",
      issue: "saute",
      motif: "liste_non_validee",
      anormal: false,
    });
    expect(await runSeoPilotageJob(job("panel-geo"))).toEqual({
      issue: "saute",
      motif: "liste_non_validee",
    });
    // Sans tâche injectée, le panel saute sans rien appeler.
    expect(await lancer(job("panel-geo"))).toEqual({ issue: "saute", motif: "panel_non_branche" });
  });

  it("opportunites : allumé, aiguillée vers la tâche P7 ; historique incomplet = saut sans échec", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    expect(await runSeoPilotageJob(job("opportunites"))).toEqual({
      issue: "fait",
      tache: "opportunites",
    });
    tacheOpportunites.mockResolvedValueOnce({ issue: "saute", motif: "historique_incomplet" });
    expect(await runSeoPilotageJob(job("opportunites"))).toEqual({
      issue: "saute",
      motif: "historique_incomplet",
    });
    expect(tacheOpportunites).toHaveBeenCalledTimes(2);
  });

  it("propositions et mesure-effets : « non branché », saut journalisé, sans erreur ni accès base", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const t of ["propositions", "mesure-effets"]) {
      expect(await runSeoPilotageJob(job(t))).toEqual({ issue: "saute", motif: "non_branche" });
    }
    const lignes = [...log.mock.calls, ...warn.mock.calls].map((c) => String(c[0]));
    expect(lignes.some((l) => l.includes("propositions") && l.includes("non branché"))).toBe(true);
    expect(lignes.some((l) => l.includes("mesure-effets") && l.includes("non branché"))).toBe(true);
    expect(err).not.toHaveBeenCalled();
    expect(accesBase).not.toHaveBeenCalled();
    log.mockRestore();
    warn.mockRestore();
    err.mockRestore();
  });

  it("propositions et mesure-effets : un module injecté par un lot suivant est appelé", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    const propositions = vi.fn(async () => ({ issue: "fait" as const }));
    const mesureEffets = vi.fn(async () => ({ issue: "saute" as const, motif: "pas_de_mesure" }));
    const autres = { propositions, mesureEffets } as never;
    expect(await lancer(job("propositions"), undefined, undefined, autres)).toEqual({
      issue: "fait",
      tache: "propositions",
    });
    expect(await lancer(job("mesure-effets"), undefined, undefined, autres)).toEqual({
      issue: "saute",
      motif: "pas_de_mesure",
    });
    expect(propositions).toHaveBeenCalledTimes(1);
    expect(mesureEffets).toHaveBeenCalledTimes(1);
  });

  it("une tâche inconnue est journalisée et IGNORÉE, même allumé, sans rien lancer", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const t of ["tache-future", "", undefined, 42, "ingestion-gsc\nINJECTE"]) {
      expect(await runSeoPilotageJob(job(t))).toEqual({ issue: "ignoree" });
    }
    expect(warn).toHaveBeenCalledTimes(5);
    expect(warn.mock.calls.every((c) => String(c[0]).includes("tâche inconnue ignorée"))).toBe(
      true,
    );
    expect(warn.mock.calls.some((c) => String(c[0]).includes("\n" + "INJECTE"))).toBe(false);
    expect(accesBase).not.toHaveBeenCalled();
    expect(tacheIngestion).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("worker seo-pilotage — maillage par lots tournants (R9)", () => {
  function rotation(plan: string[]) {
    const st: { v: unknown } = { v: null };
    const lirePage = vi.fn(async (c: string) => ({
      statut: 200,
      liens: c === "/fr" ? ["/fr/a"] : [],
    }));
    return {
      st,
      lirePage,
      deps: {
        lirePlan: async () => plan,
        lirePage,
        stockage: {
          lire: async () => st.v,
          ecrire: async (e: unknown) => {
            st.v = e;
          },
        },
      },
    };
  }

  it("liensRotation injecté + interrupteurs allumés : passageLiens tourne et l'état est écrit", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    process.env.LIENS_PILOTAGE_ENABLED = "true";
    try {
      const x = rotation(["/fr", "/fr/a"]);
      const r = await lancer(job("liens"), tachePanelGeo as never, (async () => null) as never, {
        liensRotation: x.deps,
      });
      expect(r).toEqual({ issue: "fait", tache: "liens" });
      expect(x.lirePage).toHaveBeenCalledTimes(2);
      expect(x.st.v).not.toBeNull();
    } finally {
      delete process.env.CONTENT_PILOTAGE_SEO;
      delete process.env.LIENS_PILOTAGE_ENABLED;
    }
  });

  it("LIENS_PILOTAGE_ENABLED éteint : saute sans lire une page", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    try {
      const x = rotation(["/fr"]);
      const r = await lancer(job("liens"), tachePanelGeo as never, (async () => null) as never, {
        liensRotation: x.deps,
      });
      expect(r).toEqual({ issue: "saute", motif: "liens_eteint" });
      expect(x.lirePage).not.toHaveBeenCalled();
    } finally {
      delete process.env.CONTENT_PILOTAGE_SEO;
    }
  });

  it("liensRotation absent : « non branché »", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    process.env.LIENS_PILOTAGE_ENABLED = "true";
    try {
      const r = await lancer(job("liens"), tachePanelGeo as never, (async () => null) as never, {});
      expect(r).toEqual({ issue: "saute", motif: "non_branche" });
    } finally {
      delete process.env.CONTENT_PILOTAGE_SEO;
      delete process.env.LIENS_PILOTAGE_ENABLED;
    }
  });
});

describe("worker seo-pilotage — compteur équipe (R22) indépendant du contrôle des images", () => {
  const tacheControleImages = vi.fn();
  const tacheCompteurEquipe = vi.fn();
  beforeEach(() => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    tacheControleImages.mockReset();
    tacheCompteurEquipe.mockReset();
    tacheCompteurEquipe.mockResolvedValue({ issue: "saute", motif: "desactive" });
    vi.doMock("@/server/seo-pilotage/images/tache", () => ({ tacheControleImages }));
    vi.doMock("@/server/seo-pilotage/images/plans-images", () => ({
      tacheControlePlansImages: vi.fn(async () => ({ issue: "saute", motif: "x" })),
    }));
    vi.doMock("@/server/seo-pilotage/empreintes", () => ({ tacheCompteurEquipe }));
  });

  it("contrôle des images éteint (saute) : le compteur est quand même appelé", async () => {
    tacheControleImages.mockResolvedValue({ issue: "saute", motif: "desactive" });
    vi.spyOn(console, "log").mockImplementation(() => {});
    const r = await runSeoPilotageJob(job("controle-images"));
    expect(r).toEqual({ issue: "saute", motif: "desactive" });
    expect(tacheCompteurEquipe).toHaveBeenCalledTimes(1);
  });

  it("contrôle des images en échec : le compteur a déjà tourné", async () => {
    tacheControleImages.mockRejectedValue(new Error("panne"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await runSeoPilotageJob(job("controle-images")).catch(() => {});
    expect(tacheCompteurEquipe).toHaveBeenCalledTimes(1);
  });

  it("compteur en échec : le contrôle des images tourne quand même", async () => {
    tacheCompteurEquipe.mockRejectedValue(new Error("panne"));
    tacheControleImages.mockResolvedValue({ issue: "saute", motif: "desactive" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    await runSeoPilotageJob(job("controle-images"));
    expect(tacheControleImages).toHaveBeenCalledTimes(1);
  });
});
