import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLE_COURANT,
  CLE_REDEMARRAGES,
  MAX_REDEMARRAGES,
  assainirNomErreur,
  cleDeLHote,
  lireCgroup,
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

interface Magasin {
  hashes: Map<string, Record<string, string>>;
  chaines: Map<string, string>;
  liste: string[];
}
const nouveauMagasin = (): Magasin => ({ hashes: new Map(), chaines: new Map(), liste: [] });

function doublureRedis(
  init: { trace?: Record<string, string>; hote?: string; magasin?: Magasin; status?: string } = {},
) {
  const m = init.magasin ?? nouveauMagasin();
  if (init.trace) m.hashes.set(cleDeLHote(init.hote ?? "hote-a"), { ...init.trace });
  const appels: unknown[][] = [];
  const r: RedisTrace & {
    magasin: Magasin;
    hash: (hote: string) => Record<string, string>;
    liste: () => string[];
    appels: unknown[][];
    status: string;
  } = {
    status: init.status ?? "ready",
    magasin: m,
    hash: (hote) => m.hashes.get(cleDeLHote(hote)) ?? {},
    liste: () => m.liste,
    appels,
    async get(c) {
      appels.push(["get", c]);
      return m.chaines.get(c) ?? null;
    },
    async set(c, v, ...reste) {
      appels.push(["set", c, v, ...reste]);
      m.chaines.set(c, v);
    },
    async hset(c, v) {
      appels.push(["hset", c, v]);
      m.hashes.set(c, { ...(m.hashes.get(c) ?? {}), ...v });
    },
    async hgetall(c) {
      appels.push(["hgetall", c]);
      const h = m.hashes.get(c);
      return h && Object.keys(h).length ? { ...h } : null;
    },
    async expire(c, s) {
      appels.push(["expire", c, s]);
    },
    async lpush(c, ...v) {
      appels.push(["lpush", c, ...v]);
      m.liste = [...v.reverse(), ...m.liste];
    },
    async ltrim(c, d, f) {
      appels.push(["ltrim", c, d, f]);
      m.liste = m.liste.slice(d, f + 1);
    },
    async lrange(_c, d, f) {
      return m.liste.slice(d, f + 1);
    },
  };
  return r;
}

const ECRITURES = ["hset", "set", "lpush", "ltrim", "expire"];
const cgSans = () => ({ courant: null, max: null, brut: false, oomKill: null });

const mesure = (p: Partial<Mesure> = {}): Mesure => ({
  t: new Date(Date.now() - 30_000).toISOString(),
  rss: 300e6,
  heapUsed: 100e6,
  heapTotal: 150e6,
  external: 10e6,
  heapLimit: 2000e6,
  cgCourant: 300e6,
  cgMax: 1073741824,
  cgBrut: false,
  oomKill: 0,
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

const D = (r: RedisTrace | null, o: Parameters<typeof diagnostiquerRedemarrage>[1] = {}) =>
  diagnostiquerRedemarrage(r, { hote: "hote-a", cgroup: cgSans, ...o });

describe("verdict au démarrage", () => {
  it("aucune trace pour cet hôte : nouveau conteneur, aucune conclusion de mort", async () => {
    const e = await D(doublureRedis());
    expect(e?.verdict).toBe("nouveau conteneur (mise en ligne)");
    expect(e?.type).toBe("nouveau-conteneur");
  });

  it("sortie avec code N", async () => {
    ecrire("axion-worker-sortie.json", { code: 3, erreur: null, signal: null, heure: "x" });
    expect((await D(doublureRedis()))?.verdict).toBe("sortie avec code 3");
  });

  it("erreur non gérée (nom)", async () => {
    ecrire("axion-worker-sortie.json", { code: null, erreur: "TypeError", heure: "x" });
    expect((await D(doublureRedis()))?.verdict).toBe("erreur non gérée (TypeError)");
  });

  it("tas V8 plein : seulement heapUsed/heapLimit à la dernière mesure", async () => {
    const r = doublureRedis({ trace: mesureVersHash(mesure({ heapUsed: 1900e6 })) });
    expect((await D(r))?.verdict).toBe("tas V8 plein");
  });

  it("arrêt demandé (SIGTERM) : fichier ou marqueur Redis", async () => {
    ecrire("axion-worker-sortie.json", { code: 0, erreur: null, signal: "SIGTERM", heure: "x" });
    expect((await D(doublureRedis()))?.verdict).toBe("arrêt demandé (SIGTERM)");
    const r = doublureRedis({ trace: mesureVersHash(mesure(), "SIGTERM") });
    expect((await D(r))?.verdict).toBe("arrêt demandé (SIGTERM)");
  });

  it("SIGINT : arrêt demandé, pas « sortie avec code 0 »", async () => {
    ecrire("axion-worker-sortie.json", { code: 0, erreur: null, signal: "SIGINT", heure: "x" });
    expect((await D(doublureRedis()))?.verdict).toBe("arrêt demandé (SIGINT)");
    const r = doublureRedis({ trace: mesureVersHash(mesure(), "SIGINT") });
    expect((await D(r))?.type).toBe("sigint");
  });

  it("même hôte qui redémarre sans marqueur : tué sans trace", async () => {
    const haute = doublureRedis({ trace: mesureVersHash(mesure({ cgCourant: 1_000_000_000 })) });
    expect((await D(haute))?.verdict).toBe("tué sans trace, mémoire proche de la limite");
    const basse = doublureRedis({ trace: mesureVersHash(mesure()) });
    const e = await D(basse);
    expect(e?.verdict).toBe("tué sans trace, mémoire basse");
    expect(e?.ageTraceS).toBeGreaterThanOrEqual(29);
    expect(e?.mesure?.files).toEqual(["emails"]);
  });

  it("oom_kill en hausse : arrêt par manque de mémoire PROUVÉ, verdict prioritaire", async () => {
    const r = doublureRedis({ trace: mesureVersHash(mesure({ oomKill: 0 }), "SIGTERM") });
    const e = await D(r, { cgroup: () => ({ ...cgSans(), oomKill: 1 }) });
    expect(e?.type).toBe("oom-prouve");
  });

  it("oom_kill illisible, identique ou remis à zéro : aucune conclusion", async () => {
    for (const apres of [null, 4, 0]) {
      const r = doublureRedis({ trace: mesureVersHash(mesure({ oomKill: 4 })) });
      const e = await D(r, { cgroup: () => ({ ...cgSans(), oomKill: apres }) });
      expect(e?.type).toBe("tue-memoire-basse");
    }
    const sans = doublureRedis({ trace: mesureVersHash(mesure({ oomKill: null })) });
    const e = await D(sans, { cgroup: () => ({ ...cgSans(), oomKill: 3 }) });
    expect(e?.type).toBe("tue-memoire-basse");
  });

  it("supprime le fichier lu", async () => {
    ecrire("axion-worker-sortie.json", { code: 1 });
    await D(doublureRedis());
    expect(readdirSync(dossier)).toEqual([]);
  });

  it("pose le conteneur courant, sans nom d'hôte dans l'entrée de la liste", async () => {
    const r = doublureRedis();
    const e = await D(r, { hote: "hote-b" });
    expect(r.magasin.chaines.get(CLE_COURANT)).toBe("hote-b");
    expect(JSON.stringify(e)).not.toContain("hote-b");
  });
});

describe("deux conteneurs pendant une mise en ligne", () => {
  it("l'ancien écrit encore sa clé : le nouveau ne conclut à rien, puis sa mort n'est pas « SIGTERM »", async () => {
    const magasin = nouveauMagasin();
    // Ancien conteneur A : SIGTERM reçu, il continue d'écrire jusqu'à 10 min.
    const a = doublureRedis({ magasin });
    await a.hset(cleDeLHote("hote-a"), mesureVersHash(mesure(), "SIGTERM"));
    // Nouveau conteneur B démarre : aucune trace pour B.
    const b = doublureRedis({ magasin });
    expect((await D(b, { hote: "hote-b" }))?.type).toBe("nouveau-conteneur");
    // L'ancien écrit encore : ne touche ni la clé de B ni « courant ».
    await a.hset(cleDeLHote("hote-a"), mesureVersHash(mesure(), "SIGTERM"));
    expect(magasin.chaines.get(CLE_COURANT)).toBe("hote-b");
    // B écrit sa mesure (arret vide), puis meurt brutalement et redémarre (même hôte).
    await b.hset(cleDeLHote("hote-b"), mesureVersHash(mesure(), ""));
    const e = await D(doublureRedis({ magasin }), { hote: "hote-b" });
    expect(e?.type).toBe("tue-memoire-basse");
    expect(e?.type).not.toBe("sigterm");
    // L'écran suit le conteneur le plus récent.
    const aff = await lireTraceAffichage(doublureRedis({ magasin }));
    expect(aff?.mesure?.rss).toBe(300e6);
  });

  it("arret est réécrit à chaque mesure (signal en cours ou chaîne vide)", async () => {
    const r = doublureRedis();
    const p = demarrerTraceMemoire({
      forcer: true,
      redis: r,
      hote: "hote-a",
      cgroup: cgSans,
      intervalleMs: 5,
    });
    await new Promise((res) => setTimeout(res, 40));
    expect(r.hash("hote-a")["arret"]).toBe("");
    p.signalerArret("SIGTERM");
    await new Promise((res) => setTimeout(res, 40));
    expect(r.hash("hote-a")["arret"]).toBe("SIGTERM");
    p.arreter();
  });

  it("arret réécrit : la mesure seule, sans signalerArret, vide un ancien SIGTERM", async () => {
    const r = doublureRedis({ trace: mesureVersHash(mesure(), "SIGTERM") });
    const p = demarrerTraceMemoire({
      forcer: true,
      redis: r,
      hote: "hote-a",
      cgroup: cgSans,
      intervalleMs: 5,
    });
    await new Promise((res) => setTimeout(res, 60));
    p.arreter();
    expect(r.hash("hote-a")["arret"]).toBe("");
    expect(r.liste()).toHaveLength(1);
    expect(JSON.parse(r.liste()[0]!).type).toBe("sigterm");
  });

  it("A redémarre après B : « courant » reste B (diagnostic de A réellement appelé)", async () => {
    const magasin = nouveauMagasin();
    magasin.hashes.set(cleDeLHote("hote-a"), mesureVersHash(mesure(), ""));
    magasin.chaines.set(CLE_COURANT, "hote-b");
    const e = await D(doublureRedis({ magasin }), { hote: "hote-a" });
    expect(e?.type).toBe("tue-memoire-basse");
    expect(magasin.chaines.get(CLE_COURANT)).toBe("hote-b");
  });

  it("trace existante mais « courant » absent : posé ; sans expiration", async () => {
    const magasin = nouveauMagasin();
    magasin.hashes.set(cleDeLHote("hote-a"), mesureVersHash(mesure(), ""));
    const r = doublureRedis({ magasin });
    await D(r, { hote: "hote-a" });
    expect(magasin.chaines.get(CLE_COURANT)).toBe("hote-a");
    expect(r.appels).toContainEqual(["set", CLE_COURANT, "hote-a"]);
  });
});

describe("Redis lent au démarrage", () => {
  it("connecting puis ready après 2 s : verdict unique, courant posé, aucune mesure avant la lecture", async () => {
    vi.useFakeTimers();
    const magasin = nouveauMagasin();
    // Mémoire à 95 % de la limite : « tué sans trace, mémoire proche de la limite ».
    magasin.hashes.set(
      cleDeLHote("hote-a"),
      mesureVersHash(mesure({ cgCourant: 0.95 * 1073741824 })),
    );
    const r = doublureRedis({ magasin, status: "connecting" });
    const lecture = r.hgetall.bind(r);
    // Redis lent : la lecture n'aboutit qu'une fois la connexion prête (au bout de 3 s).
    r.hgetall = async (c) => {
      if (r.status !== "ready") await new Promise((res) => setTimeout(res, 3000));
      return lecture(c);
    };
    ecrire("axion-worker-sortie.json", { code: 7, erreur: null, signal: null, heure: "x" });
    const p = demarrerTraceMemoire({
      forcer: true,
      redis: r,
      hote: "hote-a",
      cgroup: cgSans,
      intervalleMs: 100,
    });
    await vi.advanceTimersByTimeAsync(2500); // la première lecture a expiré (2 s)
    expect(console.warn).not.toHaveBeenCalled();
    expect(readdirSync(dossier)).toHaveLength(1); // fichier gardé
    expect(r.appels.filter((a) => ECRITURES.includes(String(a[0])))).toEqual([]);
    r.status = "ready";
    await vi.advanceTimersByTimeAsync(5000);
    p.arreter();
    expect(r.liste()).toHaveLength(1);
    expect(JSON.parse(r.liste()[0]!).type).toBe("sortie-code");
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(magasin.chaines.get(CLE_COURANT)).toBe("hote-a");
    expect(readdirSync(dossier)).toEqual([]);
    const premierHset = r.appels.findIndex((a) => a[0] === "hset");
    const dernierLpush = r.appels.findIndex((a) => a[0] === "lpush");
    expect(premierHset).toBeGreaterThan(dernierLpush);
  });

  it("trace à 95 % de la limite : verdict « mémoire haute » enregistré une seule fois", async () => {
    vi.useFakeTimers();
    const magasin = nouveauMagasin();
    magasin.hashes.set(
      cleDeLHote("hote-a"),
      mesureVersHash(mesure({ cgCourant: 0.95 * 1073741824 })),
    );
    const r = doublureRedis({ magasin, status: "connecting" });
    const p = demarrerTraceMemoire({
      forcer: true,
      redis: r,
      hote: "hote-a",
      cgroup: cgSans,
      intervalleMs: 100,
    });
    await vi.advanceTimersByTimeAsync(500);
    expect(r.liste()).toHaveLength(0);
    expect(r.appels.some((a) => a[0] === "hset")).toBe(false);
    r.status = "ready";
    await vi.advanceTimersByTimeAsync(1000);
    p.arreter();
    expect(r.liste()).toHaveLength(1);
    expect(JSON.parse(r.liste()[0]!).type).toBe("tue-memoire-haute");
  });

  it("set courant échoue après lpush : le verdict n'est pas enregistré deux fois", async () => {
    vi.useFakeTimers();
    const r = doublureRedis();
    const set = r.set.bind(r);
    let essais = 0;
    r.set = async (c, v) => {
      if (++essais === 1) throw new Error("coupure");
      return set(c, v);
    };
    const p = demarrerTraceMemoire({
      forcer: true,
      redis: r,
      hote: "hote-a",
      cgroup: cgSans,
      intervalleMs: 100,
    });
    await vi.advanceTimersByTimeAsync(1000);
    p.arreter();
    expect(r.appels.filter((a) => a[0] === "lpush")).toHaveLength(1);
    expect(r.magasin.chaines.get(CLE_COURANT)).toBe("hote-a");
  });

  it("arrêt demandé pendant l'attente : la trace précédente n'est pas écrasée", async () => {
    vi.useFakeTimers();
    const magasin = nouveauMagasin();
    magasin.hashes.set(cleDeLHote("hote-a"), mesureVersHash(mesure(), ""));
    const r = doublureRedis({ magasin, status: "connecting" });
    const p = demarrerTraceMemoire({
      forcer: true,
      redis: r,
      hote: "hote-a",
      cgroup: cgSans,
      intervalleMs: 100,
    });
    ecrire("axion-worker-sortie.json", { code: 9, erreur: null, signal: null, heure: "ancien" });
    p.signalerArret("SIGTERM");
    await vi.advanceTimersByTimeAsync(500);
    p.arreter();
    expect(JSON.parse(readFileSync(join(dossier, "axion-worker-sortie.json"), "utf8")).code).toBe(
      9,
    );
    expect(magasin.hashes.get(cleDeLHote("hote-a"))!["arret"]).toBe("");
  });
});

describe("Redis non prêt", () => {
  it("aucune écriture, mesure sautée", async () => {
    const r = doublureRedis({ status: "connecting" });
    const p = demarrerTraceMemoire({
      forcer: true,
      redis: r,
      hote: "hote-a",
      cgroup: cgSans,
      intervalleMs: 5,
    });
    p.signalerArret("SIGTERM");
    await new Promise((res) => setTimeout(res, 40));
    p.arreter();
    expect(r.appels.filter((a) => ECRITURES.includes(String(a[0])))).toEqual([]);
  });
});

describe("mémoire du conteneur", () => {
  const fichiers = (o: Record<string, string>) => (c: string) => o[c] ?? null;
  it("inactive_file est retranché de memory.current", () => {
    const cg = lireCgroup(
      fichiers({
        "/sys/fs/cgroup/memory.current": "900\n",
        "/sys/fs/cgroup/memory.max": "1000\n",
        "/sys/fs/cgroup/memory.stat": "anon 1\ninactive_file 600\nactive_file 5\n",
        "/sys/fs/cgroup/memory.events": "low 0\noom 2\noom_kill 2\n",
      }),
    );
    expect(cg).toEqual({ courant: 300, max: 1000, brut: false, oomKill: 2 });
  });
  it("memory.stat illisible : valeur brute, signalée", () => {
    const cg = lireCgroup(
      fichiers({ "/sys/fs/cgroup/memory.current": "900", "/sys/fs/cgroup/memory.max": "max" }),
    );
    expect(cg).toEqual({ courant: 900, max: null, brut: true, oomKill: null });
    expect(mesureVersHash(mesure({ cgBrut: true }))["cgBrut"]).toBe("1");
  });
});

describe("pannes avalées", () => {
  it("Redis qui lève : aucun verdict inventé, aucune écriture, fichier gardé", async () => {
    ecrire("axion-worker-sortie.json", { code: 3, erreur: null, signal: null, heure: "x" });
    const appels: string[] = [];
    const cassee = new Proxy(
      {},
      {
        get: (_, nom) => () => {
          appels.push(String(nom));
          return Promise.reject(new Error("ECONNREFUSED"));
        },
      },
    );
    const e = await D(cassee as unknown as RedisTrace);
    expect(e).toBeNull();
    expect(console.warn).not.toHaveBeenCalled();
    expect(appels.filter((n) => ["hset", "set", "lpush"].includes(n))).toEqual([]);
    expect(readdirSync(dossier)).toHaveLength(1);
  });

  it("Redis qui ne répond jamais : borné à 2 s, rien d'inventé ni d'écrit, fichier gardé", async () => {
    vi.useFakeTimers();
    ecrire("axion-worker-sortie.json", { code: 3, erreur: null, signal: null, heure: "x" });
    const muette = new Proxy({}, { get: () => () => new Promise(() => undefined) });
    const p = D(muette as unknown as RedisTrace);
    await vi.advanceTimersByTimeAsync(2100);
    expect(await p).toBeNull();
    expect(console.warn).not.toHaveBeenCalled();
    expect(readdirSync(dossier)).toHaveLength(1);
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
    expect((await D(doublureRedis()))?.type).toBe("nouveau-conteneur");
  });
});

describe("rien de sensible n'est écrit", () => {
  it("une variable d'environnement factice et un message d'erreur n'apparaissent nulle part", async () => {
    process.env["FAUX_SECRET_TRACE"] = SECRET;
    const r = doublureRedis();
    const poignee = demarrerTraceMemoire({
      forcer: true,
      redis: r,
      hote: "hote-a",
      cgroup: cgSans,
      intervalleMs: 5,
    });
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

  it("le module ne mentionne ni le rapport de diagnostic Node ni son déclencheur fatal", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../trace-memoire.ts", import.meta.url)),
      "utf8",
    );
    expect(source).not.toContain(["process", "report"].join("."));
    expect(source).not.toContain(["report", "On", "Fatal", "Error"].join(""));
  });
});

describe("liste des redémarrages et interrupteur", () => {
  it("bornée à 20 (ltrim 0..19) et expirante", async () => {
    const r = doublureRedis();
    for (let i = 0; i < 25; i++) await D(r);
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

  it("rend la mesure du conteneur courant (sans SCAN ni KEYS) et au plus 10 redémarrages", async () => {
    const r = doublureRedis({ trace: mesureVersHash(mesure()) });
    r.magasin.chaines.set(CLE_COURANT, "hote-a");
    for (let i = 0; i < 15; i++) await D(r, { hote: "hote-a" });
    const d = await lireTraceAffichage(r);
    expect(d?.mesure?.rss).toBe(300e6);
    expect(d?.redemarrages).toHaveLength(10);
    expect(Object.keys(r).some((k) => /keys|scan/i.test(k))).toBe(false);
  });
});
