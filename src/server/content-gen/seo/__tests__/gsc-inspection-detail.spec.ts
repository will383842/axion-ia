/** Inspection d'URL avec état (P5). Aucun réseau, aucun identifiant réel. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIG_ENV = { ...process.env };

function rep(status: number, body: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => "",
  };
}
const JETON = rep(200, { access_token: "AT", expires_in: 3600 });

beforeEach(() => {
  vi.resetModules();
  process.env = { ...ORIG_ENV };
  process.env["GSC_PROPERTY_URL"] = "sc-domain:exemple.test";
  process.env["GSC_OAUTH_CLIENT_ID"] = "id-factice";
  process.env["GSC_OAUTH_CLIENT_SECRET"] = "secret-factice";
  process.env["GSC_OAUTH_REFRESH_TOKEN"] = "refresh-factice";
});
afterEach(() => {
  process.env = ORIG_ENV;
});

async function appel(reponses: unknown[]) {
  vi.resetModules();
  const { gscInspecterUrlDetaille } = await import("../gsc-client");
  const f = vi.fn();
  for (const r of reponses) f.mockResolvedValueOnce(r);
  return gscInspecterUrlDetaille("https://axion-ia.com/fr", { fetchImpl: f as never });
}

describe("gscInspecterUrlDetaille", () => {
  it("identifiants absents : aucun appel réseau", async () => {
    delete process.env["GSC_OAUTH_REFRESH_TOKEN"];
    const { gscInspecterUrlDetaille } = await import("../gsc-client");
    const f = vi.fn();
    expect(
      await gscInspecterUrlDetaille("https://axion-ia.com/fr", { fetchImpl: f as never }),
    ).toEqual({
      etat: "identifiants_absents",
    });
    expect(f).not.toHaveBeenCalled();
  });

  it("ok : rend le résultat", async () => {
    const r = await appel([
      JETON,
      rep(200, { inspectionResult: { indexStatusResult: { verdict: "PASS" } } }),
    ]);
    expect(r.etat).toBe("ok");
    expect(r.resultat?.indexStatusResult?.verdict).toBe("PASS");
  });

  it("429 et 403 quotaExceeded : quota", async () => {
    expect((await appel([JETON, rep(429)])).etat).toBe("quota");
    expect(
      (await appel([JETON, rep(403, { error: { errors: [{ reason: "quotaExceeded" }] } })])).etat,
    ).toBe("quota");
  });

  it("autre 403, 500, réponse vide, panne réseau : erreur (jamais de levée)", async () => {
    expect(
      (await appel([JETON, rep(403, { error: { errors: [{ reason: "forbidden" }] } })])).etat,
    ).toBe("erreur");
    expect((await appel([JETON, rep(500)])).etat).toBe("erreur");
    expect((await appel([JETON, rep(200, {})])).etat).toBe("erreur");
    const { gscInspecterUrlDetaille } = await import("../gsc-client");
    const f = vi.fn().mockRejectedValue(new Error("réseau"));
    expect(
      (await gscInspecterUrlDetaille("https://axion-ia.com/fr", { fetchImpl: f as never })).etat,
    ).toBe("erreur");
  });

  it("558 : dit ce qui se réessaie (5xx, réseau, réponse coupée), et l'attente demandée par Google", async () => {
    const avec = (status: number, attente: string) => ({
      ...rep(status),
      headers: new Headers({ "retry-after": attente }),
    });
    expect(await appel([JETON, avec(429, "30")])).toEqual({ etat: "quota", attendreMs: 30_000 });
    expect(await appel([JETON, avec(503, "7")])).toEqual({
      etat: "erreur",
      passager: true,
      attendreMs: 7_000,
    });
    expect(await appel([JETON, avec(429, "bientôt")])).toEqual({ etat: "quota" });
    expect(await appel([JETON, rep(500)])).toEqual({ etat: "erreur", passager: true });
    // La page elle-même est refusée : rien à réessayer.
    expect(await appel([JETON, rep(400)])).toEqual({ etat: "erreur" });
    expect(await appel([JETON, rep(200, {})])).toEqual({ etat: "erreur" });
  });

  it("jeton très lent PUIS inspection muette : un seul délai pour les deux, pas deux", async () => {
    const vrai = AbortSignal.timeout.bind(AbortSignal);
    // 20 s deviennent 200 ms ; le jeton en prend 150.
    const delai = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => vrai(ms / 100));
    try {
      vi.resetModules();
      const { gscInspecterUrlDetaille } = await import("../gsc-client");
      const coupable = (init: RequestInit | undefined, ms?: number) =>
        new Promise((ok, refuser) => {
          init?.signal?.addEventListener("abort", () => refuser(new Error("coupé")));
          if (ms !== undefined) setTimeout(() => ok(JETON), ms);
        });
      const f = vi
        .fn()
        .mockImplementationOnce((_u, init) => coupable(init, 150))
        .mockImplementationOnce((_u, init) => coupable(init));
      const debut = performance.now();
      expect(
        await gscInspecterUrlDetaille("https://axion-ia.com/fr", { fetchImpl: f as never }),
      ).toEqual({ etat: "erreur", passager: true });
      expect(f).toHaveBeenCalledTimes(2);
      // Deux délais séparés donnaient 350 ms, soit 35 s en vrai. 300 ms = les 30 s du worker.
      expect(performance.now() - debut).toBeLessThan(300);
    } finally {
      delai.mockRestore();
    }
  });

  it("jeton arrivé après l'échéance : gardé pour l'appel suivant", async () => {
    const vrai = AbortSignal.timeout.bind(AbortSignal);
    const delai = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => vrai(ms / 1000));
    try {
      vi.resetModules();
      const { gscInspecterUrlDetaille, getGscCachedToken } = await import("../gsc-client");
      const f = vi.fn(() => new Promise((ok) => setTimeout(() => ok(JETON), 80)));
      const appelLent = gscInspecterUrlDetaille("https://axion-ia.com/fr", {
        fetchImpl: f as never,
      });
      expect(await appelLent).toEqual({ etat: "erreur", passager: true });
      expect(getGscCachedToken()).toBeNull();
      await vi.waitFor(() => expect(getGscCachedToken()?.token).toBe("AT"));
    } finally {
      delai.mockRestore();
    }
  });

  it.each(["le jeton", "l'inspection"])("Google muet sur %s : l'appel est coupé", async (quoi) => {
    const minuterie = new AbortController();
    const delai = vi.spyOn(AbortSignal, "timeout").mockReturnValue(minuterie.signal);
    try {
      vi.resetModules();
      const { gscInspecterUrlDetaille } = await import("../gsc-client");
      const muet = (_u: unknown, init?: RequestInit) =>
        new Promise((_ok, refuser) => {
          init?.signal?.addEventListener("abort", () => refuser(new Error("coupé")));
          queueMicrotask(() => minuterie.abort());
        });
      const f = vi.fn().mockImplementation(muet);
      if (quoi === "l'inspection") f.mockResolvedValueOnce(JETON);
      const r = gscInspecterUrlDetaille("https://axion-ia.com/fr", { fetchImpl: f as never });
      expect(await Promise.race([r, new Promise((ok) => setTimeout(ok, 1_000, "bloqué"))])).toEqual(
        { etat: "erreur", passager: true },
      );
      // Sous les 30 s laissées au worker pour s'arrêter.
      expect(Math.max(...delai.mock.calls.map(([ms]) => ms))).toBeLessThan(25_000);
    } finally {
      delai.mockRestore();
    }
  });
});
