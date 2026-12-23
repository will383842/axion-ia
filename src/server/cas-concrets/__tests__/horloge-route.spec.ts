/** Bout en bout : l'horloge parle à la VRAIE route interne du site (base, cache et pages simulés). */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  // Lue au chargement des modules du site : les canoniques en dépendent.
  process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
  return { lignes: new Map<string, unknown>() };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: {
      findMany: async () => [...h.lignes].map(([key, value]) => ({ key, value })),
      create: async ({ data }: { data: { key: string; value: unknown } }) => {
        h.lignes.set(data.key, data.value);
        return data;
      },
    },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  purgerToutEdge: async () => ({ purgee: true, configure: true }),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));

// eslint-disable-next-line no-restricted-imports
import { GET, POST } from "@/app/api/internal/cas-concrets/vagues/route";
import { CLE_CONTROLE, CLE_OUVERTURE_AUTO, cleVague } from "@/lib/cas-concrets/ouverture-etat";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";

import { CHEMIN_HUB, CHEMIN_PLAN, MENTIONS, type TypePage } from "../controle-en-ligne";
import { ROUTE_VAGUES, passerHorloge, type DepsHorloge } from "../horloge";

const ORIGINE = "https://axion-ia.com";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("horloge contre la route réelle", () => {
  it("contrôle à 07:30, ouvre la vague suivante à 08:00, la recontrôle et le dit", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "secret-de-test");
    vi.useFakeTimers({ toFake: ["Date"] });
    h.lignes.set(CLE_OUVERTURE_AUTO, { mode: "marche" });
    const suivante = VAGUES.find((v) => !v.publiee)!;
    const messages: string[] = [];
    const memoire = new Map<string, string>();

    type Etat = { ouvertes: { url: string; type: TypePage }[] };
    let vu: { lignes: number; etat: Etat } | undefined;
    const appeler = (init?: RequestInit) => {
      const requete = new Request(`${ORIGINE}${ROUTE_VAGUES}`, init) as never;
      return init?.method === "POST" ? POST(requete) : GET(requete);
    };
    const faux = (async (entree: string | URL, init?: RequestInit) => {
      const u = new URL(String(entree)).pathname;
      const avecVersion = (corps: string, status = 200) =>
        new Response(corps, { status, headers: { "x-axion-build-sha": "sha-1" } });
      if (u === ROUTE_VAGUES) {
        const r = await appeler(init);
        return avecVersion(await r.text(), r.status);
      }
      if (vu?.lignes !== h.lignes.size) {
        const r = await appeler({ headers: { "x-revalidate-secret": "secret-de-test" } });
        vu = { lignes: h.lignes.size, etat: (await r.json()) as Etat };
      }
      const etat = vu.etat;
      const ouvertes = new Map(etat.ouvertes.map((p) => [new URL(p.url).pathname, p]));
      if (u === CHEMIN_PLAN)
        return avecVersion(etat.ouvertes.map((p) => `<loc>${p.url}</loc>`).join(""));
      if (u === CHEMIN_HUB)
        return avecVersion([...ouvertes.keys()].map((p) => `<a href="${p}">x</a>`).join(""));
      const page = ouvertes.get(u);
      if (!page) return avecVersion("", 404);
      const noeud = page.type === "cas" ? "#webpage" : "#collectionpage";
      return avecVersion(
        `<link rel="canonical" href="${page.url}"/><h1>T</h1><p>${MENTIONS[page.type]}</p>` +
          `<script type="application/ld+json">{"@type":"WebPage","@id":"${page.url}${noeud}"}</script>`,
      );
    }) as typeof fetch;

    const deps: DepsHorloge = {
      base: ORIGINE,
      secret: "secret-de-test",
      vagues: VAGUES,
      fetch: faux,
      maintenant: () => new Date(),
      lireReglages: async () => [...h.lignes].map(([key, value]) => ({ key, value })),
      ecrireControle: async (c) => void h.lignes.set(CLE_CONTROLE, c),
      memoire: {
        lire: async (c) => memoire.get(c) ?? null,
        ecrire: async (c, v) => void memoire.set(c, v),
        reserver: async (c, v) => !memoire.has(c) && !!memoire.set(c, v),
        liberer: async (c) => void memoire.delete(c),
      },
      alerter: async (m) => !!messages.push(m),
    };

    // 24 décembre 2026 (pas le jour du plancher) : 07:30, 08:00 et 08:10 à Paris.
    for (const [heure, minute] of [
      [6, 30],
      [7, 0],
      [7, 10],
    ] as const) {
      vi.setSystemTime(new Date(Date.UTC(2026, 11, 24, heure, minute)));
      expect(await passerHorloge(deps)).not.toBe("route-absente");
    }
    expect(h.lignes.has(cleVague(suivante.nom))).toBe(true);
    expect((h.lignes.get(CLE_CONTROLE) as { vert: boolean; defauts: unknown[] }).defauts).toEqual(
      [],
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("ouverte");
    expect(messages[0]).toContain("tout est bon");
  });
});
