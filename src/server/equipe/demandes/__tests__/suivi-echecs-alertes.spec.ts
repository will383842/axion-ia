/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  store: new Map<string, string>(),
  dedup: new Set<string>(),
  envoyes: [] as string[],
  telegramOk: true,
  redisMuet: false,
  redisIncr: (async () => 0) as (k: string) => Promise<number>,
  signaler: vi.fn(),
  expires: [] as string[],
}));

d.redisIncr = async (k: string) => {
  const n = Number(d.store.get(k) ?? 0) + 1;
  d.store.set(k, String(n));
  return n;
};

vi.mock("@/lib/redis", () => {
  const garde = () => {
    if (d.redisMuet) throw new Error("redis muet");
  };
  return {
    redis: {
      incr: async (k: string) => {
        garde();
        const n = Number(d.store.get(k) ?? 0) + 1;
        d.store.set(k, String(n));
        return n;
      },
      expire: async (k: string) => {
        garde();
        d.expires.push(k);
        return 1;
      },
      multi: () => {
        const ops: Array<() => Promise<unknown>> = [];
        const m = {
          incr: (k: string) => (ops.push(() => d.redisIncr(k)), m),
          expire: (k: string) => (ops.push(async () => (d.expires.push(k), 1)), m),
          exec: async () => {
            garde();
            const out: Array<[null, unknown]> = [];
            for (const o of ops) out.push([null, await o()]);
            return out;
          },
        };
        return m;
      },
      get: async (k: string) => {
        garde();
        return d.store.get(k) ?? null;
      },
      set: async (k: string, v: string, ...args: unknown[]) => {
        garde();
        if (args.includes("NX") && d.store.has(k)) return null;
        d.store.set(k, v);
        return "OK";
      },
      del: async (k: string) => {
        garde();
        return d.store.delete(k) ? 1 : 0;
      },
    },
  };
});
vi.mock("@/features/apporteurs-reseau/signaler", () => ({
  signalerErreurReseau: (...a: unknown[]) => d.signaler(...a),
}));
vi.mock("@/server/notifications/routing", () => ({
  resolveTelegramTarget: () => ({ chatId: "c", botToken: "t" }),
}));
vi.mock("@/server/notifications/channels/telegram", () => ({
  sendTelegramRaw: async (a: { text: string }) => {
    if (!d.telegramOk) return false;
    d.envoyes.push(a.text);
    return true;
  },
}));
vi.mock("@/server/notifications/dedup", () => ({
  isDuplicate: async (_c: string, k: string) => {
    if (d.dedup.has(k)) return true;
    d.dedup.add(k);
    return false;
  },
  libererDedup: async (_c: string, k: string) => void d.dedup.delete(k),
}));

import {
  cloreEchecsAlertes,
  issuePassage,
  suivreEchecsAlertes,
  texteAlertesEchec,
  texteAlertesRetabli,
} from "../suivi-echecs-alertes";

beforeEach(() => {
  d.store.clear();
  d.dedup.clear();
  d.envoyes.length = 0;
  d.telegramOk = true;
  d.redisMuet = false;
  d.signaler.mockClear();
  d.expires.length = 0;
  delete process.env.REDIS_URL;
});

describe("issuePassage", () => {
  it("un échec suffit ; sinon un envoi (ou déjà envoyé) = ok ; sinon rien", () => {
    expect(issuePassage(["envoye", "echec"])).toBe("echec");
    expect(issuePassage(["deja_envoye"])).toBe("ok");
    expect(issuePassage(["non_configure"])).toBe("rien");
    expect(issuePassage([])).toBe("rien");
  });
});

describe("échecs d'envoi sur 3 passages de suite", () => {
  it("2 échecs : rien ; 3e : une trace Sentry et un message Incidents", async () => {
    expect(await suivreEchecsAlertes(["echec"])).toBe(false);
    expect(await suivreEchecsAlertes(["echec"])).toBe(false);
    expect(d.signaler).not.toHaveBeenCalled();
    expect(await suivreEchecsAlertes(["echec"])).toBe(true);
    expect(d.signaler).toHaveBeenCalledTimes(1);
    expect(d.envoyes).toEqual([texteAlertesEchec(3)]);
  });

  it("silence 6 h : les passages suivants en échec n'envoient ni ne tracent plus", async () => {
    for (let i = 0; i < 3; i++) await suivreEchecsAlertes(["echec"]);
    await suivreEchecsAlertes(["echec"]);
    await suivreEchecsAlertes(["echec"]);
    expect(d.envoyes).toHaveLength(1);
    expect(d.signaler).toHaveBeenCalledTimes(1);
  });

  it("un passage réussi entre deux échecs remet le compteur à zéro", async () => {
    await suivreEchecsAlertes(["echec"]);
    await suivreEchecsAlertes(["echec"]);
    await suivreEchecsAlertes(["envoye"]);
    await suivreEchecsAlertes(["echec"]);
    expect(await suivreEchecsAlertes(["echec"])).toBe(false);
    expect(d.envoyes).toHaveLength(0);
  });

  it("« rétabli » une seule fois, après un signalement", async () => {
    for (let i = 0; i < 3; i++) await suivreEchecsAlertes(["echec"]);
    expect(await suivreEchecsAlertes(["envoye"])).toBe(true);
    expect(await suivreEchecsAlertes(["envoye"])).toBe(false);
    expect(d.envoyes).toEqual([texteAlertesEchec(3), texteAlertesRetabli()]);
  });

  it("passage sans rien à envoyer : le compteur n'est pas touché", async () => {
    await suivreEchecsAlertes(["echec"]);
    await suivreEchecsAlertes(["echec"]);
    await suivreEchecsAlertes([]);
    expect(await suivreEchecsAlertes(["echec"])).toBe(true);
  });

  it("Telegram en panne : la trace Sentry part quand même, une seule fois, et le signalement est retenté", async () => {
    d.telegramOk = false;
    for (let i = 0; i < 3; i++) await suivreEchecsAlertes(["echec"]);
    await suivreEchecsAlertes(["echec"]);
    expect(d.signaler).toHaveBeenCalledTimes(1);
    expect(d.envoyes).toHaveLength(0);
    d.telegramOk = true;
    expect(await suivreEchecsAlertes(["echec"])).toBe(true);
    expect(d.envoyes).toEqual([texteAlertesEchec(5)]);
  });

  it("Redis muet : aucune exception, repli silencieux", async () => {
    d.redisMuet = true;
    await expect(suivreEchecsAlertes(["echec"])).resolves.toBe(false);
    await expect(suivreEchecsAlertes(["envoye"])).resolves.toBe(false);
  });

  it("« rétabli » : l'état n'est supprimé qu'après l'envoi réussi, puis retenté au passage suivant", async () => {
    for (let i = 0; i < 3; i++) await suivreEchecsAlertes(["echec"]);
    d.telegramOk = false;
    expect(await suivreEchecsAlertes(["envoye"])).toBe(false);
    expect(d.store.has("apporteurs:echecs-alertes-demandes:en-cours")).toBe(true);
    d.telegramOk = true;
    expect(await suivreEchecsAlertes(["envoye"])).toBe(true);
    expect(d.envoyes).toEqual([texteAlertesEchec(3), texteAlertesRetabli()]);
    expect(d.store.has("apporteurs:echecs-alertes-demandes:en-cours")).toBe(false);
    expect(await suivreEchecsAlertes(["envoye"])).toBe(false);
  });

  it("« rétabli » : un seul gagnant quand un verrou est déjà posé", async () => {
    for (let i = 0; i < 3; i++) await suivreEchecsAlertes(["echec"]);
    d.store.set("apporteurs:echecs-alertes-demandes:verrou-retabli", "1");
    expect(await suivreEchecsAlertes(["envoye"])).toBe(false);
    expect(d.envoyes).toEqual([texteAlertesEchec(3)]);
    expect(d.store.has("apporteurs:echecs-alertes-demandes:en-cours")).toBe(true);
  });

  it("compteur : incrément et expiration partent dans la même transaction", async () => {
    await suivreEchecsAlertes(["echec"]);
    expect(d.expires).toEqual(["apporteurs:echecs-alertes-demandes:compteur"]);
  });

  it("clôture silencieuse : l'état est effacé sans message, pas de « rétabli » ensuite", async () => {
    for (let i = 0; i < 3; i++) await suivreEchecsAlertes(["echec"]);
    await cloreEchecsAlertes();
    expect(d.store.size).toBe(0);
    expect(d.dedup.size).toBe(0);
    expect(await suivreEchecsAlertes(["envoye"])).toBe(false);
    expect(d.envoyes).toEqual([texteAlertesEchec(3)]);
  });

  it("clôture silencieuse : Redis muet, aucune exception", async () => {
    d.redisMuet = true;
    await expect(cloreEchecsAlertes()).resolves.toBeUndefined();
  });

  it("textes sans donnée personnelle", () => {
    expect(texteAlertesEchec(3)).not.toMatch(/@|\+33|https?:/);
  });
});
