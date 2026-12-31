import { describe, expect, it, vi } from "vitest";

import { sondeCrux } from "../crux";
import { sondeExploration } from "../exploration";
import { sondeHttps } from "../https";
import { requeteBornee } from "../http";
import { sondeSafeBrowsing } from "../safe-browsing";
import { tacheSondes } from "../tache";
import { sondeVideo } from "../video";

const rep = (corps: string, init: ResponseInit = { status: 200 }) => new Response(corps, init);
const sansPause = async () => {};

describe("requête bornée", () => {
  it("rend « delai » quand la requête dépasse le délai court", async () => {
    const lent = ((_u: string, init?: RequestInit) =>
      new Promise((_r, rej) => {
        init?.signal?.addEventListener("abort", () => rej(new Error("abort")));
      })) as unknown as typeof fetch;
    const r = await requeteBornee(lent, "https://axion-ia.com/x", {}, 20);
    expect(r).toEqual({ ok: false, motif: "delai" });
  });
});

describe("CrUX", () => {
  it("clé absente : indisponible, jamais zéro, aucun appel", async () => {
    const f = vi.fn();
    const r = await sondeCrux({ cle: undefined, fetcher: f as never, pages: ["/fr"] });
    expect(r.statut).toBe("indisponible");
    expect(f).not.toHaveBeenCalled();
    expect(JSON.stringify(r)).not.toMatch(/"lcp":0/);
  });
  it("une page 404 (sans données) n'est pas un zéro ; un 5xx est signalé sans arrêter", async () => {
    const f = vi.fn(async (_u: string, init?: RequestInit) => {
      const b = JSON.parse(String(init?.body)) as { url?: string; origin?: string };
      if (b.url?.endsWith("/fr/audit")) return rep("{}", { status: 503 });
      if (b.url?.endsWith("/fr/contact")) return rep("{}", { status: 404 });
      return rep(
        JSON.stringify({
          record: {
            metrics: {
              largest_contentful_paint: { percentiles: { p75: 1700 } },
              interaction_to_next_paint: { percentiles: { p75: 90 } },
              cumulative_layout_shift: { percentiles: { p75: "0.00" } },
            },
          },
        }),
      );
    });
    const r = await sondeCrux({
      cle: "k",
      fetcher: f as never,
      pages: ["/fr", "/fr/audit", "/fr/contact"],
    });
    if (r.statut === "indisponible") throw new Error("attendu : lignes");
    expect(r.statut).toBe("signale");
    expect(r.lignes).toHaveLength(4); // 3 pages + origine
    expect(r.lignes.find((l) => l.cible === "/fr/audit")?.etat).toBe("erreur");
    const sans = r.lignes.find((l) => l.cible === "/fr/contact");
    expect(sans?.etat).toBe("sans_donnees");
    expect(sans?.lcp).toBeNull();
  });
});

describe("Safe Browsing", () => {
  it("clé absente : indisponible", async () => {
    const r = await sondeSafeBrowsing({
      cle: undefined,
      fetcher: vi.fn() as never,
      urls: ["https://axion-ia.com/fr"],
    });
    expect(r.statut).toBe("indisponible");
  });
  it("aucune URL à contrôler (sitemap illisible) : indisponible, jamais « ok »", async () => {
    const f = vi.fn();
    const r = await sondeSafeBrowsing({ cle: "k", fetcher: f as never, urls: [] });
    expect(r.statut).toBe("indisponible");
    expect(f).not.toHaveBeenCalled();
  });
  it("découpe en lots de 500 et signale une menace ; un lot en erreur n'est pas fatal", async () => {
    const urls = Array.from({ length: 1100 }, (_, i) => `https://axion-ia.com/fr/p${i}`);
    let n = 0;
    const f = vi.fn(async () => {
      n += 1;
      if (n === 2) return rep("{}", { status: 500 });
      return rep(
        n === 1
          ? JSON.stringify({ matches: [{ threat: { url: "https://axion-ia.com/fr/p3" } }] })
          : "{}",
      );
    });
    const r = await sondeSafeBrowsing({ cle: "k", fetcher: f as never, urls });
    expect(f).toHaveBeenCalledTimes(3);
    if (r.statut === "indisponible") throw new Error("attendu");
    expect(r.menaces).toBe(1);
    expect(r.lotsEnErreur).toBe(1);
    expect(r.statut).toBe("signale");
  });
});

describe("HTTPS", () => {
  const html = (c: string) =>
    rep(c, { status: 200, headers: { "strict-transport-security": "max-age=63072000" } });
  it("certificat proche de l'échéance, HSTS court et contenu mixte sont signalés", async () => {
    const f = vi.fn(async (u: string) =>
      u.endsWith("/fr")
        ? rep('<img src="http://cdn.example/a.png">', {
            status: 200,
            headers: { "strict-transport-security": "max-age=100" },
          })
        : html("<p>ok</p>"),
    );
    const r = await sondeHttps({
      fetcher: f as never,
      hote: "axion-ia.com",
      pages: ["/fr", "/fr/audit"],
      lireCertificat: async () => ({ finLe: new Date(Date.now() + 5 * 86_400_000) }),
    });
    expect(r.statut).toBe("signale");
    expect(r.certificatJoursRestants).toBeLessThanOrEqual(5);
    expect(r.hstsOk).toBe(false);
    expect(r.contenuMixte).toBe(1);
  });
  it("certificat illisible : indisponible pour ce point, pas un zéro", async () => {
    const r = await sondeHttps({
      fetcher: (async () => html("<p>ok</p>")) as never,
      hote: "axion-ia.com",
      pages: ["/fr"],
      lireCertificat: async () => null,
    });
    expect(r.certificatJoursRestants).toBeNull();
  });
  it("certificat illisible, HSTS bon, rien de mixte : signalé, jamais « ok »", async () => {
    const r = await sondeHttps({
      fetcher: (async () =>
        rep("<p>ok</p>", {
          status: 200,
          headers: { "strict-transport-security": "max-age=31536000" },
        })) as never,
      hote: "axion-ia.com",
      pages: ["/fr"],
      lireCertificat: async () => null,
    });
    expect(r.hstsOk).toBe(true);
    expect(r.contenuMixte).toBe(0);
    expect(r.statut).toBe("signale");
  });
  it("utilise l'horloge injectée pour l'échéance du certificat", async () => {
    const r = await sondeHttps({
      fetcher: (async () => html("<p>ok</p>")) as never,
      hote: "axion-ia.com",
      pages: ["/fr"],
      maintenant: () => new Date("2026-01-01T00:00:00Z"),
      lireCertificat: async () => ({ finLe: new Date("2026-01-11T00:00:00Z") }),
    });
    expect(r.certificatJoursRestants).toBe(10);
  });
});

describe("contrôle vidéo", () => {
  it("sitemap vidéo injoignable : indisponible", async () => {
    const r = await sondeVideo({
      fetcher: (async () => rep("", { status: 500 })) as never,
      hote: "axion-ia.com",
    });
    expect(r.statut).toBe("indisponible");
  });
  it("sitemap vidéo lisible mais sans ressource : indisponible, jamais « ok »", async () => {
    const r = await sondeVideo({
      fetcher: (async () => rep("<urlset></urlset>")) as never,
      hote: "axion-ia.com",
    });
    expect(r.statut).toBe("indisponible");
  });
  it("un HEAD refusé en 405 est recontrôlé en GET, pas compté cassé", async () => {
    const xml =
      "<urlset><url><video:video><video:content_loc>https://axion-ia.com/v/a.mp4</video:content_loc></video:video></url></urlset>";
    const f = vi.fn(async (u: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return rep("", { status: 405 });
      return u.endsWith(".mp4") ? rep("", { status: 200 }) : rep(xml);
    });
    const r = await sondeVideo({ fetcher: f as never, hote: "axion-ia.com" });
    if (r.statut === "indisponible") throw new Error("attendu");
    expect(r.casses).toBe(0);
  });
  it("plan en 404 (aucune vidéo publiée) : dit comme tel, pas « injoignable »", async () => {
    const lire = async (status: number) =>
      sondeVideo({ fetcher: (async () => rep("", { status })) as never, hote: "axion-ia.com" });
    expect(await lire(404)).toMatchObject({ motif: "plan vidéo en 404 : aucune vidéo publiée" });
    expect(await lire(500)).toMatchObject({ motif: "sitemap vidéo injoignable" });
  });
  it("une vidéo en 404 est signalée", async () => {
    const xml =
      "<urlset><url><video:video><video:content_loc>https://axion-ia.com/v/a.mp4</video:content_loc><video:thumbnail_loc>https://axion-ia.com/v/a.jpg</video:thumbnail_loc></video:video></url></urlset>";
    const f = vi.fn(async (u: string, init?: RequestInit) =>
      init?.method === "HEAD" ? rep("", { status: u.endsWith(".mp4") ? 404 : 200 }) : rep(xml),
    );
    const r = await sondeVideo({ fetcher: f as never, hote: "axion-ia.com" });
    if (r.statut === "indisponible") throw new Error("attendu");
    expect(r.statut).toBe("signale");
    expect(r.casses).toBe(1);
    expect(r.controlees).toBe(2);
  });
});

describe("exploration maison", () => {
  it("statut, canonique et noindex ; un 5xx est signalé, pas fatal", async () => {
    const f = vi.fn(async (u: string) => {
      if (u.endsWith("/a")) return rep("<html></html>", { status: 503 });
      if (u.endsWith("/b"))
        return rep(
          '<meta name="robots" content="noindex"><link rel="canonical" href="https://axion-ia.com/fr/b">',
        );
      if (u.endsWith("/c"))
        return rep('<link rel="canonical" href="https://axion-ia.com/fr/autre">');
      return rep('<link rel="canonical" href="https://axion-ia.com/fr/d">');
    });
    const r = await sondeExploration({
      fetcher: f as never,
      hote: "axion-ia.com",
      chemins: ["/fr/a", "/fr/b", "/fr/c", "/fr/d"],
      pause: sansPause,
    });
    expect(r.explorees).toBe(4);
    expect(r.erreursServeur).toBe(1);
    expect(r.noindex).toBe(1);
    expect(r.canoniqueDifferente).toBe(1);
    expect(r.statut).toBe("signale");
  });
});

describe("tâche sondes", () => {
  const prismaFictif = () => {
    const upsert = vi.fn(async () => ({}));
    return {
      upsert,
      prisma: { contentGenConfig: { upsert, findUnique: async () => null } } as never,
    };
  };
  it("éteinte par défaut : saute sans aucun appel réseau", async () => {
    const f = vi.fn();
    const { prisma, upsert } = prismaFictif();
    const r = await tacheSondes({ prisma, env: {}, fetcher: f as never, pause: sansPause });
    expect(r).toEqual({ issue: "saute", motif: "sondes_eteintes" });
    expect(f).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });
  it("allumée sans clés : CrUX et Safe Browsing « indisponible », le reste tourne, résultat écrit", async () => {
    const f = vi.fn(async () => rep("<html></html>"));
    const { prisma, upsert } = prismaFictif();
    const r = await tacheSondes({
      prisma,
      env: { SEO_SONDES_ENABLED: "true" },
      fetcher: f as never,
      pause: sansPause,
      lireCertificat: async () => null,
    });
    expect(r.issue).toBe("fait");
    expect(upsert).toHaveBeenCalledTimes(1);
    const valeur = (
      upsert.mock.calls[0] as unknown as [{ create: { value: Record<string, { statut: string }> } }]
    )[0].create.value;
    expect(valeur["crux"]?.statut).toBe("indisponible");
    expect(valeur["safeBrowsing"]?.statut).toBe("indisponible");
  });
  it("une sonde qui lève ne tue pas les autres", async () => {
    const f = vi.fn(async () => {
      throw new Error("boum");
    });
    const { prisma } = prismaFictif();
    const r = await tacheSondes({
      prisma,
      env: { SEO_SONDES_ENABLED: "true", CRUX_API_KEY: "k" },
      fetcher: f as never,
      pause: sansPause,
      lireCertificat: async () => null,
    });
    expect(r.issue).toBe("fait");
  });
  it("historique CrUX : aucune série en données et une en erreur, le dernier relevé n'est pas écrasé", async () => {
    const f = vi.fn(async (url: string) => {
      if (String(url).includes("chromeuxreport")) throw new Error("boum");
      return rep("<html></html>");
    });
    const upsert = vi.fn(async () => ({}));
    const prisma = {
      contentGenConfig: { upsert, findUnique: vi.fn(async () => null) },
    } as never;
    const r = await tacheSondes({
      prisma,
      env: { SEO_SONDES_ENABLED: "true", CRUX_API_KEY: "k" },
      fetcher: f as never,
      pause: sansPause,
      lireCertificat: async () => null,
    });
    expect(r.issue).toBe("fait");
    const cles = (upsert.mock.calls as unknown as [{ where: { key: string } }][]).map(
      (c) => c[0].where.key,
    );
    expect(cles).not.toContain("seo_crux_historique");
    expect(cles).toContain("seo_sondes_dernier");
  });
  it("historique CrUX : panne partielle, la série en erreur garde ses points du dernier relevé", async () => {
    const point = { semaine: "2026-12-01", lcp: 1200, inp: 80, cls: 0.01 };
    const ancien = {
      releveLe: "2026-11-01T00:00:00.000Z",
      series: [{ cible: "origine", formFactor: "PHONE", etat: "donnees", points: [point] }],
    };
    const f = vi.fn(async (url: string, init?: { body?: string }) => {
      if (!String(url).includes("queryHistoryRecord")) return rep("<html></html>");
      const corps = JSON.parse(init?.body ?? "{}") as { origin?: string; formFactor?: string };
      if (corps.origin && corps.formFactor === "PHONE") throw new Error("boum");
      return new Response(
        JSON.stringify({
          record: {
            metrics: { largest_contentful_paint: { percentilesTimeseries: { p75s: [1000] } } },
            collectionPeriods: [{ lastDate: { year: 2026, month: 12, day: 8 } }],
          },
        }),
        { status: 200 },
      );
    });
    const upsert = vi.fn(async () => ({}));
    const prisma = {
      contentGenConfig: {
        upsert,
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
          where.key === "seo_crux_historique" ? { value: ancien } : null,
        ),
      },
    } as never;
    await tacheSondes({
      prisma,
      env: { SEO_SONDES_ENABLED: "true", CRUX_API_KEY: "k" },
      fetcher: f as never,
      pause: sansPause,
      lireCertificat: async () => null,
      maintenant: () => new Date("2026-12-16T07:00:00Z"),
    });
    const appel = (
      upsert.mock.calls as unknown as [
        {
          where: { key: string };
          update: {
            value: {
              series: Array<{ cible: string; formFactor: string; etat: string; points: unknown[] }>;
            };
          };
        },
      ][]
    ).find((c) => c[0].where.key === "seo_crux_historique");
    const serie = appel?.[0].update.value.series.find(
      (x) => x.cible === "origine" && x.formFactor === "PHONE",
    );
    expect(serie?.etat).toBe("donnees");
    expect(serie?.points).toEqual([point]);
  });

  it("historique CrUX : une panne d'écriture de l'historique ne fait pas perdre le relevé du jour", async () => {
    const f = vi.fn(async (url: string) => {
      if (!String(url).includes("queryHistoryRecord")) return rep("<html></html>");
      return new Response(
        JSON.stringify({
          record: {
            metrics: { largest_contentful_paint: { percentilesTimeseries: { p75s: [1000] } } },
            collectionPeriods: [{ lastDate: { year: 2026, month: 12, day: 8 } }],
          },
        }),
        { status: 200 },
      );
    });
    const upsert = vi.fn(async ({ where }: { where: { key: string } }) => {
      if (where.key === "seo_crux_historique") throw new Error("base indisponible");
      return {};
    });
    const prisma = {
      contentGenConfig: { upsert, findUnique: vi.fn(async () => null) },
    } as never;
    const r = await tacheSondes({
      prisma,
      env: { SEO_SONDES_ENABLED: "true", CRUX_API_KEY: "k" },
      fetcher: f as never,
      pause: sansPause,
      lireCertificat: async () => null,
      maintenant: () => new Date("2026-12-16T07:00:00Z"),
    });
    const cles = (upsert.mock.calls as unknown as [{ where: { key: string } }][]).map(
      (c) => c[0].where.key,
    );
    expect(cles).toContain("seo_sondes_dernier");
    expect(r.issue).toBe("fait");
    expect(r.issue === "fait" ? r.statuts["cruxHistorique"] : null).toBe("erreur");
  });
});
