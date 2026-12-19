import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLE_REDEMARRAGES,
  CLE_TRACE,
  MAX_REDEMARRAGES,
  assainirNomErreur,
  configurerRapport,
  demarrerTraceMemoire,
  diagnostiquerRedemarrage,
  lireTraceAffichage,
  mesureVersHash,
  traceActive,
  type Mesure,
  type RedisTrace,
} from "../trace-memoire";

const SECRET = ["factice", "pour", "le", "test"].join("_");
let dossier = "";
let ancienTmp: string | undefined;

function doublureRedis(init: { trace?: Record<string, string> } = {}) {
  const hash: Record<string, string> = { ...(init.trace ?? {}) };
  let liste: string[] = [];
  const appels: unknown[][] = [];
  const r: RedisTrace & {
    hash: Record<string, string>;
    liste: () => string[];
    appels: unknown[][];
  } = {
    hash,
    liste: () => liste,
    appels,
    async hset(c, v) {
      appels.push(["hset", c, v]);
      Object.assign(hash, v);
    },
    async hgetall() {
      return Object.keys(hash).length ? { ...hash } : null;
    },
    async expire(c, s) {
      appels.push(["expire", c, s]);
    },
    async del(c) {
      appels.push(["del", c]);
      for (const k of Object.keys(hash)) delete hash[k];
    },
    async lpush(c, ...v) {
      appels.push(["lpush", c, ...v]);
      liste = [...v.reverse(), ...liste];
    },
    async ltrim(c, d, f) {
      appels.push(["ltrim", c, d, f]);
      liste = liste.slice(d, f + 1);
    },
    async lrange(_c, d, f) {
      return liste.slice(d, f + 1);
    },
  };
  return r;
}

const mesure = (p: Partial<Mesure> = {}): Mesure => ({
  t: new Date(Date.now() - 30_000).toISOString(),
  rss: 300e6,
  heapUsed: 100e6,
  heapTotal: 150e6,
  external: 10e6,
  heapLimit: 2000e6,
  cgCourant: 300e6,
  cgMax: 1073741824,
  files: ["emails"],
  ...p,
});

beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "trace-test-"));
  ancienTmp = process.env["TMPDIR"];
  process.env["TMPDIR"] = dossier;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  if (ancienTmp === undefined) delete process.env["TMPDIR"];
  else process.env["TMPDIR"] = ancienTmp;
  rmSync(dossier, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.useRealTimers();
  delete process.env["FAUX_SECRET_TRACE"];
});

const ecrire = (nom: string, contenu: unknown) =>
  writeFileSync(
    join(dossier, nom),
    typeof contenu === "string" ? contenu : JSON.stringify(contenu),
  );

describe("verdict au démarrage", () => {
  it("premier démarrage : aucune trace", async () => {
    const e = await diagnostiquerRedemarrage(doublureRedis());
    expect(e?.verdict).toBe("premier démarrage");
  });

  it("sortie avec code N", async () => {
    ecrire("axion-worker-sortie.json", { code: 3, erreur: null, signal: null, heure: "x" });
    expect((await diagnostiquerRedemarrage(doublureRedis()))?.verdict).toBe("sortie avec code 3");
  });

  it("erreur non gérée (nom)", async () => {
    ecrire("axion-worker-sortie.json", { code: null, erreur: "TypeError", heure: "x" });
    expect((await diagnostiquerRedemarrage(doublureRedis()))?.verdict).toBe(
      "erreur non gérée (TypeError)",
    );
  });

  it("tas V8 plein : rapport fatal", async () => {
    ecrire(
      "axion-worker-rapport.json",
      '{"header":{"event":"Allocation failed - JavaScript heap out of memory","trigger":"FatalError"}}',
    );
    expect((await diagnostiquerRedemarrage(doublureRedis()))?.verdict).toBe("tas V8 plein");
  });

  it("arrêt demandé (SIGTERM) : fichier ou marqueur Redis", async () => {
    ecrire("axion-worker-sortie.json", { code: 0, erreur: null, signal: "SIGTERM", heure: "x" });
    expect((await diagnostiquerRedemarrage(doublureRedis()))?.verdict).toBe(
      "arrêt demandé (SIGTERM)",
    );
    const r = doublureRedis({ trace: { ...mesureVersHash(mesure()), arret: "SIGTERM" } });
    expect((await diagnostiquerRedemarrage(r))?.verdict).toBe("arrêt demandé (SIGTERM)");
  });

  it("tué sans trace : mémoire proche de la limite / basse", async () => {
    const haute = doublureRedis({ trace: mesureVersHash(mesure({ cgCourant: 1_000_000_000 })) });
    expect((await diagnostiquerRedemarrage(haute))?.verdict).toBe(
      "tué sans trace, mémoire proche de la limite",
    );
    const basse = doublureRedis({ trace: mesureVersHash(mesure()) });
    const e = await diagnostiquerRedemarrage(basse);
    expect(e?.verdict).toBe("tué sans trace, mémoire basse");
    expect(e?.ageTraceS).toBeGreaterThanOrEqual(29);
    expect(e?.mesure?.files).toEqual(["emails"]);
  });

  it("supprime les fichiers lus", async () => {
    ecrire("axion-worker-sortie.json", { code: 1 });
    ecrire("axion-worker-rapport.json", "{}");
    await diagnostiquerRedemarrage(doublureRedis());
    expect(readdirSync(dossier)).toEqual([]);
  });
});

describe("pannes avalées", () => {
  it("Redis qui lève : verdict rendu, aucune exception", async () => {
    const cassee = new Proxy({}, { get: () => () => Promise.reject(new Error("ECONNREFUSED")) });
    const e = await diagnostiquerRedemarrage(cassee as unknown as RedisTrace);
    expect(e?.verdict).toBe("premier démarrage");
  });

  it("Redis qui ne répond jamais : borné à 2 s", async () => {
    vi.useFakeTimers();
    const muette = new Proxy({}, { get: () => () => new Promise(() => undefined) });
    const p = diagnostiquerRedemarrage(muette as unknown as RedisTrace);
    await vi.advanceTimersByTimeAsync(2100);
    await vi.advanceTimersByTimeAsync(2100);
    expect((await p)?.verdict).toBe("premier démarrage");
  });

  it("démarrage avec Redis en panne : poignée rendue, rien ne lève", async () => {
    const cassee = new Proxy({}, { get: () => () => Promise.reject(new Error("boom")) });
    const poignee = demarrerTraceMemoire({
      forcer: true,
      redis: cassee as unknown as RedisTrace,
      intervalleMs: 5,
    });
    expect(() =>
      poignee.observerWorkers([{ name: "x", on: () => undefined }, null, 3]),
    ).not.toThrow();
    expect(() => poignee.signalerArret("SIGTERM")).not.toThrow();
    await new Promise((r) => setTimeout(r, 30));
    poignee.arreter();
  });

  it("fichier illisible : ignoré", async () => {
    ecrire("axion-worker-sortie.json", "{pas du json");
    expect((await diagnostiquerRedemarrage(doublureRedis()))?.verdict).toBe("premier démarrage");
  });
});

describe("rien de sensible n'est écrit", () => {
  it("une variable d'environnement factice et un message d'erreur n'apparaissent nulle part", async () => {
    process.env["FAUX_SECRET_TRACE"] = SECRET;
    const r = doublureRedis();
    const poignee = demarrerTraceMemoire({ forcer: true, redis: r, intervalleMs: 5 });
    await new Promise((res) => setTimeout(res, 40));
    const err = Object.assign(new Error(`échec avec ${SECRET}`), { name: "TypeError" });
    (process as NodeJS.EventEmitter).emit("uncaughtExceptionMonitor", err, "uncaughtException");
    poignee.signalerArret("SIGTERM");
    await new Promise((res) => setTimeout(res, 20));
    poignee.arreter();

    const fichiers = readdirSync(dossier).map((f) => readFileSync(join(dossier, f), "utf8"));
    expect(fichiers.length).toBeGreaterThan(0);
    const tout = JSON.stringify(r.appels) + fichiers.join("\n");
    expect(tout).not.toContain(SECRET);
    expect(tout).not.toContain("échec avec");
    expect(tout).not.toContain("stack");
    expect(fichiers.join("")).toContain("TypeError");
  });

  it("un nom d'erreur qui ressemble à un message est ramené à « Error »", () => {
    expect(assainirNomErreur(`oops ${SECRET} !`)).toBe("Error");
    expect(assainirNomErreur("RangeError")).toBe("RangeError");
    expect(assainirNomErreur(undefined)).toBe("Error");
  });

  it("le rapport Node n'est activé que si excludeEnv existe", () => {
    const sans: Record<string, unknown> = {};
    expect(configurerRapport(sans)).toBe("inactif-sans-excludeEnv");
    expect(sans["reportOnFatalError"]).toBeUndefined();
    const avec: Record<string, unknown> = { excludeEnv: false, reportOnFatalError: false };
    expect(configurerRapport(avec)).toBe("actif");
    expect(avec["excludeEnv"]).toBe(true);
    expect(avec["reportOnFatalError"]).toBe(true);
    expect(avec["directory"]).toBe(dossier);
  });
});

describe("liste des redémarrages et interrupteur", () => {
  it("bornée à 20 (ltrim 0..19) et expirante", async () => {
    const r = doublureRedis();
    for (let i = 0; i < 25; i++) await diagnostiquerRedemarrage(r);
    expect(MAX_REDEMARRAGES).toBe(20);
    expect(r.liste()).toHaveLength(20);
    expect(r.appels).toContainEqual(["ltrim", CLE_REDEMARRAGES, 0, 19]);
    expect(r.appels.some((a) => a[0] === "expire" && a[1] === CLE_REDEMARRAGES)).toBe(true);
  });

  it("éteinte par WORKER_TRACE_DISABLED et en test : aucun écouteur ajouté", () => {
    expect(traceActive({ WORKER_TRACE_DISABLED: "true" } as unknown as NodeJS.ProcessEnv)).toBe(
      false,
    );
    expect(traceActive({ NODE_ENV: "test" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(traceActive({ NODE_ENV: "production" } as unknown as NodeJS.ProcessEnv)).toBe(true);
    const avant = process.listenerCount("exit");
    const avantMon = process.listenerCount("uncaughtExceptionMonitor");
    const p = demarrerTraceMemoire({ redis: doublureRedis() });
    p.arreter();
    expect(process.listenerCount("exit")).toBe(avant);
    expect(process.listenerCount("uncaughtExceptionMonitor")).toBe(avantMon);
  });

  it("n'ajoute ni uncaughtException ni unhandledRejection", () => {
    const a = [
      process.listenerCount("uncaughtException"),
      process.listenerCount("unhandledRejection"),
    ];
    const p = demarrerTraceMemoire({ forcer: true, redis: doublureRedis() });
    expect([
      process.listenerCount("uncaughtException"),
      process.listenerCount("unhandledRejection"),
    ]).toEqual(a);
    p.arreter();
  });
});

describe("lecture pour l'écran", () => {
  it("sans donnée ou en panne : null (jamais un zéro)", async () => {
    expect(await lireTraceAffichage(doublureRedis())).toBeNull();
    const cassee = new Proxy({}, { get: () => () => Promise.reject(new Error("x")) });
    expect(await lireTraceAffichage(cassee as unknown as RedisTrace)).toBeNull();
  });

  it("rend la mesure et au plus 10 redémarrages", async () => {
    const r = doublureRedis({ trace: mesureVersHash(mesure()) });
    for (let i = 0; i < 15; i++) await diagnostiquerRedemarrage(r);
    r.hash[CLE_TRACE] = "";
    Object.assign(r.hash, mesureVersHash(mesure()));
    const d = await lireTraceAffichage(r);
    expect(d?.mesure?.rss).toBe(300e6);
    expect(d?.redemarrages).toHaveLength(10);
  });
});
