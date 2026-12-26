/**
 * Défaut 531 : une mise en ligne pendant l'inspection. Le worker qui s'arrête doit le DIRE à la tâche
 * (`closing`), et la suite doit être posée une fois pour le worker suivant, même forme de job.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const crees: Array<{
  traiter: (j: unknown) => Promise<unknown>;
  options: Record<string, unknown>;
  closing?: Promise<void>;
}> = [];
vi.mock("bullmq", () => ({
  Worker: class {
    closing?: Promise<void>;
    traiter: (j: unknown) => Promise<unknown>;
    options: Record<string, unknown>;
    constructor(
      _nom: string,
      traiter: (j: unknown) => Promise<unknown>,
      options: Record<string, unknown>,
    ) {
      this.traiter = traiter;
      this.options = options;
      crees.push(this);
    }
    on() {}
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const hset = vi.fn(async (..._a: unknown[]) => 1);
vi.mock("@/lib/redis", () => ({ redis: { hset } }));
vi.mock("@/server/seo-pilotage/ingestion", () => ({}));
vi.mock("@/server/seo-pilotage/recalcul", () => ({}));
vi.mock("@/server/seo-pilotage/geo", () => ({}));
vi.mock("@/server/content-gen/seo/gsc-quota", () => ({
  alerterQuotaGsc: async () => {},
  avecTacheGsc: (_t: string, f: () => unknown) => f(),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/seo-pilotage/interrupteur", async (orig) => ({
  ...(await orig<typeof import("@/server/seo-pilotage/interrupteur")>()),
  lireModePilotage: async () => "observation",
}));
const add = vi.fn(async (..._a: unknown[]) => undefined);
vi.mock("@/server/queue/queues", () => ({ seoPilotageQueue: { add } }));
/** Fin d'une inspection qui n'est ni la fin de la liste ni l'arrêt du worker (défaut 2 de la relecture 536). */
let finInspection: string | null = null;
// 11 pages par ce job, 111 par tout le passage : c'est le total qui est dit à l'écran.
const BILAN = {
  inspectees: 11,
  pagesDuPassage: 111,
  ecrites: 1,
  inchangees: 0,
  echecs: 0,
  enrichisEchecs: 0,
};
vi.mock("@/server/seo-pilotage/inspection/tache", () => ({
  inspecterAvecEtat: async () => ({ etat: "ok" }),
  // Comme la vraie rotation : lit la demande d'arrêt, et s'arrête si elle est vraie.
  tacheInspection: async (d: { arretDemande?: () => boolean }) => ({
    ...BILAN,
    arret: d.arretDemande?.() ? "arret_worker" : (finInspection ?? "fini"),
  }),
}));

// Défaut 537 : comme les vraies tâches, chacune lit la demande d'arrêt (directement ou par sa pause).
const passe = (cle: string) => async (d: Record<string, unknown>) => {
  const arret = (d["arretDemande"] as (() => boolean) | undefined)?.() === true;
  return {
    issue: "fait",
    [cle]: 7,
    arret: arret ? "arret_worker" : (finInspection ?? "fini"),
    interrompu: arret,
  };
};
const parPause = (champ: string) => async (d: Record<string, unknown>) => {
  await (d[champ] as (ms: number) => Promise<void>)(1);
  return { issue: "fait", statuts: {}, plans: 1 };
};
vi.mock("@/server/seo-pilotage/coherence-plan", () => ({
  coherencePlanActif: () => true,
  tacheCoherencePlan: passe("controlees"),
}));
// La vraie rotation est jouée dans `arret-des-taches-longues.spec.ts` ; ici, ce que le worker en fait.
vi.mock("@/server/seo-pilotage/liens/rotation", () => ({
  passagesNecessaires: () => 1,
  passageLiens: async (d: Record<string, unknown>) => ({
    ...(await passe("traitees")(d)),
    illisibles: 0,
    curseurAvance: true,
    cycleBoucle: false,
    couverture: { plan: 7 },
    alerte: null,
    resume: { lues: 7, orphelines: 0, profondeurSup3: 0, versRedirection: 0, versErreur: 0 },
  }),
}));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/server/seo-pilotage/inspection/hors-liste", () => ({
  inspectionHorsListeActive: () => true,
  memoireEchecsRedis: () => ({}),
  tacheInspectionHorsListe: passe("inspectees"),
}));
vi.mock("@/server/seo-pilotage/inspection/quota", () => ({ magasinQuotaRedis: () => ({}) }));
vi.mock("@/server/seo-pilotage/inspection/echantillon-familles", () => ({
  inspectionFamillesActive: () => true,
  tacheEchantillonFamilles: passe("inspectees"),
}));
vi.mock("@/server/seo-pilotage/citabilite/tache", () => ({
  tacheCitabilite: parPause("attendre"),
}));
vi.mock("@/server/seo-pilotage/sondes", () => ({ tacheSondes: parPause("pause") }));
vi.mock("@/server/seo-pilotage/donnees-structurees", () => ({
  jsonldValidateurActif: () => true,
  tacheJsonldValidateur: parPause("pause"),
}));
vi.mock("@/server/seo-pilotage/empreintes", () => ({
  tacheCompteurEquipe: async () => ({ issue: "saute", motif: "eteint" }),
}));
vi.mock("@/server/seo-pilotage/images/tache", () => ({
  tacheControleImages: async () => ({ issue: "fait", pages: 1, images: 1, echecs: 0, alertes: 0 }),
}));
const plansImages = vi.fn(parPause("attendre"));
vi.mock("@/server/seo-pilotage/images/plans-images", () => ({
  tacheControlePlansImages: plansImages,
}));
const poids = vi.fn(parPause("attendre"));
vi.mock("@/server/seo-pilotage/images/poids", () => ({ tacheControlePoids: poids }));
vi.mock("@/server/seo-pilotage/apercus/tache", () => ({ tacheApercus: parPause("attendre") }));

const { ArretTache } = await import("@/server/seo-pilotage/arret");
const { startSeoPilotageWorker } = await import("../seo-pilotage-worker");
const { travauxDepuisPassages } = await import("@/server/seo-pilotage/derniers-passages");
const { passagesDepuisTravaux } = await import("@/server/seo-pilotage/ecran/aujourdhui-lecture");
const JOB = { data: { tache: "inspection", tick: "x" } };

describe("inspection et arrêt du worker", () => {
  beforeEach(() => {
    add.mockClear();
    process.env.CONTENT_PILOTAGE_SEO = "true";
    process.env.REDIS_URL = "redis://exemple:6379";
    process.env.DATABASE_URL = "postgresql://u:p@db:5432/x";
    startSeoPilotageWorker(undefined, undefined, { liensRotation: {} as never });
    delete crees[0]!.closing;
    finInspection = null;
  });

  const CONTROLES_GOOGLE = [
    ["inspection", 111],
    ["inspection-hors-liste", 7],
    ["echantillon-familles", 7],
  ] as const;
  const ligneEcran = async (tache: string) => {
    const garde = hset.mock.calls.filter((c) => c[0] === "seo:derniers-passages" && c[1] === tache);
    // La file garde un passage réussi plus ancien : il ne doit pas masquer l'interruption.
    const ancien = {
      name: tache,
      finishedOn: Date.now() - 3_600_000,
      returnvalue: { issue: "fait", tache },
    };
    const [passage] = passagesDepuisTravaux(
      [ancien, ...travauxDepuisPassages({ [tache]: garde.at(-1)![2] as string })],
      [],
    );
    return passage!.dernier!;
  };

  it.each(
    CONTROLES_GOOGLE.flatMap(([tache, pages]) =>
      ["erreurs_de_suite", "quota_google", "identifiants_absents"].map(
        (fin) => [tache, fin, pages] as const,
      ),
    ),
  )("%s arrêtée par « %s » : dite interrompue, gardée ainsi, sans suite", async (tache, fin, n) => {
    finInspection = fin;
    const issue = await crees[0]!.traiter({ data: { tache, tick: "x" } });
    expect(issue).toEqual({ issue: "fait", tache, interrompuApres: n });
    expect(add).not.toHaveBeenCalled();
    expect(await ligneEcran(tache)).toMatchObject({ issue: "fait", interrompuApres: n });
  });

  it.each(CONTROLES_GOOGLE)("%s : quota du jour utilisé, passage normal", async (tache) => {
    finInspection = "quota_jour";
    const issue = await crees[0]!.traiter({ data: { tache, tick: "x" } });
    expect(issue).toEqual({ issue: "fait", tache });
    expect(await ligneEcran(tache)).not.toHaveProperty("interrompuApres");
  });

  it("coupée par une mise en ligne, puis suite arrêtée par Google : reste interrompue ; puis réussie : faite", async () => {
    crees[0]!.closing = Promise.resolve();
    await crees[0]!.traiter(JOB);
    delete crees[0]!.closing;
    finInspection = "erreurs_de_suite";
    await crees[0]!.traiter(JOB);
    expect(await ligneEcran("inspection")).toHaveProperty("interrompuApres", 111);
    finInspection = null;
    await crees[0]!.traiter(JOB);
    expect(await ligneEcran("inspection")).not.toHaveProperty("interrompuApres");
  });

  it("worker en marche : passage complet, aucune suite posée", async () => {
    expect(await crees[0]!.traiter(JOB)).toEqual({ issue: "fait", tache: "inspection" });
    expect(add).not.toHaveBeenCalled();
  });

  it("worker qui s'arrête : une seule suite, différée, même forme de job, et pas d'échec", async () => {
    crees[0]!.closing = Promise.resolve();
    expect(await crees[0]!.traiter(JOB)).toEqual({
      issue: "fait",
      tache: "inspection",
      interrompuApres: 111,
    });
    expect(add).toHaveBeenCalledTimes(1);
    const [nom, charge, options] = add.mock.calls[0]!;
    expect(nom).toBe("inspection");
    expect(Object.keys(charge as object).sort()).toEqual(["tache", "tick"]);
    expect(options).toMatchObject({ delay: 60_000 });
  });

  it("file injoignable à l'arrêt : pas d'exception, et l'interruption est dite (défaut 1 de la 534)", async () => {
    crees[0]!.closing = Promise.resolve();
    add.mockRejectedValueOnce(new Error("Connection is closed."));
    expect(await crees[0]!.traiter(JOB)).toMatchObject({ issue: "fait", interrompuApres: 111 });
  });

  it("une suite supporte deux coupures brutales, comme la tâche planifiée ; 3 démarrages au plus", () => {
    expect(crees[0]!.options).toMatchObject({ maxStalledCount: 2, maxStartedAttempts: 3 });
  });

  const LONGUES = [
    ["coherence-plan", 7],
    ["liens", 7],
    ["inspection-hors-liste", 7],
    ["echantillon-familles", 7],
    // N'écrivent qu'à la fin : rien n'est gardé, elles repartent du début.
    ["citabilite", 0],
    ["sondes", 0],
    ["jsonld-validateur", 0],
    ["controle-images", 0],
  ] as const;

  it.each(LONGUES)("%s : coupée, elle rend la main et pose sa suite", async (tache, pages) => {
    crees[0]!.closing = Promise.resolve();
    const issue = await crees[0]!.traiter({ data: { tache, tick: "x" } });
    expect(issue).toEqual({ issue: "fait", tache, interrompuApres: pages });
    expect(add).toHaveBeenCalledTimes(1);
    expect(add.mock.calls[0]![0]).toBe(tache);
    expect(add.mock.calls[0]![1]).toMatchObject({ tache });
  });

  it.each(LONGUES)("%s : non coupée, aucune suite", async (tache) => {
    const issue = await crees[0]!.traiter({ data: { tache, tick: "x" } });
    expect(issue).toEqual({ issue: "fait", tache });
    expect(add).not.toHaveBeenCalled();
  });

  // L'arrêt tombe pendant UN contrôle précis : les suivants ne doivent pas être seuls à le voir.
  it.each([
    ["des plans d'images", plansImages],
    ["du poids des images", poids],
  ])("arrêt reçu pendant le contrôle %s : la tâche s'arrête là et pose sa suite", async (_n, c) => {
    c.mockRejectedValueOnce(new ArretTache());
    const issue = await crees[0]!.traiter({ data: { tache: "controle-images", tick: "x" } });
    expect(issue).toEqual({ issue: "fait", tache: "controle-images", interrompuApres: 0 });
    expect(add).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["des plans d'images", plansImages],
    ["du poids des images", poids],
  ])("panne pendant le contrôle %s : le reste continue, sans suite", async (_n, c) => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    c.mockRejectedValueOnce(new Error("panne"));
    const issue = await crees[0]!.traiter({ data: { tache: "controle-images", tick: "x" } });
    expect(issue).toEqual({ issue: "fait", tache: "controle-images" });
    expect(add).not.toHaveBeenCalled();
    erreur.mockRestore();
  });

  it("le dernier passage est gardé hors de la file, avec son issue", async () => {
    hset.mockClear();
    await crees[0]!.traiter({ data: { tache: "coherence-plan", tick: "x" } });
    const appel = hset.mock.calls.find((c) => c[0] === "seo:derniers-passages")!;
    expect(appel[1]).toBe("coherence-plan");
    expect(JSON.parse(appel[2] as string)).toMatchObject({ issue: "fait" });
  });

  it("Redis en panne au moment de noter le passage : la tâche reste réussie", async () => {
    hset.mockRejectedValueOnce(new Error("Connection is closed."));
    expect(await crees[0]!.traiter({ data: { tache: "coherence-plan", tick: "x" } })).toMatchObject(
      {
        issue: "fait",
      },
    );
  });
});
