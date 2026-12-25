import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const captureMessage = vi.fn();
vi.mock("@sentry/nextjs", () => ({
  captureMessage: (...a: unknown[]) => captureMessage(...a),
  captureException: vi.fn(),
}));
const sendTelegramRaw = vi.fn();
vi.mock("@/server/notifications/channels/telegram", () => ({
  sendTelegramRaw: (...a: unknown[]) => sendTelegramRaw(...a),
}));

const hoisted = vi.hoisted(() => ({ fauxRedis: {} as Record<string, unknown> }));
// Redis factice en mémoire : SET NX/EX, GET, EVAL du script « supprimer si égal », temps simulé.
const magasin = new Map<string, { v: string; exp: number | null }>();
let panne = false;
function vivante(k: string): string | null {
  const e = magasin.get(k);
  if (!e) return null;
  if (e.exp !== null && e.exp <= Date.now()) {
    magasin.delete(k);
    return null;
  }
  return e.v;
}
const fauxRedis = {
  get: async (k: string) => {
    if (panne) throw new Error("redis down");
    return vivante(k);
  },
  set: async (k: string, v: string, ...opts: Array<string | number>) => {
    if (panne) throw new Error("redis down");
    const nx = opts.includes("NX");
    const i = opts.indexOf("EX");
    const ttl = i >= 0 ? Number(opts[i + 1]) : null;
    if (nx && vivante(k) !== null) return null;
    magasin.set(k, { v, exp: ttl === null ? null : Date.now() + ttl * 1000 });
    return "OK";
  },
  eval: async (script: string, _n: number, k: string, jeton: string) => {
    if (panne) throw new Error("redis down");
    // Le faux Redis lit le script : sans comparaison à ARGV[1], la suppression est inconditionnelle.
    const compare = /==\s*ARGV\[1\]/.test(script);
    if (!compare || vivante(k) === jeton) {
      magasin.delete(k);
      return 1;
    }
    return 0;
  },
};
Object.assign(hoisted.fauxRedis, fauxRedis);
vi.mock("@/lib/redis", () => ({ redis: hoisted.fauxRedis }));

import { alerterUrgent } from "@/features/apporteurs-reseau/alerte-telegram";
import { conclureEnvoi, libererEnvoi, reserverEnvoi } from "../dedup";

const ALERTE = { cle: "urgence-1", texte: "🚨 test", etape: "test" };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-19T10:00:00Z"));
  vi.clearAllMocks();
  magasin.clear();
  panne = false;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  delete process.env["REDIS_URL"];
  for (const k of Object.keys(process.env)) if (k.startsWith("TELEGRAM_")) delete process.env[k];
  process.env["TELEGRAM_BOT_TOKEN"] = "123:jeton-fictif";
  process.env["TELEGRAM_CHAT_ID_APPORTEURS"] = "-100000000001";
  sendTelegramRaw.mockResolvedValue(true);
});
afterEach(() => vi.useRealTimers());

describe("alerte urgente fiable", () => {
  it("mort simulée entre la clé et l'envoi : l'alerte repart après 120 s", async () => {
    const r = await reserverEnvoi("alerte-urgente", ALERTE.cle); // le worker meurt ici
    expect(r.etat).toBe("reserve");
    expect(await alerterUrgent(ALERTE)).toBe("en_cours");
    expect(sendTelegramRaw).not.toHaveBeenCalled();
    vi.advanceTimersByTime(121_000);
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
  });

  it("trois passages après succès : un seul envoi", async () => {
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
    expect(await alerterUrgent(ALERTE)).toBe("deja_envoye");
    vi.advanceTimersByTime(3600_000);
    expect(await alerterUrgent(ALERTE)).toBe("deja_envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
  });

  it("la clé « envoyé » vit 7 jours puis expire", async () => {
    await alerterUrgent(ALERTE);
    vi.advanceTimersByTime(6 * 86400_000);
    expect(await alerterUrgent(ALERTE)).toBe("deja_envoye");
    vi.advanceTimersByTime(2 * 86400_000);
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
  });

  it("deux passages simultanés : un seul envoi", async () => {
    let fin: (v: boolean) => void = () => undefined;
    sendTelegramRaw.mockImplementationOnce(() => new Promise<boolean>((r) => (fin = r)));
    const a = alerterUrgent(ALERTE);
    await vi.advanceTimersByTimeAsync(0);
    const b = await alerterUrgent(ALERTE);
    expect(b).toBe("en_cours");
    fin(true);
    expect(await a).toBe("envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
  });

  it("un passage lent (> 120 s) ne supprime pas la clé d'un autre passage", async () => {
    const lent = await reserverEnvoi("alerte-urgente", "x");
    expect(lent.etat).toBe("reserve");
    vi.advanceTimersByTime(121_000);
    const autre = await reserverEnvoi("alerte-urgente", "x");
    expect(autre.etat).toBe("reserve");
    await libererEnvoi(lent); // ne doit pas toucher la clé de « autre »
    expect((await reserverEnvoi("alerte-urgente", "x")).etat).toBe("en_cours");
    await conclureEnvoi(lent); // pose « envoyé » mais ne retire pas la clé de « autre »
    await libererEnvoi(autre);
    expect((await reserverEnvoi("alerte-urgente", "x")).etat).toBe("deja_envoye");
  });

  it("conclure ne retire que la clé de son passage", async () => {
    const lent = await reserverEnvoi("c", "y");
    vi.advanceTimersByTime(121_000);
    const autre = await reserverEnvoi("c", "y");
    await conclureEnvoi(lent);
    expect(
      [...magasin.entries()].some(
        ([k, e]) => k.includes("en-cours") && e.v === (autre as { jeton: string }).jeton,
      ),
    ).toBe(true);
  });

  it("un autre passage conclut entre la lecture et la pose : pas de second envoi", async () => {
    const get = vi.spyOn(hoisted.fauxRedis as typeof fauxRedis, "get");
    get.mockImplementationOnce(async (k: string) => {
      const v = vivante(k);
      magasin.set(k, { v: "1", exp: null }); // l'autre passage conclut juste après cette lecture
      return v;
    });
    expect(await alerterUrgent(ALERTE)).toBe("deja_envoye");
    expect(sendTelegramRaw).not.toHaveBeenCalled();
    get.mockRestore();
  });

  it("Redis en panne avant l'envoi : l'alerte part", async () => {
    panne = true;
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
  });

  it("Redis en panne après l'envoi : résultat envoyé, aucune erreur", async () => {
    sendTelegramRaw.mockImplementationOnce(async () => {
      panne = true;
      return true;
    });
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
    panne = false;
    vi.advanceTimersByTime(121_000);
    // Doublon possible, jamais de perte.
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
  });

  it("adresse stub.invalid : envoi sans garde-fou, Redis non sollicité", async () => {
    process.env["REDIS_URL"] = "redis://stub.invalid:6379";
    const get = vi.spyOn(hoisted.fauxRedis as typeof fauxRedis, "get");
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
    expect(get).not.toHaveBeenCalled();
    expect(magasin.size).toBe(0);
  });

  it("Telegram non configuré : non_configure, signalé en erreur, sans donnée personnelle", async () => {
    delete process.env["TELEGRAM_CHAT_ID_APPORTEURS"];
    expect(await alerterUrgent({ ...ALERTE, texte: "Marie D. 06 00 00 00 00" })).toBe(
      "non_configure",
    );
    expect(sendTelegramRaw).not.toHaveBeenCalled();
    expect(captureMessage).toHaveBeenCalledTimes(1);
    const traces = JSON.stringify([captureMessage.mock.calls, vi.mocked(console.error).mock.calls]);
    expect(traces).toContain("non_configure");
    expect(traces).not.toContain("Marie");
    expect(traces).not.toContain("06 00");
    expect(captureMessage.mock.calls[0]![1]).toMatchObject({ level: "error" });
  });

  it("échec puis nouvel essai : la clé « en cours » est libérée, le second essai part", async () => {
    sendTelegramRaw.mockResolvedValueOnce(false);
    expect(await alerterUrgent(ALERTE)).toBe("echec");
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
    expect(sendTelegramRaw).toHaveBeenCalledTimes(2);
  });

  it("exception à l'envoi : echec et clé libérée", async () => {
    sendTelegramRaw.mockRejectedValueOnce(new Error("boom"));
    expect(await alerterUrgent(ALERTE)).toBe("echec");
    expect(await alerterUrgent(ALERTE)).toBe("envoye");
  });

  it("sonne par défaut, silencieux sur demande", async () => {
    await alerterUrgent(ALERTE);
    expect(sendTelegramRaw.mock.calls[0]![0]).toMatchObject({ silent: false });
    await alerterUrgent({ ...ALERTE, cle: "autre", silencieux: true });
    expect(sendTelegramRaw.mock.calls[1]![0]).toMatchObject({ silent: true });
  });
});
