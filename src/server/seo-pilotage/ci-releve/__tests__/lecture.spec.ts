/**
 * R12 — contrôles de la CI lus dans l'outil. Fixtures INVENTÉES (aucune donnée réelle) ; un faux
 * `fetch` répond selon l'URL. On vérifie : statuts, compteurs, dates, « indisponible » jamais vert,
 * et qu'aucun texte d'annotation ni jeton ne ressort.
 */
import { describe, expect, it } from "vitest";

import {
  CONTROLES_GITHUB,
  lireControlesCi,
  releverControleGitHub,
  releverControlesCi,
  releverSentryRelease,
  viderCacheControlesCi,
  type Dependances,
  type LigneControle,
} from "../lecture";
import { construireFeuAccessibilite } from "../../lecture-unique/feux-sante";

const MAINTENANT = new Date("2026-12-16T10:00:00Z");
const JETON_GH = "jeton-github-invente";
const JETON_SENTRY = "jeton-sentry-invente";

type Route = (url: string) => { status: number; corps: unknown } | undefined;

function faux(routes: Route[], vues: string[] = [], entetes: Array<Record<string, string>> = []) {
  return (async (url: string, init: RequestInit) => {
    vues.push(url);
    entetes.push((init.headers ?? {}) as Record<string, string>);
    for (const r of routes) {
      const rep = r(url);
      if (rep) return new Response(JSON.stringify(rep.corps), { status: rep.status });
    }
    return new Response("{}", { status: 404 });
  }) as Dependances["fetch"];
}

const runs = (ids: number[]) => ({ workflow_runs: ids.map((id) => ({ id })) });
const job = (o: Partial<Record<string, unknown>>) => ({
  id: 900,
  name: "A11y axe-core WCAG 2.2 AA vs prod (15 pages, lecture seule)",
  conclusion: "success",
  completed_at: "2026-12-16T06:20:00Z",
  head_sha: "abcdef1234567890",
  steps: [{ conclusion: "success" }],
  ...o,
});
const ALLUME = { SEO_CONTROLES_CI: "true" };
const AXE = CONTROLES_GITHUB.find((c) => c.cle === "axe")!;
const LHCI = CONTROLES_GITHUB.find((c) => c.cle === "lhci")!;
const LYCHEE = CONTROLES_GITHUB.find((c) => c.cle === "lychee")!;

const deps = (fetch: Dependances["fetch"], env: Record<string, string> = {}): Dependances => ({
  fetch,
  env,
  maintenant: MAINTENANT,
});

describe("R12 : contrôle GitHub", () => {
  it("passage réussi : ok, daté, commit court, compteurs d'annotations sans leur texte", async () => {
    const r = await releverControleGitHub(
      AXE,
      deps(
        faux([
          (u) =>
            u.includes("/workflows/nightly.yml/runs")
              ? { status: 200, corps: runs([1]) }
              : undefined,
          (u) =>
            u.includes("/runs/1/jobs") ? { status: 200, corps: { jobs: [job({})] } } : undefined,
          (u) =>
            u.includes("/check-runs/900/annotations")
              ? {
                  status: 200,
                  corps: [
                    { annotation_level: "warning", message: "texte-secret-de-rapport" },
                    { annotation_level: "notice", message: "x" },
                  ],
                }
              : undefined,
        ]),
      ),
    );
    expect(r.etat).toBe("ok");
    expect(r.date).toBe("2026-12-16T06:20:00Z");
    expect(r.sha).toBe("abcdef1");
    expect(r.constat).toMatch(/0 erreur, 1 avertissement/);
    expect(JSON.stringify(r)).not.toContain("texte-secret-de-rapport");
  });

  it("lhci sauté (pas de mise en ligne) : on remonte au passage précédent où il a tourné", async () => {
    const vues: string[] = [];
    const r = await releverControleGitHub(
      LHCI,
      deps(
        faux(
          [
            (u) =>
              u.includes("lighthouse-prod.yml/runs")
                ? { status: 200, corps: runs([5, 4]) }
                : undefined,
            (u) =>
              u.includes("/runs/5/jobs")
                ? {
                    status: 200,
                    corps: {
                      jobs: [
                        job({ name: "Lighthouse CI post-deploy gate", conclusion: "skipped" }),
                      ],
                    },
                  }
                : undefined,
            (u) =>
              u.includes("/runs/4/jobs")
                ? {
                    status: 200,
                    corps: {
                      jobs: [
                        job({
                          id: 901,
                          name: "Lighthouse CI post-deploy gate",
                          conclusion: "failure",
                          steps: [{ conclusion: "success" }, { conclusion: "failure" }],
                        }),
                      ],
                    },
                  }
                : undefined,
            (u) =>
              u.includes("/check-runs/901/annotations")
                ? {
                    status: 200,
                    corps: [{ annotation_level: "failure" }, { annotation_level: "failure" }],
                  }
                : undefined,
          ],
          vues,
        ),
      ),
    );
    expect(r.etat).toBe("echec");
    expect(r.constat).toMatch(/1 étape en échec/);
    expect(r.constat).toMatch(/2 erreurs/);
    expect(vues.some((u) => u.includes("branch=main&status=completed"))).toBe(true);
  });

  const lychee = (annotations: unknown[] | null, conclusion = "success") =>
    releverControleGitHub(
      LYCHEE,
      deps(
        faux([
          (u) =>
            u.includes("liens-casses.yml/runs") ? { status: 200, corps: runs([7]) } : undefined,
          (u) =>
            u.includes("/runs/7/jobs")
              ? {
                  status: 200,
                  corps: { jobs: [job({ name: "Liens cassés · site en ligne", conclusion })] },
                }
              : undefined,
          (u) =>
            annotations !== null && u.includes("/check-runs/900/annotations")
              ? { status: 200, corps: annotations }
              : undefined,
        ]),
      ),
    );
  const compte = (casses: number, enErreur = 0, refus = 0, delais = 0) => ({
    annotation_level: casses > 0 ? "warning" : "notice",
    message: `liens-casses=${casses} adresses=812 pages=41 pages-en-erreur=${enErreur} refus=${refus} delais=${delais}`,
  });

  it("liens cassés : le nombre est écrit, et le feu n'est pas vert", async () => {
    const r = await lychee([
      { annotation_level: "notice", message: "Summary report available at: texte-secret" },
      compte(12, 1, 3, 2),
    ]);
    expect(r.etat).toBe("echec");
    expect(r.constat).toBe(
      "12 liens cassés sur 812 adresses trouvées dans 41 pages ; 1 page du plan ne répond pas ; 3 liens refusés par un autre site, à ouvrir à la main ; 2 adresses non vérifiées (trop lentes).",
    );
    expect((await lychee([compte(0, 1)])).etat).toBe("echec");
  });

  it("aucun lien cassé : vert, avec le nombre d'adresses contrôlées", async () => {
    const r = await lychee([compte(0)]);
    expect(r.etat).toBe("ok");
    expect(r.constat).toBe("Aucun lien cassé sur 812 adresses trouvées dans 41 pages.");
  });

  it.each([
    ["annotations non lues", null],
    ["aucune annotation de compte", [{ annotation_level: "notice", message: "Summary report" }]],
    ["compte d'une autre forme", [{ annotation_level: "notice", message: "liens-casses=0" }]],
    ["message absent", [{ annotation_level: "notice" }]],
  ])("passage réussi mais %s : indisponible, jamais « aucun lien cassé »", async (_n, a) => {
    const r = await lychee(a);
    expect(r.etat).toBe("indisponible");
    expect(r.constat).not.toMatch(/Aucun lien/);
  });

  it("panne de l'outil : en échec, et le dit", async () => {
    const r = await lychee(
      [{ annotation_level: "failure", message: "Lychee s'est arrêté" }],
      "failure",
    );
    expect(r.etat).toBe("echec");
    expect(r.constat).toContain("Les liens n'ont pas été contrôlés.");
    expect(r.constat).not.toMatch(/Aucun lien/);
  });

  it.each([
    ["quota épuisé (429)", 429, /quota/],
    ["accès refusé (403)", 403, /accès refusé/],
    ["jeton invalide (401)", 401, /accès refusé/],
    ["erreur serveur", 500, /HTTP 500/],
  ])("%s : indisponible, jamais vert", async (_n, status, motif) => {
    const r = await releverControleGitHub(AXE, deps(faux([() => ({ status, corps: {} })])));
    expect(r.etat).toBe("indisponible");
    expect(r.date).toBeNull();
    expect(r.constat).toMatch(motif);
  });

  it.each([
    ["compteur à zéro", { "x-ratelimit-remaining": "0" }, /quota/, /refusé/],
    ["attente demandée", { "retry-after": "60" }, /quota/, /refusé/],
    ["quota restant", { "x-ratelimit-remaining": "42" }, /accès refusé/, /quota/],
  ])("403, %s : la vraie cause est dite", async (_n, headers, attendu, interdit) => {
    const refus = (async () =>
      new Response("{}", { status: 403, headers })) as Dependances["fetch"];
    const r = await releverControleGitHub(AXE, deps(refus));
    expect(r.etat).toBe("indisponible");
    expect(r.constat).toMatch(attendu);
    expect(r.constat).not.toMatch(interdit);
  });

  it("job jamais trouvé sur les derniers passages : indisponible", async () => {
    const r = await releverControleGitHub(
      AXE,
      deps(
        faux([
          (u) => (u.includes("/runs?") ? { status: 200, corps: runs([1, 2]) } : undefined),
          (u) =>
            u.includes("/jobs")
              ? { status: 200, corps: { jobs: [job({ name: "Autre job" })] } }
              : undefined,
        ]),
      ),
    );
    expect(r.etat).toBe("indisponible");
  });

  it("le jeton GitHub, posé, part en en-tête seulement (jamais dans l'URL ni le résultat)", async () => {
    const vues: string[] = [];
    const entetes: Array<Record<string, string>> = [];
    const r = await releverControleGitHub(
      AXE,
      deps(faux([() => ({ status: 200, corps: runs([]) })], vues, entetes), {
        GITHUB_READ_TOKEN: JETON_GH,
      }),
    );
    expect(entetes[0]?.["Authorization"]).toBe(`Bearer ${JETON_GH}`);
    expect(vues.join(" ")).not.toContain(JETON_GH);
    expect(JSON.stringify(r)).not.toContain(JETON_GH);
  });
});

describe("R12 : Sentry, erreurs nouvelles sur la release", () => {
  const ENV = {
    SENTRY_READ_TOKEN: JETON_SENTRY,
    SENTRY_ORG_SLUG: "org-inventee",
    BUILD_SHA: "1234567890abcdef",
  };

  it("compte les erreurs vues pour la première fois sur BUILD_SHA", async () => {
    const vues: string[] = [];
    const r = await releverSentryRelease(
      deps(
        faux([() => ({ status: 200, corps: [{ title: "titre-prive" }, { title: "y" }] })], vues),
        ENV,
      ),
    );
    expect(r.etat).toBe("echec");
    expect(r.constat).toBe("2 erreurs nouvelles sur cette version.");
    expect(r.sha).toBe("1234567");
    expect(r.date).toBe(MAINTENANT.toISOString());
    expect(decodeURIComponent(vues[0]!)).toContain("firstRelease:1234567890abcdef");
    expect(JSON.stringify(r)).not.toMatch(/titre-prive|jeton-sentry/);
  });

  it("aucune erreur nouvelle : ok", async () => {
    const r = await releverSentryRelease(deps(faux([() => ({ status: 200, corps: [] })]), ENV));
    expect(r.etat).toBe("ok");
  });

  it("dans l'image de production, la release vient de SENTRY_RELEASE (BUILD_SHA absent)", async () => {
    const vues: string[] = [];
    const r = await releverSentryRelease(
      deps(faux([() => ({ status: 200, corps: [] })], vues), {
        SENTRY_READ_TOKEN: JETON_SENTRY,
        SENTRY_ORG_SLUG: "org-inventee",
        SENTRY_RELEASE: "abcdef1234567890",
      }),
    );
    expect(r.etat).toBe("ok");
    expect(r.sha).toBe("abcdef1");
    expect(decodeURIComponent(vues[0]!)).toContain("firstRelease:abcdef1234567890");
  });

  it.each([
    [
      "sans jeton de lecture (le jeton de build ne compte pas)",
      { ...ENV, SENTRY_READ_TOKEN: "", SENTRY_AUTH_TOKEN: "x" },
    ],
    ["sans organisation", { ...ENV, SENTRY_ORG_SLUG: "" }],
    ["release de développement", { ...ENV, BUILD_SHA: "dev" }],
  ])("%s : indisponible, aucun appel", async (_n, env) => {
    const vues: string[] = [];
    const r = await releverSentryRelease(
      deps(faux([() => ({ status: 200, corps: [] })], vues), env),
    );
    expect(r.etat).toBe("indisponible");
    expect(vues).toEqual([]);
    // Le constat est lu à l'écran : aucun nom de variable.
    expect(r.constat).toMatch(/^Non branché : /);
    expect(r.constat).not.toMatch(/[A-Z]+_[A-Z]+/);
  });
});

describe("R12 : les quatre lignes et le cache", () => {
  it("quatre lignes dans l'ordre, même si tout est illisible", async () => {
    const lignes = await releverControlesCi(deps(faux([() => ({ status: 500, corps: {} })])));
    expect(lignes.map((l) => l.cle)).toEqual(["lhci", "axe", "lychee", "sentry"]);
    expect(lignes.every((l) => l.etat === "indisponible")).toBe(true);
  });

  it("relevé gardé 30 min (quota anonyme de GitHub), relu au-delà", async () => {
    viderCacheControlesCi();
    const vues: string[] = [];
    const f = faux([() => ({ status: 500, corps: {} })], vues);
    await lireControlesCi(deps(f, ALLUME));
    const n = vues.length;
    await lireControlesCi({
      ...deps(f, ALLUME),
      maintenant: new Date(MAINTENANT.getTime() + 29 * 60_000),
    });
    expect(vues.length).toBe(n);
    await lireControlesCi({
      ...deps(f, ALLUME),
      maintenant: new Date(MAINTENANT.getTime() + 31 * 60_000),
    });
    expect(vues.length).toBeGreaterThan(n);
    viderCacheControlesCi();
  });
});

describe("R12 : feu Santé « Accessibilité »", () => {
  const axe = (o: Partial<LigneControle>): LigneControle[] => [
    {
      cle: "axe",
      titre: "axe",
      etat: "ok",
      date: "2026-12-16T06:20:00Z",
      sha: "abcdef1",
      constat: "Réussi.",
      ...o,
    },
  ];
  const iso = MAINTENANT.toISOString();

  it("non chargé : pas de feu ; illisible : indisponible", () => {
    expect(construireFeuAccessibilite(undefined, iso)).toBeNull();
    expect(construireFeuAccessibilite(null, iso)?.etat).toBe("indisponible");
  });

  it("axe réussi récent : ok ; en échec : alerte ; vieux de plus de 3 jours : périmé", () => {
    expect(construireFeuAccessibilite(axe({}), iso)?.etat).toBe("ok");
    expect(construireFeuAccessibilite(axe({ etat: "echec" }), iso)?.etat).toBe("alerte");
    expect(construireFeuAccessibilite(axe({ date: "2026-12-10T06:00:00Z" }), iso)?.etat).toBe(
      "perime",
    );
    expect(construireFeuAccessibilite(axe({ etat: "indisponible", date: null }), iso)?.etat).toBe(
      "indisponible",
    );
  });
});

describe("R12 : drapeau et source non branchée", () => {
  it.each([[{}], [{ SEO_CONTROLES_CI: "1" }], [{ SEO_CONTROLES_CI: "TRUE" }]])(
    "drapeau éteint (%o) : aucune ligne, aucun appel",
    async (env) => {
      viderCacheControlesCi();
      const vues: string[] = [];
      const lignes = await lireControlesCi(deps(faux([], vues), env as Record<string, string>));
      expect(lignes).toEqual([]);
      expect(vues).toEqual([]);
      expect(construireFeuAccessibilite(lignes, MAINTENANT.toISOString())).toBeNull();
    },
  );

  it("workflow introuvable (404) : « Non branché », sans erreur", async () => {
    const r = await releverControleGitHub(AXE, deps(faux([])));
    expect(r.etat).toBe("indisponible");
    expect(r.constat).toMatch(/^Non branché/);
  });

  it("Sentry sans jeton : « Non branché »", async () => {
    const r = await releverSentryRelease(deps(faux([])));
    expect(r.constat).toMatch(/^Non branché/);
  });

  it("Lighthouse : le commit du workflow n'est pas celui mesuré, il n'est pas affiché", async () => {
    const r = await releverControleGitHub(
      LHCI,
      deps(
        faux([
          (u) =>
            u.includes("lighthouse-prod.yml/runs") ? { status: 200, corps: runs([1]) } : undefined,
          (u) =>
            u.includes("/runs/1/jobs")
              ? {
                  status: 200,
                  corps: { jobs: [job({ name: "Lighthouse CI post-deploy gate" })] },
                }
              : undefined,
        ]),
      ),
    );
    expect(r.etat).toBe("ok");
    expect(r.sha).toBeNull();
  });
});
