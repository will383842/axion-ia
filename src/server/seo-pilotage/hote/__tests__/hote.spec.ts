import { describe, expect, it, vi } from "vitest";
import { verifierConnexion } from "../connexion";
import { verifierDns } from "../dns";
import { lirePropriete } from "../propriete";
import { verifierRedirections } from "../redirections";
import { agentsBloques, comparerRobots } from "../robots-txt";
import { etatGlobal, tacheHote } from "../tache";

const ATTENDU = "User-Agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://axion-ia.com/s.xml\n";

describe("robots-txt", () => {
  it("les lignes ajoutées par Cloudflare (Content-Signal) ne sont pas un blocage", () => {
    const servi = `# Cloudflare\nUser-agent: *\nContent-Signal: search=yes, ai-train=no\nAllow: /\nDisallow: /api/\n`;
    expect(agentsBloques(servi)).toEqual([]);
    expect(comparerRobots(servi, ATTENDU).ajoutees).toContain(
      "content-signal: search=yes, ai-train=no",
    );
  });
  it("un groupe nommé qui ferme tout est un blocage, y compris Googlebot", () => {
    const servi = `${ATTENDU}\nUser-agent: Googlebot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /fr\n`;
    expect(agentsBloques(servi)).toEqual(["Googlebot", "ClaudeBot"]);
  });
  it("une directive attendue absente est signalée", () => {
    expect(comparerRobots("User-agent: *\nAllow: /\n", ATTENDU).manquantes).toContain(
      "disallow: /api/",
    );
  });
});

describe("dns / connexion / redirections / propriété", () => {
  it("DNS : panne = indisponible, aucune adresse = écart", async () => {
    const panne = () => Promise.reject(Object.assign(new Error("x"), { code: "ESERVFAIL" }));
    expect((await verifierDns("h", { a: panne, aaaa: panne })).etat).toBe("indisponible");
    const vide = () => Promise.reject(Object.assign(new Error("x"), { code: "ENODATA" }));
    expect((await verifierDns("h", { a: vide, aaaa: vide })).etat).toBe("ecart");
    expect((await verifierDns("h", { a: async () => ["1.1.1.1"], aaaa: vide })).etat).toBe("ok");
  });
  it("connexion : 200 ok, 503 écart, réseau indisponible", async () => {
    const tls = async () => 30;
    expect(
      (await verifierConnexion("h", { tls, head: async () => ({ statut: 200, ms: 5 }) })).etat,
    ).toBe("ok");
    expect(
      (await verifierConnexion("h", { tls, head: async () => ({ statut: 503, ms: 5 }) })).etat,
    ).toBe("ecart");
    expect((await verifierConnexion("h", { tls: () => Promise.reject(new Error("x")) })).etat).toBe(
      "indisponible",
    );
  });
  it("redirections : un seul 301 vers l'apex ; une chaîne (302) est un écart", async () => {
    const bon = async (u: string) => ({
      statut: 301,
      location: u.startsWith("http://") ? "https://axion-ia.com/fr" : "https://axion-ia.com/fr",
    });
    expect(await verifierRedirections("axion-ia.com", bon)).toEqual({
      httpVersHttps: { etat: "ok" },
      wwwVersApex: { etat: "ok" },
      httpWwwVersApex: { etat: "ok" },
    });
    const chaine = async () => ({ statut: 302, location: "https://www.axion-ia.com/fr" });
    expect((await verifierRedirections("axion-ia.com", chaine)).httpVersHttps).toEqual({
      etat: "ecart",
      motif: "statut",
    });
  });
  describe("http://www : un passage par https://www est admis (HSTS), rien d'autre", () => {
    const APEX = "https://axion-ia.com/fr";
    const WWW = "https://www.axion-ia.com/fr";
    const lire = (sauts: Record<string, [number, string | null]>) => async (u: string) => {
      const [statut, location] = sauts[u] ?? [301, APEX];
      return { statut, location };
    };
    const etat = async (sauts: Record<string, [number, string | null]>) =>
      (await verifierRedirections("axion-ia.com", lire(sauts))).httpWwwVersApex;
    const HTTP_WWW = "http://www.axion-ia.com/fr";
    it.each([
      ["un seul 301 vers le domaine nu", { [HTTP_WWW]: [301, APEX] }],
      ["301 vers https://www, puis 301", { [HTTP_WWW]: [301, WWW], [WWW]: [301, APEX] }],
    ] as Array<[string, Record<string, [number, string]>]>)("ok : %s", async (_n, sauts) => {
      expect(await etat(sauts)).toEqual({ etat: "ok" });
    });
    it.each([
      ["302 au premier saut", { [HTTP_WWW]: [302, WWW] }, "statut"],
      ["302 au second", { [HTTP_WWW]: [301, WWW], [WWW]: [302, APEX] }, "statut"],
      ["https://www sert la page", { [HTTP_WWW]: [301, WWW], [WWW]: [200, null] }, "statut"],
      ["boucle", { [HTTP_WWW]: [301, WWW], [WWW]: [301, HTTP_WWW] }, "destination"],
      ["boucle sur soi", { [HTTP_WWW]: [301, HTTP_WWW] }, "destination"],
      [
        "un saut de plus",
        { [HTTP_WWW]: [301, WWW], [WWW]: [301, "http://axion-ia.com/fr"] },
        "destination",
      ],
      ["mauvaise page", { [HTTP_WWW]: [301, "https://www.axion-ia.com/"] }, "destination"],
      ["autre domaine", { [HTTP_WWW]: [301, "https://ailleurs.example/fr"] }, "destination"],
    ] as Array<[string, Record<string, [number, string | null]>, string]>)(
      "écart : %s",
      async (_n, sauts, motif) => {
        expect(await etat(sauts)).toEqual({ etat: "ecart", motif });
      },
    );
    it("second saut injoignable : indisponible, jamais un écart", async () => {
      const r = await verifierRedirections("axion-ia.com", async (u) => {
        if (u === WWW) throw new Error("réseau");
        return { statut: 301, location: u === HTTP_WWW ? WWW : APEX };
      });
      expect(r.httpWwwVersApex).toEqual({ etat: "indisponible" });
    });
    it("http://domaine nu : le passage par www reste refusé", async () => {
      const r = await verifierRedirections(
        "axion-ia.com",
        lire({ "http://axion-ia.com/fr": [301, WWW] }),
      );
      expect(r.httpVersHttps).toEqual({ etat: "ecart", motif: "destination" });
    });
  });
  it("propriété : droit lu, propriété absente = écart, jeton refusé = indisponible", async () => {
    const env = {
      GSC_PROPERTY_URL: "sc-domain:axion-ia.com",
      GSC_OAUTH_CLIENT_ID: "i",
      GSC_OAUTH_CLIENT_SECRET: "s",
      GSC_OAUTH_REFRESH_TOKEN: "r",
    };
    const rep = (siteEntry: unknown) =>
      vi.fn(async (u: string | URL | Request) =>
        String(u).includes("oauth2")
          ? new Response(JSON.stringify({ access_token: "t" }))
          : new Response(JSON.stringify({ siteEntry })),
      ) as unknown as typeof fetch;
    expect(
      await lirePropriete({
        env,
        fetchImpl: rep([{ siteUrl: "sc-domain:axion-ia.com", permissionLevel: "siteOwner" }]),
      }),
    ).toEqual({ etat: "ok", permissionLevel: "siteOwner" });
    expect((await lirePropriete({ env, fetchImpl: rep([]) })).etat).toBe("ecart");
    expect(
      (
        await lirePropriete({
          env,
          fetchImpl: (async () => new Response("", { status: 401 })) as unknown as typeof fetch,
        })
      ).etat,
    ).toBe("indisponible");
    expect((await lirePropriete({ env: {} })).etat).toBe("indisponible");
  });
});

describe("tache hote", () => {
  it("éteinte par défaut : saute sans aucune lecture", async () => {
    const upsert = vi.fn();
    const fetchImpl = vi.fn();
    const r = await tacheHote({
      prisma: { contentGenConfig: { upsert } } as never,
      env: {},
      fetchImpl: fetchImpl as never,
    });
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(upsert).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("robots.txt avec GPTBot bloqué (Cloudflare) = écart, instantané écrit dans seo:hote", async () => {
    const upsert = vi.fn();
    const servi = `${ATTENDU}\nUser-agent: GPTBot\nDisallow: /\n`;
    const fetchImpl = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = String(u);
      if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "t" }));
      if (url.includes("webmasters")) return new Response(JSON.stringify({ siteEntry: [] }));
      if (url.endsWith("/robots.txt")) return new Response(servi);
      return new Response("", { status: init?.method === "HEAD" ? 200 : 200 });
    }) as unknown as typeof fetch;
    const r = await tacheHote({
      prisma: { contentGenConfig: { upsert } } as never,
      env: { HOTE_ENABLED: "true" },
      fetchImpl,
      attendu: async () => ATTENDU,
      dns: { a: async () => ["1.1.1.1"], aaaa: async () => [] },
      connexion: { tls: async () => 10, head: async () => ({ statut: 200, ms: 5 }) },
      redirection: async () => ({ statut: 301, location: "https://axion-ia.com/fr" }),
      domaine: { ns: async () => [], caa: async () => [], emetteur: async () => null },
    });
    expect(r).toEqual({ issue: "fait", etat: "ecart" });
    const arg = upsert.mock.calls[0]![0] as {
      where: { key: string };
      update: { value: { robots: unknown } };
    };
    expect(arg.where.key).toBe("seo:hote");
    expect(arg.update.value.robots).toMatchObject({ etat: "ecart", robotsBloques: ["GPTBot"] });
  });
  it.each([undefined, "true"])(
    "R17 : HOTE_ENABLED seul ne lit aucun sous-domaine (interrupteur propre : %s)",
    async (v) => {
      const urls: string[] = [];
      await tacheHote({
        prisma: {
          contentGenConfig: { findUnique: async () => null, upsert: vi.fn(async () => ({})) },
        } as never,
        env: { HOTE_ENABLED: "true", ...(v ? { HOTE_SOUS_DOMAINES_ENABLED: v } : {}) },
        fetchImpl: (async (u: string | URL | Request) => {
          urls.push(String(u));
          return new Response("[]", { status: 200 });
        }) as unknown as typeof fetch,
        attendu: async () => ATTENDU,
        dns: { a: async () => ["1.1.1.1"], aaaa: async () => [] },
        connexion: { tls: async () => 10, head: async () => ({ statut: 200, ms: 5 }) },
        redirection: async () => ({ statut: 301, location: "https://axion-ia.com/fr" }),
        domaine: { ns: async () => [], caa: async () => [], emetteur: async () => null },
        sousDomaines: { resoudre: async () => [] },
      });
      expect(urls.some((u) => u.startsWith("https://crt.sh"))).toBe(v === "true");
    },
  );
  it("etatGlobal : un écart l'emporte sur indisponible", () => {
    const ok = { etat: "ok" } as const;
    expect(
      etatGlobal({
        robots: { etat: "indisponible" },
        dns: { etat: "ecart", motif: "aucune_adresse" },
        connexion: { etat: "indisponible" },
        redirections: { httpVersHttps: ok, wwwVersApex: ok },
        propriete: { etat: "indisponible" },
      }),
    ).toBe("ecart");
  });
});
