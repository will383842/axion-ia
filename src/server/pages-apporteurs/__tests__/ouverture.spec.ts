/** Ouvrir et réconcilier, par la route interne : base, cache de Next et purge simulés. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: new Map<string, unknown>(),
  panne: false,
  creations: 0,
  revalidations: [] as string[],
  purges: 0,
  purgeRatee: false,
  journal: [] as Array<Record<string, unknown>>,
  journalEnPanne: false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (h.journalEnPanne) throw new Error("journal en panne");
        h.journal.push(data);
      },
    },
    setting: {
      findMany: async ({ where }: { where: { key: { startsWith: string } } }) => {
        if (h.panne) throw new Error("base en panne");
        return [...h.lignes]
          .filter(([k]) => k.startsWith(where.key.startsWith))
          .map(([key, value]) => ({ key, value }));
      },
      // Une seule instruction : tout ou rien.
      createMany: async ({
        data,
        skipDuplicates,
      }: {
        data: Array<{ key: string; value: unknown }>;
        skipDuplicates?: boolean;
      }) => {
        expect(skipDuplicates).toBeUndefined();
        if (data.some((d) => h.lignes.has(d.key)))
          throw Object.assign(new Error("doublon"), { code: "P2002" });
        for (const d of data) h.lignes.set(d.key, d.value);
        h.creations++;
        return { count: data.length };
      },
    },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => h.revalidations.push(p) }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  purgerToutEdge: async () => {
    h.purges++;
    return { purgee: !h.purgeRatee, configure: true };
  },
}));
// Une page de droit redevient « non relue » : la règle reste éprouvée quand toutes le sont pour de vrai.
vi.mock("@/features/pages-apporteurs/interrupteurs", async (original) => {
  const m = await original<typeof import("@/features/pages-apporteurs/interrupteurs")>();
  return {
    ...m,
    DROIT_VERIFIE: m.DROIT_VERIFIE.filter((r) => r.slug !== "vdi-ou-apporteur-d-affaires"),
  };
});
// Aucune page n'est interdite aujourd'hui : on en interdit une ici pour que la règle reste éprouvée.
vi.mock("@/features/pages-apporteurs/vagues/config", async (original) => {
  const m = await original<typeof import("@/features/pages-apporteurs/vagues/config")>();
  const interdite = "primes-et-challenges-apporteur-d-affaires";
  return {
    ...m,
    JAMAIS_OUVERTES: [interdite],
    VAGUES_PAGES: m.VAGUES_PAGES.map((v) => ({
      ...v,
      slugs: v.slugs.filter((s) => s !== interdite),
    })),
  };
});
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));

// eslint-disable-next-line no-restricted-imports
import { GET, POST } from "@/app/api/internal/pages-apporteurs/vagues/route";
import { PAGES_OUVERTES } from "@/features/pages-apporteurs/interrupteurs";
import { VAGUES_PAGES } from "@/features/pages-apporteurs/vagues/config";
import {
  CLE_CONTROLE,
  CLE_DEPART,
  CLE_GOOGLE,
  CLE_OUVERTURE_AUTO,
  cleDePage,
} from "@/features/pages-apporteurs/vagues/etat";
import { oublierPages } from "@/features/pages-apporteurs/vagues/etat-effectif";

import { contratActif, etatOuverturePages, ouvrirProchainePages } from "../ouverture";

const PRIMES = "primes-et-challenges-apporteur-d-affaires";
// 10 h à Paris.
const MAINTENANT = new Date("2027-03-02T09:00:00.000Z");
const controle = {
  debut: "2027-03-02T07:30:00.000Z",
  fin: "2027-03-02T07:35:00.000Z",
  sha: "abc",
  vert: true,
  derniereVague: "plancher",
  pages: 13,
  defauts: [],
};
const google = {
  jour: "2027-03-02",
  etat: "ok",
  derniereReussite: "2027-03-02",
  pages: Object.fromEntries(
    PAGES_OUVERTES.map((s) => [s, { verdict: "PASS", passage: "2027-03-01T00:00:00Z" }]),
  ),
};
const requete = (method: "GET" | "POST", corps?: unknown, secret: string | null = "s3cret") =>
  new Request("http://site/api/internal/pages-apporteurs/vagues", {
    method,
    headers: secret === null ? {} : { "x-revalidate-secret": secret },
    ...(corps ? { body: JSON.stringify(corps) } : {}),
  }) as unknown as Parameters<typeof POST>[0];

beforeEach(() => {
  h.lignes = new Map<string, unknown>([
    [CLE_DEPART, { le: "2027-02-01T09:00:00.000Z" }],
    [CLE_CONTROLE, controle],
    [CLE_GOOGLE, google],
  ]);
  h.panne = false;
  h.creations = 0;
  h.revalidations = [];
  h.purges = 0;
  h.purgeRatee = false;
  h.journal = [];
  h.journalEnPanne = false;
  oublierPages();
  vi.stubEnv("REVALIDATE_SECRET", "s3cret");
  vi.stubEnv("BUILD_SHA", "abc");
  vi.stubEnv("NEXT_PUBLIC_SENTRY_RELEASE", "");
  vi.stubEnv("APPORTEURS_CONTRAT_2_11", "true");
  vi.stubEnv("APPORTEURS_CONTRAT_2_12", "");
  vi.stubEnv("APPORTEURS_CONTRAT_2_13", "true");
  vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
});

describe("ouvrir", () => {
  it("laisse une trace dans le journal ; un journal en panne n'empêche rien", async () => {
    const r = (await ouvrirProchainePages(MAINTENANT)) as { slugs: string[] };
    expect(h.journal).toHaveLength(1);
    expect(h.journal[0]).toMatchObject({
      action: "apporteurs_pages.vague_ouverte",
      changes: { vague: "vague-2", pages: r.slugs.length, google: "mesure" },
    });

    for (const s of r.slugs) h.lignes.delete(cleDePage(s));
    oublierPages();
    h.journalEnPanne = true;
    expect(await ouvrirProchainePages(MAINTENANT)).toMatchObject({ ouverte: "vague-2" });
  });

  it("la vague 2 sans ses pages de droit non relues, une ligne par page", async () => {
    const r = await ouvrirProchainePages(MAINTENANT);
    expect(r).toMatchObject({ ouverte: "vague-2", google: "mesure" });
    const slugs = (r as { slugs: string[] }).slugs;
    expect(slugs).not.toContain("vdi-ou-apporteur-d-affaires");
    expect(slugs).toContain("devenir-apporteur-d-affaires-dans-l-ia");
    expect(h.lignes.get(cleDePage(slugs[0]!))).toEqual({
      date: "2027-03-02",
      ouverteLe: MAINTENANT.toISOString(),
      vague: "vague-2",
    });
    expect(h.revalidations).toContain("/[locale]/devenir-commercial-ia/guide/[slug]");
    expect(h.revalidations).toContain("/sitemap-recrutement.xml");
    expect(h.revalidations).toContain("/sitemap-index.xml");
    for (const s of [...PAGES_OUVERTES, ...slugs])
      expect(h.revalidations).toContain(`/fr/devenir-commercial-ia/guide/${s}`);
    expect(h.purges).toBe(0);
  });

  it("deux appels en même temps : une seule ouverture", async () => {
    const r = await Promise.all([
      ouvrirProchainePages(MAINTENANT),
      ouvrirProchainePages(MAINTENANT),
    ]);
    expect(h.creations).toBe(1);
    expect(r.filter((x) => "ouverte" in x)).toHaveLength(1);
    expect(await ouvrirProchainePages(MAINTENANT)).toMatchObject({ code: "jour" });
  });

  it("bouton Arrêter : n'ouvre plus rien et ne ferme rien", async () => {
    await ouvrirProchainePages(MAINTENANT);
    const avant = (await etatOuverturePages(MAINTENANT)).ouvertes.length;
    h.lignes.set(CLE_OUVERTURE_AUTO, { mode: "arret" });
    expect(await ouvrirProchainePages(new Date("2027-03-20T09:00:00Z"))).toMatchObject({
      code: "arret",
    });
    expect((await etatOuverturePages(MAINTENANT)).ouvertes).toHaveLength(avant);
    expect(h.creations).toBe(1);
  });

  it.each(["", "true"])(
    "contrat précédent (2.13 éteint, 2.12 à « %s ») : on attend",
    async (valeur) => {
      vi.stubEnv("APPORTEURS_CONTRAT_2_13", "");
      vi.stubEnv("APPORTEURS_CONTRAT_2_12", valeur);
      expect(await ouvrirProchainePages(MAINTENANT)).toMatchObject({ code: "contrat" });
      expect(h.creations).toBe(0);
    },
  );

  it("contrat lu : 2.9 sans interrupteur", () => {
    expect(contratActif()).toBe("2.13");
    vi.stubEnv("APPORTEURS_CONTRAT_2_13", "");
    expect(contratActif()).toBe("2.11");
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", "");
    expect(contratActif()).toBe("2.9");
  });

  it("version du site inconnue ou différente : on attend", async () => {
    vi.stubEnv("BUILD_SHA", "def");
    expect(await ouvrirProchainePages(MAINTENANT)).toMatchObject({ code: "version" });
    vi.stubEnv("BUILD_SHA", "");
    expect(await ouvrirProchainePages(MAINTENANT)).toMatchObject({ code: "version" });
  });
});

describe("ce que la route annonce", () => {
  it("quatorze pages ouvertes, toutes les autres fermées, la 102 comprise", async () => {
    const e = await etatOuverturePages(MAINTENANT);
    expect(e.ouvertes).toHaveLength(14);
    expect(e.ouvertes.every((p) => p.vague === "plancher")).toBe(true);
    expect(e.fermees).toHaveLength(VAGUES_PAGES.flatMap((v) => v.slugs).length + 1);
    expect(e.fermees.some((u) => u.endsWith(`/${PRIMES}`))).toBe(true);
    expect(e.prochaine).toMatchObject({ nom: "vague-2" });
    expect(e.prochaine!.sautees).toContain("vdi-ou-apporteur-d-affaires");
    expect(e).toMatchObject({ mode: "marche", contrat: "2.13" });
  });

  it("une ligne forgée pour la 102 ne l'ouvre pas", async () => {
    h.lignes.set(cleDePage(PRIMES), {
      date: "2027-03-01",
      ouverteLe: "2027-03-01T09:00:00Z",
      vague: "vague-2",
    });
    const e = await etatOuverturePages(MAINTENANT);
    expect(e.ouvertes.map((p) => p.slug)).not.toContain(PRIMES);
    expect(e.fermees.some((u) => u.endsWith(`/${PRIMES}`))).toBe(true);
  });
});

describe("la route interne", () => {
  it("secret absent, faux ou non configuré : refus", async () => {
    for (const s of [null, "faux"]) {
      expect((await GET(requete("GET", undefined, s))).status).toBe(401);
      expect((await POST(requete("POST", { action: "ouvrir" }, s))).status).toBe(401);
    }
    vi.stubEnv("REVALIDATE_SECRET", "");
    expect((await GET(requete("GET"))).status).toBe(503);
    expect(h.creations).toBe(0);
  });

  it("action inconnue : 400 ; purge ratée : 503", async () => {
    expect((await POST(requete("POST", { action: "fermer" }))).status).toBe(400);
    expect((await POST(requete("POST", { action: "purger" }))).status).toBe(200);
    h.purgeRatee = true;
    expect((await POST(requete("POST", { action: "purger" }))).status).toBe(503);
  });

  it("base en panne : 503, rien n'est invalidé ni ouvert", async () => {
    h.panne = true;
    for (const action of ["ouvrir", "reconcilier"])
      expect((await POST(requete("POST", { action }))).status).toBe(503);
    expect((await GET(requete("GET"))).status).toBe(503);
    expect(h.revalidations).toEqual([]);
    expect(h.creations).toBe(0);
  });

  it("réconcilier sans page en base : rien à invalider", async () => {
    expect(await (await POST(requete("POST", { action: "reconcilier" }))).json()).toEqual({
      adresses: 0,
    });
    expect(h.revalidations).toEqual([]);
  });
});
