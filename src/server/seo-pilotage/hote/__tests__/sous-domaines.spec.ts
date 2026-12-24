import { describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({ isole: false, muet: false, vide: false }));
vi.mock("@sentry/nextjs", () => ({
  withIsolationScope: async (f: (s: { clearBreadcrumbs(): void }) => Promise<unknown>) => {
    sentry.isole = true;
    try {
      return await f({ clearBreadcrumbs: () => void (sentry.vide = true) });
    } finally {
      sentry.isole = false;
    }
  },
  suppressTracing: async (f: () => Promise<unknown>) => {
    sentry.muet = true;
    try {
      return await f();
    } finally {
      sentry.muet = false;
    }
  },
}));
import { texteBorne } from "../../sondes/http";
import { etapeSousDomaines, lireNomsCertificats, type DepsSousDomaines } from "../sous-domaines";

const T = new Date("2026-12-23T08:00:00Z");
const crt = JSON.stringify([
  { name_value: "a.exemple.fr\n*.exemple.fr\nexemple.fr" },
  { name_value: "B.exemple.fr\nmechant.autre.fr\nexemple.fr.autre.fr" },
]);

function faux(valeur: unknown = null) {
  const upsert = vi.fn(async (_a: unknown) => ({}));
  return {
    upsert,
    prisma: {
      contentGenConfig: { findUnique: async () => (valeur ? { value: valeur } : null), upsert },
    } as unknown as DepsSousDomaines["prisma"],
  };
}
const fetchImpl = (async (u: string | URL) => {
  const url = String(u);
  if (url.startsWith("https://crt.sh")) return new Response(crt);
  if (url.startsWith("https://a.exemple.fr/robots.txt"))
    return new Response("User-agent: *\nDisallow: /");
  return new Response("<html></html>", { status: 200 });
}) as typeof fetch;
const lirePage = async (nom: string, _ip: string, chemin: string) =>
  fetchImpl(`https://${nom}${chemin}`);
const PUBLIQUE = async () => ["93.184.215.14"];

describe("sous-domaines (R17)", () => {
  it("ne garde que les noms du domaine ; repli puis indisponible", async () => {
    expect(await lireNomsCertificats("exemple.fr", fetchImpl)).toEqual([
      "a.exemple.fr",
      "b.exemple.fr",
    ]);
    const repli = (async (u: string | URL) =>
      String(u).includes("crt.sh")
        ? new Response("", { status: 502 })
        : new Response(JSON.stringify([{ dns_names: ["c.exemple.fr"] }]))) as typeof fetch;
    expect(await lireNomsCertificats("exemple.fr", repli)).toEqual(["c.exemple.fr"]);
    const panne = (async () => new Response("", { status: 500 })) as typeof fetch;
    expect(await lireNomsCertificats("exemple.fr", panne)).toBeNull();
  });

  it("classe chaque nom et n'écrit que dans la base", async () => {
    const f = faux();
    await etapeSousDomaines("exemple.fr", {
      prisma: f.prisma,
      env: { HOTE_SOUS_DOMAINES_VOULUS: "a" },
      maintenant: T,
      fetchImpl,
      lirePage,
      resoudre: PUBLIQUE,
    });
    const v = (f.upsert.mock.calls[0]?.[0] as { create: { value: unknown } }).create.value;
    expect(v).toMatchObject({
      etat: "ok",
      releveLe: "2026-12-23",
      noms: [
        { nom: "a.exemple.fr", voulu: true, protection: "disallow" },
        { nom: "b.exemple.fr", voulu: false, protection: "expose" },
      ],
    });
  });

  it("mensuel ; source en panne = la liste précédente est gardée", async () => {
    const recent = faux({ etat: "ok", releveLe: "2026-12-01", noms: [] });
    const f = vi.fn(fetchImpl);
    await etapeSousDomaines("exemple.fr", {
      prisma: recent.prisma,
      env: {},
      maintenant: T,
      fetchImpl: f,
    });
    expect(f).not.toHaveBeenCalled();
    const noms = [{ nom: "a.exemple.fr", voulu: null, protection: "expose" }];
    const vieux = faux({ etat: "ok", releveLe: "2026-11-01", noms });
    await etapeSousDomaines("exemple.fr", {
      prisma: vieux.prisma,
      env: {},
      maintenant: T,
      fetchImpl: (async () => new Response("", { status: 500 })) as typeof fetch,
    });
    expect(
      (vieux.upsert.mock.calls[0]?.[0] as { update: { value: unknown } }).update.value,
    ).toMatchObject({ etat: "indisponible", releveLe: "2026-11-01", noms });
  });
});

describe("repli Cert Spotter (relecture 377)", () => {
  const repli = (pages: Record<string, unknown[] | number>) =>
    (async (u: string | URL) => {
      const url = new URL(String(u));
      if (url.hostname === "crt.sh") return new Response("", { status: 502 });
      const p = pages[url.searchParams.get("after") ?? ""] ?? [];
      return typeof p === "number"
        ? new Response("", { status: p })
        : new Response(JSON.stringify(p));
    }) as typeof fetch;

  it("lit toutes les pages : la première ne porte que les plus anciens certificats", async () => {
    const f = repli({
      "": [{ id: "1", dns_names: ["vieux.exemple.fr"] }],
      "1": [{ id: "2", dns_names: ["neuf.exemple.fr"] }],
    });
    expect(await lireNomsCertificats("exemple.fr", f)).toEqual([
      "neuf.exemple.fr",
      "vieux.exemple.fr",
    ]);
  });

  it("une page suivante en quota : indisponible, jamais une liste partielle", async () => {
    const f = repli({ "": [{ id: "1", dns_names: ["vieux.exemple.fr"] }], "1": 429 });
    expect(await lireNomsCertificats("exemple.fr", f)).toBeNull();
  });
});

const valeurEcrite = (f: ReturnType<typeof faux>): Record<string, unknown> =>
  (f.upsert.mock.calls[0]?.[0] as { update: { value: Record<string, unknown> } }).update.value;
const sources = (crtsh: unknown, spotter: unknown = []) =>
  (async (u: string | URL) => {
    const url = new URL(String(u));
    if (url.hostname === "crt.sh") return new Response(JSON.stringify(crtsh));
    return new Response(JSON.stringify(url.searchParams.get("after") ? [] : spotter));
  }) as typeof fetch;
const lancer = (f: ReturnType<typeof faux>, plus: Partial<DepsSousDomaines>) =>
  etapeSousDomaines("exemple.fr", {
    prisma: f.prisma,
    env: {},
    maintenant: T,
    fetchImpl,
    lirePage,
    resoudre: PUBLIQUE,
    ...plus,
  });

describe("audit de sécurité (H1 à H6)", () => {
  it("H1 : lit par morceaux et coupe au plafond, sans tout charger", async () => {
    let tires = 0;
    let annule = false;
    const sansFin = () =>
      new Response(
        new ReadableStream<Uint8Array>({
          pull(c) {
            tires += 1;
            if (tires > 1000) c.close();
            else c.enqueue(new Uint8Array(100_000).fill(97));
          },
          cancel() {
            annule = true;
          },
        }),
      );
    expect(await texteBorne(sansFin(), 500_000)).toHaveLength(500_000);
    expect(tires).toBeLessThan(10);
    expect(annule).toBe(true);
    tires = 0;
    const geant = (async () => sansFin()) as typeof fetch;
    expect(await lireNomsCertificats("exemple.fr", geant)).toBeNull();
    expect(tires).toBeLessThan(200);
  });

  it("H2 : les requêtes vers les sous-domaines passent hors de Sentry", async () => {
    const vus: boolean[] = [];
    await lancer(faux(), {
      lirePage: async (nom, ip, chemin) => {
        vus.push(sentry.isole && sentry.muet && sentry.vide);
        return lirePage(nom, ip, chemin);
      },
      resoudre: async () => {
        vus.push(sentry.isole && sentry.muet && sentry.vide);
        return ["93.184.215.14"];
      },
    });
    expect(vus.length).toBeGreaterThan(2);
    expect(vus.every(Boolean)).toBe(true);
  });

  it.each([
    "127.0.0.1",
    "10.0.0.8",
    "172.20.1.1",
    "192.168.1.1",
    "169.254.169.254",
    "0.0.0.0",
    "100.64.0.1",
    "::1",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "64:ff9b::7f00:1",
  ])("H3 : adresse %s refusée, aucune connexion", async (ip) => {
    const f = faux();
    const lire = vi.fn(lirePage);
    await lancer(f, { lirePage: lire, resoudre: async () => ["93.184.215.14", ip] });
    expect(lire).not.toHaveBeenCalled();
    expect(valeurEcrite(f)["noms"]).toMatchObject([
      { protection: "adresse_privee" },
      { protection: "adresse_privee" },
    ]);
  });

  it("H3 : la connexion vise l'adresse vérifiée", async () => {
    const vues = new Set<string>();
    await lancer(faux(), {
      lirePage: async (nom, ip, chemin) => {
        vues.add(ip);
        return lirePage(nom, ip, chemin);
      },
      resoudre: async () => ["2606:2800:21f:cb07:6820:80da:af6b:8b2c"],
    });
    expect([...vues]).toEqual(["2606:2800:21f:cb07:6820:80da:af6b:8b2c"]);
  });

  it("H4 : zéro nom = indisponible, ancien relevé gardé, seconde source essayée", async () => {
    expect(
      await lireNomsCertificats("exemple.fr", sources([], [{ dns_names: ["c.exemple.fr"] }])),
    ).toEqual(["c.exemple.fr"]);
    const noms = [{ nom: "a.exemple.fr", voulu: null, protection: "expose" }];
    const f = faux({ etat: "ok", releveLe: "2026-11-01", noms });
    await lancer(f, { fetchImpl: sources([]) });
    expect(valeurEcrite(f)).toMatchObject({ etat: "indisponible", releveLe: "2026-11-01", noms });
  });

  it("H5 : au-delà de 50, le total est gardé", async () => {
    const f = faux();
    const liste = Array.from({ length: 60 }, (_, i) => ({ name_value: `n${i}.exemple.fr` }));
    await lancer(f, { fetchImpl: sources(liste), resoudre: async () => [] });
    expect(valeurEcrite(f)["total"]).toBe(60);
    expect(valeurEcrite(f)["noms"]).toHaveLength(50);
  });

  it("H6 : éléments mal formés ignorés ; rien d'exploitable = indisponible", async () => {
    const mixte = sources([null, 3, "x", { name_value: 7 }, { name_value: "a.exemple.fr" }]);
    expect(await lireNomsCertificats("exemple.fr", mixte)).toEqual(["a.exemple.fr"]);
    const casse = sources([null], [null, { dns_names: "a.exemple.fr" }, { dns_names: [null] }]);
    const f = faux();
    await lancer(f, { fetchImpl: casse });
    expect(
      (f.upsert.mock.calls[0]?.[0] as { update: { value: unknown } }).update.value,
    ).toMatchObject({ etat: "indisponible" });
  });
});
