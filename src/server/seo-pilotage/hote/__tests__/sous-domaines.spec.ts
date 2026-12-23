import { describe, expect, it, vi } from "vitest";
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
      resoudre: async () => true,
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
