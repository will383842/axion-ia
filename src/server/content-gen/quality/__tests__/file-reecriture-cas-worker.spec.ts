// @vitest-environment node
/**
 * File de réécriture des articles « cas » (relecture PR #2630) — le worker, sa
 * cadence et son démarrage, dans un seul fichier.
 *
 * Trois volets, chacun avec ses mutations qui font rougir :
 *
 * 1. La TÂCHE quotidienne (`runReecritureCasJob`) : éteinte par défaut, éteinte
 *    aussi quand la variable est TOTALEMENT ABSENTE, seule la valeur exacte
 *    « true » allume, et un passage allumé appelle le point d'entrée de la file
 *    UNE fois, SANS argument — le `tick` du job ne devient jamais la date de la
 *    réécriture. Un lanceur qui rejette fait REJETER la tâche : l'échec remonte
 *    (donc à Sentry par l'écouteur `failed`), il n'est pas converti en statut
 *    rassurant. Éteinte, ni Prisma ni Redis ne sont chargés.
 * 2. La CADENCE (`bootRepeatableJobs()`) : le répétable est posé TOUJOURS, même
 *    drapeau éteint. Ce test épingle le nom de la tâche posée
 *    (« reecriture-quotidienne »), les trois valeurs qui décident du
 *    déclenchement — pattern « 37 9 * * * », fuseau « Europe/Paris », jobId
 *    « cas-reecriture-quotidienne-cron » — la charge (un `tick` ISO canonique,
 *    jamais une date d'article), `attempts: 1` sur la file, et la purge
 *    exhaustive qui remet la cadence à jour : TOUTES les clés rendues par
 *    `getRepeatableJobs()`, sans filtre sur le nom (l'une des entrées périmées
 *    est une tâche renommée). Mutations qui font rougir : changer la minute ou
 *    l'heure du pattern ; retirer `tz` (la cadence glisserait de deux heures
 *    entre l'été et l'hiver) ; changer le jobId (deux répétables, donc deux
 *    passages par jour) ; purger en filtrant sur le nom du job ; retirer
 *    `bootRepeatableJobs` → plus aucun job planifié.
 * 3. Le DÉMARRAGE du process worker : `startFileReecritureCasWorker()` construit
 *    un Worker sur `cas-reecriture`, avec `runReecritureCasJob` comme processeur,
 *    une concurrence de 1, un `lockDuration` de 5 minutes (une réécriture appelle
 *    un modèle et dépasse le lock par défaut) et un historique borné
 *    (`removeOnComplete` 50, `removeOnFail` 100) ; deux appels ne créent qu'une
 *    instance (le module mémorise la sienne) ; sans `REDIS_URL`, le démarrage
 *    échoue explicitement au lieu de rester muet ; un job en échec remonte à
 *    Sentry ; le point d'entrée `queue/worker.ts` appelle bien le démarrage. Pas
 *    d'arrêt dédié : `worker.ts` garde le Worker dans sa liste et le ferme au
 *    shutdown du process (`w.close()` sur SIGTERM/SIGINT).
 *
 * Un seul `vi.mock` par module pour tout le fichier : `bullmq` porte les deux
 * doubles (`Queue` pour la cadence, `Worker` pour le démarrage), l'état partagé
 * est hoisté (`vi.hoisted`) au-dessus des fabriques.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

interface WorkerEspion {
  nom: string;
  processeur: unknown;
  options: unknown;
  ecouteurs: Map<string, (...args: unknown[]) => void>;
}

/** Point d'entrée réel de la file : jamais chargé ici (base, Redis, Claude). */
const m = vi.hoisted(() => ({ lancer: vi.fn() }));

/** Double de `Queue` : ce qui est posé (ajouts), purgé (retraits) et construit (options). */
const d = vi.hoisted(() => ({
  ajouts: [] as Array<{ file: string; nom: string; data: unknown; opts: Record<string, unknown> }>,
  retraits: [] as Array<{ file: string; cle: string }>,
  instances: [] as Array<{ file: string; options: Record<string, unknown> | undefined }>,
  // DEUX entrées périmées, parce qu'une cadence peut périmer de deux façons :
  // l'ancien pattern (minute/heure changées, même jobId — donc même `name`) et
  // l'ancien jobId (tâche RENOMMÉE, cadence déjà à jour — donc `name` différent
  // de celui du job actuel). Les deux doivent tomber.
  //
  // Les deux noms sont délibérément DIFFÉRENTS : c'est ce qui donne du mordant à
  // la purge exhaustive. Une boucle qui ne retirerait que les entrées portant le
  // nom du job actuel (« reecriture-quotidienne ») laisserait `ancien-jobid-cas`
  // dans Redis — et la file repasserait DEUX fois par jour, en silence.
  anciens: [
    { key: "ancien-pattern-cas", name: "reecriture-quotidienne", pattern: "37 8 * * *" },
    { key: "ancien-jobid-cas", name: "reecriture-cas-quotidienne", pattern: "37 9 * * *" },
  ],
}));

/** Double de `Worker` (démarrage) et espion Sentry. */
const w = vi.hoisted(() => ({
  workers: [] as WorkerEspion[],
  capture: vi.fn(),
}));

vi.mock("bullmq", () => {
  class Queue {
    // Les options du constructeur sont CONSERVÉES : c'est par elles que se
    // vérifie `attempts: 1` sur la file (un passage raté ne se rejoue pas).
    constructor(
      private readonly nom: string,
      options?: Record<string, unknown>,
    ) {
      d.instances.push({ file: nom, options });
    }
    async add(nom: string, data: unknown, opts: Record<string, unknown>) {
      d.ajouts.push({ file: this.nom, nom, data, opts });
    }
    async getRepeatableJobs() {
      return this.nom === "cas-reecriture" ? d.anciens : [];
    }
    async removeRepeatableByKey(cle: string) {
      d.retraits.push({ file: this.nom, cle });
    }
    async removeRepeatable() {
      return true;
    }
    async upsertJobScheduler() {}
    async getJobSchedulers() {
      return [];
    }
    async removeJobScheduler() {}
  }

  class Worker {
    constructor(nom: string, processeur: unknown, options: unknown) {
      w.workers.push({ nom, processeur, options, ecouteurs: new Map() });
    }
    on(evenement: string, ecouteur: (...args: unknown[]) => void) {
      w.workers.at(-1)!.ecouteurs.set(evenement, ecouteur);
      return this;
    }
  }

  return { Queue, Worker };
});

// La file réelle (base, Redis, Claude) n'est jamais chargée dans ces tests.
// Le double EST le `vi.fn` : il enregistre les arguments exactement comme le
// worker les passe, sans en inventer. C'est indispensable pour que l'assertion
// « sans argument » du volet allumé veuille dire quelque chose : une enveloppe
// `(maintenant?: Date) => m.lancer(maintenant)` appellerait toujours `m.lancer`
// avec UN argument (`undefined`) et l'assertion passerait quoi qu'il arrive.
vi.mock("../file-reecriture-cas-io", () => ({
  lancerFileReecritureCas: m.lancer,
}));

// `@/lib/prisma` est chargé par la chaîne d'imports de `@/server/queue/queues`
// (outbox-service, verdict-envoi) : depuis la fusion des trois fichiers de tests
// dans celui-ci, la fabrique ne peut plus lever DÈS L'IMPORT — vérifié, cela fait
// échouer la collecte du fichier entier. C'est l'ACCÈS à `prisma` qui lève :
// éteinte, la réécriture des cas ne doit toucher ni Prisma ni Redis.
vi.mock("@/lib/prisma", () => ({
  get prisma(): never {
    throw new Error("Prisma ne doit pas être chargé quand la réécriture des cas est éteinte");
  },
}));

vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({}),
  isBullmqDisabled: () => false,
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: w.capture }));

import { bootRepeatableJobs, PATTERN_REECRITURE_CAS } from "@/server/queue/queues";
import { runReecritureCasJob } from "../file-reecriture-cas-worker";

afterEach(() => vi.unstubAllEnvs());

describe("worker quotidien de la file de réécriture des cas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.lancer.mockResolvedValue({ statut: "rien-a-faire", resultats: [], coutUsd: 0 });
  });

  it("éteint par défaut : sort sans appeler le point d'entrée de la file", async () => {
    vi.stubEnv("CAS_REECRITURE_ACTIVE", "");
    expect(await runReecritureCasJob({ data: {} })).toEqual({
      statut: "desactive",
      resultats: [],
      coutUsd: 0,
    });
    expect(m.lancer).not.toHaveBeenCalled();
  });

  it("variable totalement ABSENTE : éteint aussi, aucun appel au lanceur", async () => {
    // Pas « vide » : la variable n'existe pas dans l'environnement. `stubEnv`
    // avec `undefined` la SUPPRIME (et `unstubAllEnvs` la restaure), ce qui rend
    // le test vrai même si l'environnement ambiant portait un « true ».
    vi.stubEnv("CAS_REECRITURE_ACTIVE", undefined);
    expect(process.env.CAS_REECRITURE_ACTIVE).toBeUndefined();

    expect(await runReecritureCasJob({ data: {} })).toEqual({
      statut: "desactive",
      resultats: [],
      coutUsd: 0,
    });
    // Aucun accès base, Redis ou Claude : le lanceur n'est même pas appelé.
    expect(m.lancer).not.toHaveBeenCalled();
  });

  it("seule la valeur exacte « true » allume", async () => {
    for (const v of ["1", "TRUE", "True", "true ", " true"]) {
      vi.stubEnv("CAS_REECRITURE_ACTIVE", v);
      expect(await runReecritureCasJob({ data: {} })).toEqual({
        statut: "desactive",
        resultats: [],
        coutUsd: 0,
      });
    }
    expect(m.lancer).not.toHaveBeenCalled();
  });

  it("allumé : appelle le point d'entrée UNE fois, sans argument", async () => {
    vi.stubEnv("CAS_REECRITURE_ACTIVE", "true");
    m.lancer.mockResolvedValue({
      statut: "termine",
      resultats: [{ statut: "reecrit", slug: "cas-a1", coutUsd: 0.2 }],
      coutUsd: 0.2,
    });

    expect(await runReecritureCasJob({ data: { tick: "2026-11-29T09:37:00.000Z" } })).toEqual({
      statut: "termine",
      resultats: [{ statut: "reecrit", slug: "cas-a1", coutUsd: 0.2 }],
      coutUsd: 0.2,
    });
    expect(m.lancer).toHaveBeenCalledOnce();
    // ZÉRO argument, pas « un argument indéfini » : le `tick` de la file n'est
    // PAS la date de la réécriture. C'est le module pur qui décide de
    // « maintenant » (défaut `new Date()`), et lui seul ; un job rejoué avec un
    // vieux `tick` antidaterait la réécriture et fausserait le quota du jour.
    // Mutation qui fait rougir : `lancerFileReecritureCas(new Date(job.data.tick))`.
    // `toHaveBeenCalledWith()` sans argument exige zéro argument : un appel à
    // `m.lancer(undefined)` (ce que produirait une enveloppe) rougirait aussi.
    expect(m.lancer).toHaveBeenCalledWith();
  });

  it("le lanceur rejette : l'erreur REMONTE, aucun statut de secours inventé", async () => {
    vi.stubEnv("CAS_REECRITURE_ACTIVE", "true");
    m.lancer.mockRejectedValue(new Error("file injoignable"));

    // Le worker ne rattrape PAS : un échec de la file doit être un job en échec
    // (donc remonté par l'écouteur `failed` vers Sentry), jamais un
    // « desactive »/« rien-a-faire » qui ferait croire à une nuit tranquille.
    await expect(runReecritureCasJob({ data: {} })).rejects.toThrow("file injoignable");
    expect(m.lancer).toHaveBeenCalledOnce();
  });
});

describe("programmation quotidienne de la réécriture des cas", () => {
  beforeEach(() => {
    d.ajouts.length = 0;
    d.retraits.length = 0;
    // Drapeau ÉTEINT, forcé : la planification ne doit PAS en dépendre, et le
    // test ne doit pas dépendre de l'environnement ambiant. L'`afterEach`
    // global du fichier restaure l'environnement (`vi.unstubAllEnvs`).
    vi.stubEnv("CAS_REECRITURE_ACTIVE", "false");
  });

  it("9 h 37 à Paris : pattern, fuseau et jobId, après purge des répétables existants", async () => {
    await bootRepeatableJobs();

    expect(process.env.CAS_REECRITURE_ACTIVE).toBe("false");
    expect(PATTERN_REECRITURE_CAS).toBe("37 9 * * *");

    const ajouts = d.ajouts.filter((a) => a.file === "cas-reecriture");
    expect(ajouts).toHaveLength(1);
    // Le NOM de la tâche compte : c'est par lui que la purge distingue le job
    // actuel d'une entrée périmée renommée.
    expect(ajouts[0]!.nom).toBe("reecriture-quotidienne");
    expect(ajouts[0]!.opts["repeat"]).toEqual({ pattern: "37 9 * * *", tz: "Europe/Paris" });
    expect(ajouts[0]!.opts["jobId"]).toBe("cas-reecriture-quotidienne-cron");

    // La charge ne porte qu'un horodatage ISO canonique : relu par `new Date`,
    // il redonne EXACTEMENT la même chaîne. Un tick non-ISO, sans millisecondes
    // ou invalide rougirait ici — et deviendrait un `NaN` silencieux au rejeu.
    const tick = (ajouts[0]!.data as { tick?: unknown }).tick;
    expect(typeof tick).toBe("string");
    expect(new Date(tick as string).toISOString()).toBe(tick);

    // `attempts: 1` sur la file : un passage raté n'est PAS rejoué par BullMQ
    // (le quota « une par jour » vit dans le module pur ; le lendemain suffit, et
    // un rejeu tardif paierait un second appel de modèle le même jour).
    const file = d.instances.find((i) => i.file === "cas-reecriture");
    expect(file?.options?.["defaultJobOptions"]).toMatchObject({ attempts: 1 });
  });

  it("purge TOUTES les entrées périmées, ancien pattern comme ancien jobId", async () => {
    await bootRepeatableJobs();

    // Les deux entrées périmées ne portent PAS le même nom : la seconde est une
    // tâche renommée. C'est la garde du test — si les deux noms se confondaient
    // avec celui du job actuel, une purge filtrée par nom passerait aussi.
    const nomCourant = d.ajouts.find((a) => a.file === "cas-reecriture")!.nom;
    expect(d.anciens.some((a) => a.name !== nomCourant)).toBe(true);

    const retraits = d.retraits.filter((r) => r.file === "cas-reecriture");
    expect(retraits).toHaveLength(d.anciens.length);
    // TOUTES les clés rendues par `getRepeatableJobs()`, une par une, quel que
    // soit leur nom : c'est la seule purge qui garantit qu'aucun ancien
    // répétable ne survivra dans Redis pour déclencher un second passage.
    expect(retraits.map((r) => r.cle).sort()).toEqual(d.anciens.map((a) => a.key).sort());
  });
});

describe("démarrage du worker de réécriture des cas", () => {
  beforeEach(() => {
    w.workers.length = 0;
    w.capture.mockReset();
    vi.resetModules();
    vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const charger = () => import("../file-reecriture-cas-worker");

  it("construit un Worker sur `cas-reecriture`, concurrence 1, avec son processeur", async () => {
    const { CAS_REECRITURE_QUEUE_NAME, runReecritureCasJob, startFileReecritureCasWorker } =
      await charger();

    const worker = startFileReecritureCasWorker();

    expect(CAS_REECRITURE_QUEUE_NAME).toBe("cas-reecriture");
    expect(w.workers).toHaveLength(1);
    expect(w.workers[0]!.nom).toBe("cas-reecriture");
    expect(w.workers[0]!.processeur).toBe(runReecritureCasJob);
    expect(w.workers[0]!.options).toMatchObject({
      connection: { url: "redis://localhost:6379" },
      concurrency: 1,
    });
    // Le 3e argument du Worker, valeur par valeur. `lockDuration` : une
    // réécriture appelle un modèle et dépasse le lock par défaut (30 s) — le job
    // serait repris par un autre worker pendant qu'il tourne encore, donc payé
    // deux fois. Les deux `removeOn*` bornent l'historique Redis.
    const options = w.workers[0]!.options as Record<string, unknown>;
    expect(options["lockDuration"]).toBe(300_000);
    expect(options["removeOnComplete"]).toEqual({ count: 50 });
    expect(options["removeOnFail"]).toEqual({ count: 100 });
    expect(worker).toBeDefined();
  });

  it("deux appels ne démarrent qu'un seul worker (instance mémorisée)", async () => {
    const { startFileReecritureCasWorker } = await charger();

    const premier = startFileReecritureCasWorker();
    const second = startFileReecritureCasWorker();

    expect(second).toBe(premier);
    expect(w.workers).toHaveLength(1);
  });

  it("sans REDIS_URL : refus explicite, aucun worker silencieux", async () => {
    vi.stubEnv("REDIS_URL", "");
    const { startFileReecritureCasWorker } = await charger();

    expect(() => startFileReecritureCasWorker()).toThrow(/REDIS_URL not set/);
    expect(w.workers).toHaveLength(0);
  });

  it("un job en échec est remonté à Sentry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { startFileReecritureCasWorker } = await charger();
    startFileReecritureCasWorker();

    const ecouteur = w.workers[0]!.ecouteurs.get("failed");
    expect(ecouteur).toBeTypeOf("function");
    const job = { id: "job-1" };
    const erreur = new Error("boum");
    ecouteur!(job, erreur);

    expect(w.capture).toHaveBeenCalledWith("file-reecriture-cas", "cas-reecriture", job, erreur);
  });
});

describe("enregistrement au démarrage du process worker", () => {
  it("`queue/worker.ts` importe et appelle startFileReecritureCasWorker()", () => {
    const source = readFileSync(join(process.cwd(), "src/server/queue/worker.ts"), "utf8");

    expect(source).toContain(
      'import { startFileReecritureCasWorker } from "@/server/content-gen/quality/file-reecriture-cas-worker";',
    );
    expect(source).toContain("startFileReecritureCasWorker(),");
  });
});
