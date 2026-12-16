import { describe, expect, it, vi } from "vitest";

import { FAMILLES_PRIVEES, prefixesPrives, sondePrives } from "../prives";
import { tacheSondes } from "../tache";

const JETON = "JETON-FACTICE-000";
const rep = (corps: string, init: ResponseInit = { status: 200 }) => new Response(corps, init);
const PRIVE = { "cache-control": "private, no-store, max-age=0" };

/** Fetcher : une réponse par famille (clé = début du chemin), 404 conforme sinon. */
function fetcherPar(
  reponses: Record<string, () => Response>,
  parDefaut: () => Response = () => rep("", { status: 404, headers: PRIVE }),
) {
  return vi.fn(async (u: string | URL | Request) => {
    const chemin = new URL(String(u)).pathname;
    const cle = Object.keys(reponses).find((k) => chemin.startsWith(k));
    return (cle ? reponses[cle] : parDefaut)!();
  }) as unknown as typeof fetch;
}

const env = { ADMIN_URL_PREFIX: "prefixe-factice" };

describe("sonde « espaces privés » (R1)", () => {
  it("couvre 7 familles, chacune par une URL à jeton FACTICE", () => {
    expect(FAMILLES_PRIVEES).toHaveLength(7);
    for (const f of FAMILLES_PRIVEES) {
      const chemin = f.chemin(JETON, env);
      expect(chemin === null || chemin.startsWith("/")).toBe(true);
    }
  });

  it("famille conforme (404 privé, 302 vers connexion, 200 + noindex) : rien à signaler", async () => {
    const f = fetcherPar({
      "/apporteur/": () =>
        rep("", { status: 302, headers: { ...PRIVE, location: "/fr/connexion" } }),
      "/formateur/": () =>
        rep("<html></html>", {
          status: 200,
          headers: { ...PRIVE, "x-robots-tag": "noindex, nofollow" },
        }),
      "/document/": () =>
        rep('<head><meta name="robots" content="noindex,nofollow"></head>', {
          status: 200,
          headers: PRIVE,
        }),
    });
    const r = await sondePrives({ fetcher: f, hote: "axion-ia.com", jeton: JETON, env, urls: [] });
    expect(r.statut).toBe("ok");
    expect(r.familles).toHaveLength(7);
    expect(r.familles.every((x) => x.statut === "ok")).toBe(true);
  });

  it("gabarit privé servi 200 sans noindex : motif GRAVE", async () => {
    const f = fetcherPar({
      "/apporteur/": () => rep("<html>dossier</html>", { status: 200, headers: PRIVE }),
    });
    const r = await sondePrives({ fetcher: f, hote: "axion-ia.com", jeton: JETON, env, urls: [] });
    expect(r.statut).toBe("grave");
    const fam = r.familles.find((x) => x.famille === "apporteur");
    expect(fam?.statut).toBe("grave");
    expect(fam?.motifs).toContain("indexable");
  });

  it("cf-cache-status: HIT sur une URL privée : motif GRAVE", async () => {
    const f = fetcherPar({
      "/formateur/": () =>
        rep("", { status: 404, headers: { ...PRIVE, "cf-cache-status": "HIT" } }),
    });
    const r = await sondePrives({ fetcher: f, hote: "axion-ia.com", jeton: JETON, env, urls: [] });
    expect(r.statut).toBe("grave");
    expect(r.familles.find((x) => x.famille === "formateur")?.motifs).toContain(
      "cache_partage_hit",
    );
  });

  it("200 noindex mais Cache-Control public : signalé (pas grave)", async () => {
    const f = fetcherPar({
      "/document/": () =>
        rep("", {
          status: 200,
          headers: { "x-robots-tag": "noindex", "cache-control": "public, s-maxage=3600" },
        }),
    });
    const r = await sondePrives({ fetcher: f, hote: "axion-ia.com", jeton: JETON, env, urls: [] });
    expect(r.statut).toBe("signale");
  });

  it("préfixe de console absent de l'environnement : famille « indisponible », jamais « ok »", async () => {
    const r = await sondePrives({
      fetcher: fetcherPar({}),
      hote: "axion-ia.com",
      jeton: JETON,
      env: {},
      urls: [],
    });
    expect(r.familles.find((x) => x.famille === "console")?.statut).toBe("indisponible");
  });

  it("un <loc> des plans qui commence par un préfixe privé : GRAVE, sans recopier l'URL", async () => {
    const urls = ["https://axion-ia.com/fr/blog", "https://axion-ia.com/apporteur/dossier/x"];
    const r = await sondePrives({
      fetcher: fetcherPar({}),
      hote: "axion-ia.com",
      jeton: JETON,
      env,
      urls,
    });
    expect(r.statut).toBe("grave");
    expect(r.plans.prefixesPrivesDansLesPlans).toBe(1);
    expect(JSON.stringify(r)).not.toContain("/apporteur/dossier/x");
  });

  it("pages publiques voisines (apporteur-affaires) : pas de faux positif", () => {
    const p = prefixesPrives(env);
    const ok = "/fr/apporteur-affaires";
    expect(p.some((x) => ok.startsWith(x))).toBe(false);
  });

  it("le résultat ne contient ni le jeton ni le préfixe de console", async () => {
    const r = await sondePrives({
      fetcher: fetcherPar({}),
      hote: "axion-ia.com",
      jeton: JETON,
      env,
      urls: [],
    });
    const json = JSON.stringify(r);
    expect(json).not.toContain(JETON);
    expect(json).not.toContain("prefixe-factice");
  });
});

describe("tacheSondes : la sonde « privés » est rangée dans le relevé", () => {
  it("ajoute `prives` au relevé et au statut", async () => {
    const upsert = vi.fn(async () => ({}));
    const f = vi.fn(async (u: string | URL | Request) => {
      const x = String(u);
      if (x.endsWith("/sitemap.xml")) return rep("<urlset></urlset>");
      return rep("", { status: 404, headers: PRIVE });
    }) as unknown as typeof fetch;
    const r = await tacheSondes({
      prisma: { contentGenConfig: { upsert } } as never,
      env: { SEO_SONDES_ENABLED: "true", ADMIN_URL_PREFIX: "prefixe-factice" },
      fetcher: f,
      pause: async () => {},
      lireCertificat: async () => null as never,
    });
    expect(r.issue).toBe("fait");
    if (r.issue === "fait") expect(r.statuts["prives"]).toBeDefined();
    const arg = upsert.mock.calls[0] as unknown as [{ update: { value: Record<string, unknown> } }];
    expect(arg[0].update.value["prives"]).toBeDefined();
  });
});
