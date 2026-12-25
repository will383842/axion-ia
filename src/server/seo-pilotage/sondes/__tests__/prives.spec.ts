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
const HOTE = "axion-ia.com";
const CONNEXION = { ...PRIVE, location: "/fr/connexion" };

/** Réponses conformes de base : console → connexion, api → 401, plans lisibles et propres. */
function conformes(
  plus: Record<string, () => Response> = {},
  locs: string[] = ["https://axion-ia.com/fr/blog"],
) {
  return fetcherPar({
    "/sitemap-index.xml": () =>
      rep(
        `<sitemapindex><sitemap><loc>https://${HOTE}/sitemaps/a.xml</loc></sitemap></sitemapindex>`,
      ),
    "/sitemaps/a.xml": () =>
      rep(`<urlset>${locs.map((l) => `<url><loc>${l}</loc></url>`).join("")}</urlset>`),
    "/fr/prefixe-factice": () => rep("", { status: 302, headers: CONNEXION }),
    "/api/admin/embeddings-health": () => rep("{}", { status: 401, headers: PRIVE }),
    ...plus,
  });
}
const sonder = (f: typeof fetch, e: Record<string, string> = env) =>
  sondePrives({ fetcher: f, hote: HOTE, jeton: JETON, env: e });

describe("sonde « espaces privés » (R1)", () => {
  it("couvre les familles en fr ET en, chacune par une URL à jeton FACTICE", () => {
    const noms = FAMILLES_PRIVEES.map((f) => f.famille);
    for (const n of ["console", "api", "questionnaire", "questionnaire_en", "portail_en"]) {
      expect(noms).toContain(n);
    }
    for (const f of FAMILLES_PRIVEES) {
      const chemin = f.chemin(JETON, env);
      expect(chemin === null || chemin.startsWith("/")).toBe(true);
    }
    const q = FAMILLES_PRIVEES.find((f) => f.famille === "questionnaire_en")!;
    expect(q.chemin(JETON, env)).toBe(`/en/questionnaire/${JETON}`);
  });

  it("console : sonde la page /fr/<prefixe> elle-même, et exige la connexion", () => {
    const c = FAMILLES_PRIVEES.find((f) => f.famille === "console")!;
    expect(c.chemin(JETON, env)).toBe("/fr/prefixe-factice");
    expect(c.exigeConnexion).toBe(true);
  });

  it("tout conforme : 'ok', plans lus, dates par famille", async () => {
    const r = await sonder(conformes());
    expect(r.statut).toBe("ok");
    expect(r.familles.every((x) => x.statut === "ok" || x.statut === "signale")).toBe(true);
    expect(r.familles.filter((x) => x.statut !== "ok")).toEqual([]);
    expect(r.plans).toMatchObject({ plansLus: 1, plansTotal: 1, controles: 1 });
    for (const x of r.familles) expect(Number.isNaN(Date.parse(x.releveLe))).toBe(false);
  });

  it("console : 200 + noindex = GRAVE (seule une redirection vers la connexion est ok)", async () => {
    const f = conformes({
      "/fr/prefixe-factice": () =>
        rep("<html></html>", { status: 200, headers: { ...PRIVE, "x-robots-tag": "noindex" } }),
    });
    const r = await sonder(f);
    expect(r.statut).toBe("grave");
    expect(r.familles.find((x) => x.famille === "console")?.statut).toBe("grave");
  });

  it("api : 401 ok, 403 (défi Cloudflare) indisponible, 200 GRAVE", async () => {
    const api = async (status: number, corps = "") => {
      const r = await sonder(
        conformes({
          "/api/admin/embeddings-health": () => rep(corps, { status, headers: PRIVE }),
        }),
      );
      return { r, fam: r.familles.find((x) => x.famille === "api") };
    };
    expect((await api(401, "{}")).fam?.statut).toBe("ok");
    const refus = await api(403);
    expect(refus.fam?.statut).toBe("indisponible");
    expect(refus.fam?.motifs).toEqual(["refus_403"]);
    expect(refus.r.statut).toBe("indisponible");
    const ouvert = await api(200, "{}");
    expect(ouvert.fam?.statut).toBe("grave");
    expect(ouvert.r.statut).toBe("grave");
  });

  it("redirection temporaire vers la connexion sans Cache-Control : conforme ; publique ou 301 : signalée", async () => {
    const consoleAvec = async (status: number, headers: Record<string, string>) => {
      const r = await sonder(
        conformes({
          "/fr/prefixe-factice": () =>
            rep("", { status, headers: { location: "/fr/connexion", ...headers } }),
        }),
      );
      return r.familles.find((x) => x.famille === "console");
    };
    expect((await consoleAvec(302, {}))?.statut).toBe("ok");
    expect((await consoleAvec(307, {}))?.statut).toBe("ok");
    expect((await consoleAvec(302, { "cache-control": "public, max-age=60" }))?.motifs).toEqual([
      "cache_non_prive",
    ]);
    expect((await consoleAvec(301, {}))?.motifs).toEqual(["cache_non_prive"]);
    expect((await consoleAvec(302, { "cf-cache-status": "HIT" }))?.statut).toBe("grave");
  });

  it("statut global : une famille indisponible → 'indisponible', jamais 'ok'", async () => {
    const r = await sonder(conformes(), {});
    expect(r.familles.find((x) => x.famille === "console")?.statut).toBe("indisponible");
    expect(r.statut).toBe("indisponible");
  });

  it("statut global : 0 adresse de plan contrôlée → 'indisponible'", async () => {
    const r = await sonder(conformes({}, []));
    expect(r.plans.controles).toBe(0);
    expect(r.statut).toBe("indisponible");
  });

  it("plans : lit TOUS les plans enfants (<loc> des plans seulement) ; lecture partielle = indisponible", async () => {
    const index =
      "<sitemapindex>" +
      [1, 2, 3, 4, 5, 6, 7]
        .map((i) => `<sitemap><loc>https://${HOTE}/sitemaps/p${i}.xml</loc></sitemap>`)
        .join("") +
      "</sitemapindex>";
    const plan = (i: number) =>
      `<urlset><url><loc>https://${HOTE}/fr/page-${i}</loc><xhtml:link href="https://${HOTE}/apporteur/x"/></url></urlset>`;
    const f = vi.fn(async (u: string | URL | Request) => {
      const c = new URL(String(u)).pathname;
      if (c === "/sitemap-index.xml") return rep(index);
      const m = /^\/sitemaps\/p(\d)\.xml$/.exec(c);
      if (m) return m[1] === "7" ? rep("", { status: 500 }) : rep(plan(Number(m[1])));
      if (c.startsWith("/fr/prefixe-factice")) return rep("", { status: 302, headers: CONNEXION });
      if (c.startsWith("/api/admin/")) return rep("", { status: 401, headers: PRIVE });
      return rep("", { status: 404, headers: PRIVE });
    }) as unknown as typeof fetch;
    const r = await sonder(f);
    expect(r.plans).toMatchObject({ plansLus: 6, plansTotal: 7, controles: 6 });
    expect(r.plans.prefixesPrivesDansLesPlans).toBe(0);
    expect(r.statut).toBe("indisponible");
  });

  it("cache : HIT, MISS, EXPIRED, STALE, UPDATING, REVALIDATED = GRAVE ; DYNAMIC/BYPASS/absent conformes", async () => {
    for (const v of ["HIT", "MISS", "EXPIRED", "STALE", "UPDATING", "REVALIDATED"]) {
      const f = conformes({
        "/formateur/": () => rep("", { status: 404, headers: { ...PRIVE, "cf-cache-status": v } }),
      });
      const r = await sonder(f);
      expect(r.statut, v).toBe("grave");
      expect(r.familles.find((x) => x.famille === "formateur")?.motifs).toContain(
        "cache_partage_hit",
      );
    }
    for (const v of ["DYNAMIC", "BYPASS"]) {
      const f = conformes({
        "/formateur/": () => rep("", { status: 404, headers: { ...PRIVE, "cf-cache-status": v } }),
      });
      expect((await sonder(f)).statut, v).toBe("ok");
    }
  });

  it("404 avec Cache-Control public ou absent : au moins 'signale'", async () => {
    const f = conformes({
      "/formateur/": () =>
        rep("", { status: 404, headers: { "cache-control": "public, max-age=600" } }),
    });
    const r = await sonder(f);
    expect(r.familles.find((x) => x.famille === "formateur")?.statut).toBe("signale");
    expect(r.statut).toBe("signale");
  });

  it("redirection vers une cible inattendue : 'signale'", async () => {
    const f = conformes({
      "/apporteur/": () =>
        rep("", { status: 302, headers: { ...PRIVE, location: "https://autre.example/x" } }),
    });
    const r = await sonder(f);
    const fam = r.familles.find((x) => x.famille === "apporteur");
    expect(fam?.statut).toBe("signale");
    expect(fam?.motifs).toContain("redirection_inattendue");
  });

  it("301 en → fr, MISS et sans Cache-Control : 'ok' (comportement attendu du proxy)", async () => {
    const f = conformes({
      "/en/questionnaire/": () =>
        rep("", {
          status: 301,
          headers: { location: `/fr/questionnaire/${JETON}`, "cf-cache-status": "MISS" },
        }),
    });
    const r = await sonder(f);
    const fam = r.familles.find((x) => x.famille === "questionnaire_en");
    expect(fam?.statut).toBe("ok");
    expect(fam?.motifs).toEqual([]);
    expect(r.statut).toBe("ok");
  });

  it("302/307/308 en → fr servis MISS : GRAVE (seul le 301 est exempté)", async () => {
    for (const status of [302, 307, 308]) {
      const f = conformes({
        "/en/questionnaire/": () =>
          rep("", {
            status,
            headers: { location: `/fr/questionnaire/${JETON}`, "cf-cache-status": "MISS" },
          }),
      });
      const fam = (await sonder(f)).familles.find((x) => x.famille === "questionnaire_en");
      expect(fam?.statut, String(status)).toBe("grave");
    }
  });

  it("console : 302 vers la connexion servi HIT = GRAVE", async () => {
    const f = conformes({
      "/fr/prefixe-factice": () =>
        rep("", { status: 302, headers: { ...CONNEXION, "cf-cache-status": "HIT" } }),
    });
    const r = await sonder(f);
    const fam = r.familles.find((x) => x.famille === "console");
    expect(fam?.statut).toBe("grave");
    expect(fam?.motifs).toContain("cache_partage_hit");
    expect(r.statut).toBe("grave");
  });

  it("redirection vers la connexion servie MISS (famille fr) : GRAVE", async () => {
    const f = conformes({
      "/apporteur/": () =>
        rep("", { status: 301, headers: { location: "/fr/connexion", "cf-cache-status": "MISS" } }),
    });
    expect((await sonder(f)).familles.find((x) => x.famille === "apporteur")?.statut).toBe("grave");
  });

  it("questionnaire client hors [locale] : trois familles à jeton facture, préfixe en plan = GRAVE", async () => {
    const attendus: Record<string, string> = {
      questionnaire_client: `/questionnaire/${JETON}/${JETON}`,
      questionnaire_preaudit: `/questionnaire/preaudit/${JETON}/${JETON}`,
      questionnaire_rappels: `/questionnaire/rappels/${JETON}/${JETON}`,
    };
    for (const [nom, chemin] of Object.entries(attendus)) {
      expect(FAMILLES_PRIVEES.find((f) => f.famille === nom)?.chemin(JETON, env), nom).toBe(chemin);
      const f = conformes({
        [chemin]: () => rep("<html>dossier</html>", { status: 200, headers: PRIVE }),
      });
      const fam = (await sonder(f)).familles.find((x) => x.famille === nom);
      expect(fam?.statut, nom).toBe("grave");
      expect(fam?.motifs, nom).toContain("indexable");
    }
    expect(prefixesPrives(env)).toContain("/questionnaire/");
    const r = await sonder(
      conformes({}, [
        "https://axion-ia.com/fr/blog",
        "https://axion-ia.com/questionnaire/preaudit/x",
      ]),
    );
    expect(r.plans.prefixesPrivesDansLesPlans).toBe(1);
    expect(r.statut).toBe("grave");
  });

  it("redirection vers une autre cible, MISS sans Cache-Control : toujours signalée", async () => {
    const f = conformes({
      // famille fr redirigée vers /fr/ : cible non attendue (seules les familles en y ont droit)
      "/fr/questionnaire/": () =>
        rep("", { status: 301, headers: { location: "/fr/blog", "cf-cache-status": "MISS" } }),
      "/en/portail/": () =>
        rep("", {
          status: 301,
          headers: { location: "https://autre.example/fr/x", "cf-cache-status": "MISS" },
        }),
    });
    const r = await sonder(f);
    for (const nom of ["questionnaire", "portail_en"]) {
      const fam = r.familles.find((x) => x.famille === nom);
      expect(fam?.statut, nom).toBe("grave");
      expect(fam?.motifs, nom).toEqual(
        expect.arrayContaining(["cache_partage_hit", "cache_non_prive", "redirection_inattendue"]),
      );
    }
    expect(r.statut).toBe("grave");
  });

  it("noindex reconnu : X-Robots-Tag none, meta dans les deux ordres, name=googlebot", async () => {
    const corps = [
      '<meta name="robots" content="noindex">',
      '<meta content="noindex, nofollow" name="robots">',
      '<meta name="googlebot" content="noindex">',
      '<meta content="none" name="googlebot">',
    ];
    for (const c of corps) {
      const f = conformes({
        "/document/": () => rep(`<head>${c}</head>`, { status: 200, headers: PRIVE }),
      });
      expect((await sonder(f)).statut, c).toBe("ok");
    }
    const f = conformes({
      "/document/": () => rep("", { status: 200, headers: { ...PRIVE, "x-robots-tag": "none" } }),
    });
    expect((await sonder(f)).statut).toBe("ok");
  });

  it("max-image-preview:none ne vaut pas noindex : la page privée reste signalée", async () => {
    const f = conformes({
      "/document/": () =>
        rep('<head><meta name="robots" content="max-image-preview:none"></head>', {
          status: 200,
          headers: { ...PRIVE, "x-robots-tag": "max-video-preview: none" },
        }),
    });
    expect((await sonder(f)).statut).toBe("grave");
  });

  it("gabarit privé servi 200 sans noindex : motif GRAVE", async () => {
    const f = conformes({
      "/apporteur/": () => rep("<html>dossier</html>", { status: 200, headers: PRIVE }),
    });
    const r = await sonder(f);
    expect(r.statut).toBe("grave");
    expect(r.familles.find((x) => x.famille === "apporteur")?.motifs).toContain("indexable");
  });

  it("200 noindex mais Cache-Control public : signalé (pas grave)", async () => {
    const f = conformes({
      "/document/": () =>
        rep("", {
          status: 200,
          headers: { "x-robots-tag": "noindex", "cache-control": "public, s-maxage=3600" },
        }),
    });
    expect((await sonder(f)).statut).toBe("signale");
  });

  it("un <loc> des plans qui commence par un préfixe privé : GRAVE, sans recopier l'URL", async () => {
    const r = await sonder(
      conformes({}, ["https://axion-ia.com/fr/blog", "https://axion-ia.com/apporteur/dossier/x"]),
    );
    expect(r.statut).toBe("grave");
    expect(r.plans.prefixesPrivesDansLesPlans).toBe(1);
    expect(JSON.stringify(r)).not.toContain("/apporteur/dossier/x");
  });

  it("pages publiques voisines (apporteur-affaires) : pas de faux positif", () => {
    const p = prefixesPrives(env);
    expect(p.some((x) => "/fr/apporteur-affaires".startsWith(x))).toBe(false);
  });

  it("le résultat ne contient ni le jeton ni le préfixe de console", async () => {
    const json = JSON.stringify(await sonder(conformes()));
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
      prisma: { contentGenConfig: { upsert, findUnique: async () => null } } as never,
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
