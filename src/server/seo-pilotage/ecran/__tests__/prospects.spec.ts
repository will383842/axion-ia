import { describe, expect, it, vi } from "vitest";
import { lireProspects, proteger, protegerGroupe } from "../prospects";
import type { LecteurProspects } from "../../lecture-unique/prospects";

const MAINTENANT = new Date("2026-12-08T10:00:00Z");

function page(p: string, o: Partial<Record<string, number | null>> = {}) {
  return {
    page: p,
    google: 0,
    bing: 0,
    ia: 0,
    direct: 0,
    autres: 0,
    total: 0,
    versAppel: 0,
    ...o,
  };
}

function base(opts: {
  instantane?: unknown;
  rdv?: { canaux: unknown[]; pages: unknown[] } | Error;
  demandes?: unknown[] | Error;
}) {
  const rendezVousArrivee = {
    groupBy: vi.fn(async (a: { by: string[] }) => {
      if (opts.rdv instanceof Error) throw opts.rdv;
      return a.by[0] === "canalArrivee" ? (opts.rdv?.canaux ?? []) : (opts.rdv?.pages ?? []);
    }),
  };
  const submission = {
    groupBy: vi.fn(async (_a: { by: string[] }) => {
      if (opts.demandes instanceof Error) throw opts.demandes;
      return opts.demandes ?? [];
    }),
  };
  const contentGenConfig = {
    findUnique: vi.fn(async () =>
      opts.instantane === undefined ? null : { value: opts.instantane },
    ),
  };
  return {
    prisma: { rendezVousArrivee, submission, contentGenConfig } as unknown as LecteurProspects,
    rendezVousArrivee,
    submission,
  };
}

const ALLUME = { PROSPECTS_ARRIVEE_ENABLED: "true" };

describe("protegerGroupe : pas de déduction par soustraction", () => {
  const cache = (c: unknown) => c === "moins_de_3" || c === "masque";

  it("total 13, cases 12 et 1 : la case de 12 est masquée aussi", () => {
    expect(protegerGroupe(13, [12, 1])).toEqual({ total: 13, cases: ["masque", "moins_de_3"] });
  });

  it("jamais une seule case cachée à côté d'un total lisible (toutes les combinaisons de 4 cases de 0 à 6)", () => {
    for (let a = 0; a <= 6; a++)
      for (let b = 0; b <= 6; b++)
        for (let c = 0; c <= 6; c++)
          for (let d = 0; d <= 6; d++) {
            const cases = [a, b, c, d];
            const total = a + b + c + d;
            const g = protegerGroupe(total, cases);
            const cachees = g.cases.filter(cache).length;
            if (typeof g.total === "number") {
              // total lisible : soit rien n'est caché, soit au moins deux cases le sont
              expect(cachees === 0 || cachees >= 2).toBe(true);
              // et la somme cachée ne retombe jamais à 1 ou 2 (valeur exacte déductible)
              const lisibles = g.cases.reduce<number>(
                (s, x) => s + (typeof x === "number" ? x : 0),
                0,
              );
              const cachee = total - lisibles;
              expect(cachee === 0 || cachee >= 3).toBe(true);
            }
            // un vrai zéro reste 0
            cases.forEach((n, i) => {
              if (n === 0) expect(g.cases[i]).toBe(0);
            });
          }
  });

  it("aucune case de remplacement possible : le total est masqué aussi (2 + 2 ne se déduit pas)", () => {
    expect(protegerGroupe(4, [2, 2])).toEqual({
      total: "masque",
      cases: ["moins_de_3", "moins_de_3"],
    });
  });
});

describe("proteger : petits nombres", () => {
  it("1 et 2 → moins de 3 ; 0 et 3 restent des nombres", () => {
    expect(proteger(1)).toBe("moins_de_3");
    expect(proteger(2)).toBe("moins_de_3");
    expect(proteger(0)).toBe(0);
    expect(proteger(3)).toBe(3);
  });
});

describe("lireProspects", () => {
  it("instantané absent → pages d'arrivée indisponibles, jamais 0", async () => {
    const { prisma } = base({});
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: {} });
    expect(r.arrivees).toEqual({ statut: "indisponible" });
  });

  it("totaux par canal, top 10 trié, cases de 1-2 protégées", async () => {
    const pages = Array.from({ length: 12 }, (_, i) =>
      page(`/fr/p${i}`, { total: 100 - i, google: 100 - i, versAppel: 5 }),
    );
    pages.push(page("/fr/rare", { total: 2, bing: 2, versAppel: 0 }));
    const { prisma } = base({
      instantane: {
        calculeLe: "2026-12-08T03:00:00Z",
        pagesArrivee28j: { statut: "ok", pages },
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: {} });
    if (r.arrivees.statut !== "ok") throw new Error("attendu ok");
    expect(r.arrivees.top).toHaveLength(10);
    expect(r.arrivees.top[0]?.page).toBe("/fr/p0");
    expect(r.arrivees.ancien).toBe(false);
    // Bing : 2 visites au total → « moins de 3 »
    expect(r.arrivees.canaux.find((c) => c.libelle === "Bing")?.visites).toBe("moins_de_3");
    // Google (seule autre case non nulle) est masquée à son tour : sinon total − Google = Bing.
    expect(r.arrivees.canaux.find((c) => c.libelle === "Google")?.visites).toBe("masque");
  });

  it("liste « sans passage vers /appel » : trafic ≥ 3 et 0 passage ; illisible → null", async () => {
    const pages = [
      page("/fr/a", { total: 40, google: 40, versAppel: 0 }),
      page("/fr/b", { total: 30, google: 30, versAppel: 4 }),
      page("/fr/c", { total: 2, google: 2, versAppel: 0 }),
    ];
    const ok = base({
      instantane: { calculeLe: "2026-12-08T03:00:00Z", pagesArrivee28j: { statut: "ok", pages } },
    });
    const r = await lireProspects({ prisma: ok.prisma, maintenant: MAINTENANT, env: {} });
    if (r.arrivees.statut !== "ok") throw new Error("attendu ok");
    expect(r.arrivees.sansPassage).toEqual([{ page: "/fr/a", visites: 40 }]);

    const ill = base({
      instantane: {
        calculeLe: "2026-12-08T03:00:00Z",
        pagesArrivee28j: { statut: "ok", pages: [page("/fr/a", { total: 40, versAppel: null })] },
      },
    });
    const r2 = await lireProspects({ prisma: ill.prisma, maintenant: MAINTENANT, env: {} });
    if (r2.arrivees.statut !== "ok") throw new Error("attendu ok");
    expect(r2.arrivees.sansPassage).toBeNull();
    expect(r2.arrivees.top[0]?.versAppel).toBeNull();
  });

  it("une page privée ou à jeton n'est jamais nommée", async () => {
    const { prisma } = base({
      instantane: {
        calculeLe: "2026-12-08T03:00:00Z",
        pagesArrivee28j: {
          statut: "ok",
          pages: [page("/fr/portail/abc", { total: 50 }), page("/fr/blog", { total: 20 })],
        },
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: {} });
    if (r.arrivees.statut !== "ok") throw new Error("attendu ok");
    expect(r.arrivees.top.map((p) => p.page)).toEqual(["/fr/blog"]);
  });

  it("instantané ancien signalé", async () => {
    const { prisma } = base({
      instantane: {
        calculeLe: "2026-11-01T03:00:00Z",
        pagesArrivee28j: { statut: "ok", pages: [] },
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: {} });
    if (r.arrivees.statut !== "ok") throw new Error("attendu ok");
    expect(r.arrivees.ancien).toBe(true);
  });

  it("interrupteur éteint → rendez-vous « eteint », table jamais lue", async () => {
    const { prisma, rendezVousArrivee } = base({});
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: {} });
    expect(r.rendezVous).toEqual({ statut: "eteint" });
    expect(rendezVousArrivee.groupBy).not.toHaveBeenCalled();
  });

  it("interrupteur allumé → rendez-vous par canal et par page, petits nombres protégés", async () => {
    const { prisma } = base({
      rdv: {
        canaux: [
          { canalArrivee: "google", _count: { _all: 7 } },
          { canalArrivee: "ia", _count: { _all: 2 } },
        ],
        pages: [{ pageArrivee: "/fr/blog", _count: { _all: 9 } }],
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    expect(r.rendezVous).toEqual({
      statut: "ok",
      total: 9,
      parCanal: [
        { libelle: "Google", nombre: "masque" },
        { libelle: "Assistants IA", nombre: "moins_de_3" },
      ],
      parPage: [{ page: "/fr/blog", nombre: 9 }],
    });
  });

  it("rendez-vous : le tableau par page est filtré AVANT la coupe au top, « Non attribué » reste", async () => {
    const privees = Array.from({ length: 12 }, (_, i) => ({
      pageArrivee: `/fr/portail/page-${i}`,
      _count: { _all: 50 },
    }));
    const { prisma } = base({
      rdv: {
        canaux: [{ canalArrivee: "google", _count: { _all: 20 } }],
        pages: [
          ...privees,
          { pageArrivee: "/fr/blog", _count: { _all: 9 } },
          { pageArrivee: null, _count: { _all: 4 } },
        ],
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    if (r.rendezVous.statut !== "ok") throw new Error("attendu ok");
    expect(r.rendezVous.parPage.map((p) => p.page)).toEqual(["/fr/blog", "non_attribue"]);
  });

  it("rendez-vous par page : total 9, une page 7, « Non attribué » 2 → rien de déductible", async () => {
    const { prisma } = base({
      rdv: {
        canaux: [{ canalArrivee: "google", _count: { _all: 9 } }],
        pages: [
          { pageArrivee: "/fr/audit-ia", _count: { _all: 7 } },
          { pageArrivee: null, _count: { _all: 2 } },
        ],
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    if (r.rendezVous.statut !== "ok") throw new Error("attendu ok");
    expect(r.rendezVous.parPage).toEqual([
      { page: "/fr/audit-ia", nombre: "masque" },
      { page: "non_attribue", nombre: "moins_de_3" },
    ]);
  });

  it("rendez-vous par page : une page privée masquée ne rend pas la case visible déductible", async () => {
    const { prisma } = base({
      rdv: {
        canaux: [{ canalArrivee: "google", _count: { _all: 10 } }],
        pages: [
          { pageArrivee: "/fr/blog", _count: { _all: 8 } },
          { pageArrivee: "/fr/portail/x", _count: { _all: 1 } },
          { pageArrivee: null, _count: { _all: 1 } },
        ],
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    if (r.rendezVous.statut !== "ok") throw new Error("attendu ok");
    // Le 1 de la page privée est « moins de 3 » : la plus petite case restante (Non attribué) l'est aussi.
    for (const p of r.rendezVous.parPage) expect(typeof p.nombre).not.toBe("number");
  });

  it("table des rendez-vous illisible → indisponible, pas d'erreur", async () => {
    const { prisma } = base({ rdv: new Error("relation absente") });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    expect(r.rendezVous).toEqual({ statut: "indisponible" });
  });

  it("demandes de contact : comptées par type, sans aucune clé personnelle", async () => {
    const { prisma, submission } = base({
      demandes: [
        { type: "contact", _count: { _all: 12 } },
        { type: "quote_request", _count: { _all: 1 } },
      ],
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: {} });
    expect(r.contacts).toEqual({
      statut: "ok",
      total: 13,
      parType: [
        { libelle: "Contact", nombre: "masque" },
        { libelle: "Demande de devis", nombre: "moins_de_3" },
      ],
    });
    expect(submission.groupBy.mock.calls[0]?.[0].by).toEqual(["type"]);
    expect(JSON.stringify(r)).not.toMatch(/@|email|contactName|companyName/i);
  });

  it("demandes illisibles → indisponible", async () => {
    const { prisma } = base({ demandes: new Error("down") });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: {} });
    expect(r.contacts).toEqual({ statut: "indisponible" });
  });
});
