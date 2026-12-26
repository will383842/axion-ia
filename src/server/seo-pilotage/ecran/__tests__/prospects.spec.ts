import { describe, expect, it, vi } from "vitest";
import {
  lireProspects,
  proteger,
  protegerGroupe,
  protegerTotal,
  LIBELLE_AUTRES,
  repartirProtege,
  type Compte,
  type Repartition,
} from "../prospects";
import type { LecteurEntonnoir, LecteurProspects } from "../../lecture-unique/prospects";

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
    prisma: { rendezVousArrivee, submission, contentGenConfig } as unknown as LecteurProspects &
      LecteurEntonnoir,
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

// ───────────── Règle unique des personnes : test de propriété ─────────────

/** Compositions de `t` en exactement `k` parts ≥ 0. */
function compositions(t: number, k: number): number[][] {
  if (k === 1) return [[t]];
  const out: number[][] = [];
  for (let i = 0; i <= t; i++)
    for (const reste of compositions(t - i, k - 1)) out.push([i, ...reste]);
  return out;
}

const somme = (xs: ReadonlyArray<number>) => xs.reduce((s, x) => s + x, 0);

/**
 * Ce qu'un lecteur peut déduire d'une répartition affichée à côté d'un total : la masse non
 * affichée (total − Σ cases). Elle doit valoir 0 ou au moins 3, sinon 1 ou 2 se déduit.
 */
function verifier(total: number, affiche: Compte, r: Repartition, nom: string): void {
  if (r.statut === "trop_peu") return;
  for (const l of r.lignes) expect(l.nombre, `${nom} : case affichée`).toBeGreaterThanOrEqual(3);
  if (typeof affiche === "number") {
    const cachee = affiche - somme(r.lignes.map((l) => l.nombre));
    expect(cachee === 0 || cachee >= 3, `${nom} : masse cachée ${cachee}`).toBe(true);
  } else {
    // total masqué : rien ne doit être détaillé, sinon la somme des cases le révélerait (1 ou 2)
    expect(r.lignes, `${nom} : total masqué`).toEqual([]);
    expect(total).toBeLessThan(3);
  }
}

describe("repartirProtege : aucune valeur < 3 déductible (somme ni différence)", () => {
  it("totaux 0-20, 1 à 3 canaux × 1 à 4 pages : rien ne se déduit, ni seul ni croisé", () => {
    for (let total = 0; total <= 20; total++) {
      const parCanaux: number[][] = [];
      for (let k = 1; k <= 3; k++) parCanaux.push(...compositions(total, k));
      const parPages: number[][] = [];
      for (let k = 1; k <= 4; k++) parPages.push(...compositions(total, k));
      const affTotal = protegerTotal(total);
      const canaux = parCanaux.map((c) =>
        repartirProtege(c.map((n, i) => ({ libelle: `c${i}`, nombre: n }))),
      );
      const pages = parPages.map((p) =>
        repartirProtege(
          p.map((n, i) => ({ libelle: `/fr/p${i}`, nombre: n, estPage: true })),
          10,
        ),
      );
      canaux.forEach((r, i) => verifier(total, affTotal, r, `canaux ${parCanaux[i]}`));
      pages.forEach((r, i) => verifier(total, affTotal, r, `pages ${parPages[i]}`));
      // total jamais lisible quand il vaut 1 ou 2
      if (total === 1 || total === 2) expect(affTotal).toBe("moins_de_3");
      // croisé : la différence entre les cases affichées des deux répartitions n'apprend rien de
      // plus, car chacune a déjà une masse cachée de 0 ou ≥ 3 et des cases toutes ≥ 3.
      for (const rc of canaux)
        for (const rp of pages) {
          if (rc.statut === "ok" && rp.statut === "ok") {
            const d = Math.abs(
              somme(rc.lignes.map((l) => l.nombre)) - somme(rp.lignes.map((l) => l.nombre)),
            );
            expect(d === 0 || d >= 3).toBe(true);
          }
        }
    }
  });

  it("les deux exemples du verdict ne fuient plus", () => {
    // 13 = Contact 12 + Devis 1 ; 9 = Google 7 + IA 2
    expect(
      repartirProtege([
        { libelle: "Contact", nombre: 12 },
        { libelle: "Devis", nombre: 1 },
      ]),
    ).toEqual({ statut: "trop_peu" });
    expect(
      repartirProtege([
        { libelle: "Google", nombre: 7 },
        { libelle: "IA", nombre: 2 },
      ]),
    ).toEqual({ statut: "trop_peu" });
  });

  it("un vrai zéro n'est pas listé ; les petites cases s'additionnent dans « Autres » si ≥ 3", () => {
    expect(
      repartirProtege([
        { libelle: "A", nombre: 5 },
        { libelle: "B", nombre: 0 },
      ]),
    ).toEqual({
      statut: "ok",
      lignes: [{ libelle: "A", nombre: 5, estPage: false }],
    });
    expect(
      repartirProtege([
        { libelle: "A", nombre: 5 },
        { libelle: "B", nombre: 2 },
        { libelle: "C", nombre: 1 },
      ]),
    ).toEqual({
      statut: "ok",
      lignes: [
        { libelle: "A", nombre: 5, estPage: false },
        { libelle: LIBELLE_AUTRES, nombre: 3, estPage: false },
      ],
    });
  });
});

describe("repartirProtege : liste de libellés FERMÉE (types de demande, canaux)", () => {
  // CORRIGÉ : « Autres : 4 » à côté de trois types sur cinq = 2 + 2 se déduisait ; « Autres : 10 » = 5 × 2.
  const TYPES = ["Contact", "Audit", "Implémentation", "Intervention", "Devis"];

  it("les deux exemples du verdict (« Autres : 4 » et « Autres : 10 ») → répartition remplacée", () => {
    const ex1 = [5, 4, 3, 2, 2].map((n, i) => ({ libelle: TYPES[i] as string, nombre: n }));
    const ex2 = [2, 2, 2, 2, 2].map((n, i) => ({ libelle: TYPES[i] as string, nombre: n }));
    expect(repartirProtege(ex1, Infinity, true)).toEqual({ statut: "trop_peu" });
    expect(repartirProtege(ex2, Infinity, true)).toEqual({ statut: "trop_peu" });
  });

  it("propriété : 5 types, cases de 0 à 6 → jamais de ligne « Autres », jamais une case de 1 ou 2 déductible", () => {
    for (const cases of compositionsBornees(5, 6)) {
      const r = repartirProtege(
        cases.map((n, i) => ({ libelle: TYPES[i] as string, nombre: n })),
        Infinity,
        true,
      );
      const petite = cases.some((n) => n === 1 || n === 2);
      if (petite) {
        expect(r, `cases ${cases}`).toEqual({ statut: "trop_peu" });
      } else {
        expect(r.statut).toBe("ok");
        if (r.statut === "ok") {
          expect(r.lignes.map((l) => l.libelle)).not.toContain(LIBELLE_AUTRES);
          for (const l of r.lignes) expect(l.nombre).toBeGreaterThanOrEqual(3);
          // tout libellé absent vaut exactement 0
          expect(r.lignes).toHaveLength(cases.filter((n) => n > 0).length);
        }
      }
    }
  });
});

function compositionsBornees(k: number, max: number): number[][] {
  if (k === 0) return [[]];
  const out: number[][] = [];
  for (let i = 0; i <= max; i++)
    for (const r of compositionsBornees(k - 1, max)) out.push([i, ...r]);
  return out;
}

describe("proteger : petits nombres", () => {
  it("1 et 2 → moins de 3 ; 0 et 3 restent des nombres", () => {
    expect(proteger(1)).toBe("moins_de_3");
    expect(proteger(2)).toBe("moins_de_3");
    expect(proteger(0)).toBe(0);
    expect(proteger(3)).toBe(3);
  });
});

describe("lireProspects", () => {
  it("instantané absent → « pas de relevé », jamais 0 ni une panne", async () => {
    const { prisma } = base({});
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: {} });
    expect(r.arrivees).toEqual({ statut: "pas_de_releve" });
  });

  it("relevé fait mais Plausible en panne, ou base illisible → indisponible", async () => {
    const panne = { statut: "indisponible", raison: "plausible_injoignable" };
    const { prisma } = base({ instantane: { calculeLe: "x", pagesArrivee28j: panne } });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: {} });
    expect(r.arrivees).toEqual({ statut: "indisponible" });
    const { prisma: p2 } = base({});
    vi.mocked(p2.contentGenConfig.findUnique).mockRejectedValue(new Error("base"));
    const r2 = await lireProspects({ prisma: p2, maintenant: MAINTENANT, env: {} });
    expect(r2.arrivees).toEqual({ statut: "indisponible" });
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

  it("interrupteur allumé → rendez-vous : cases ≥ 3 détaillées, total lisible", async () => {
    const { prisma } = base({
      rdv: {
        canaux: [
          { canalArrivee: "google", _count: { _all: 7 } },
          { canalArrivee: "bing", _count: { _all: 4 } },
        ],
        pages: [{ pageArrivee: "/fr/blog", _count: { _all: 11 } }],
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    expect(r.rendezVous).toEqual({
      statut: "ok",
      total: 11,
      parCanal: {
        statut: "ok",
        lignes: [
          { libelle: "Google", nombre: 7, estPage: false },
          { libelle: "Bing", nombre: 4, estPage: false },
        ],
      },
      parPage: { statut: "ok", lignes: [{ libelle: "/fr/blog", nombre: 11, estPage: true }] },
    });
  });

  it("exemple du verdict : total 9, Google 7, IA 2 → répartition par canal remplacée", async () => {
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
    if (r.rendezVous.statut !== "ok") throw new Error("attendu ok");
    expect(r.rendezVous.total).toBe(9);
    expect(r.rendezVous.parCanal).toEqual({ statut: "trop_peu" });
    expect(r.rendezVous.parPage.statut).toBe("ok");
  });

  it("rendez-vous : pages privées regroupées dans « Autres » ; coupe au top après regroupement", async () => {
    const privees = Array.from({ length: 12 }, (_, i) => ({
      pageArrivee: `/fr/portail/page-${i}`,
      _count: { _all: 50 },
    }));
    const { prisma } = base({
      rdv: {
        canaux: [{ canalArrivee: "google", _count: { _all: 613 } }],
        pages: [
          ...privees,
          { pageArrivee: "/fr/blog", _count: { _all: 9 } },
          { pageArrivee: null, _count: { _all: 4 } },
        ],
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    if (r.rendezVous.statut !== "ok" || r.rendezVous.parPage.statut !== "ok")
      throw new Error("attendu ok");
    expect(r.rendezVous.parPage.lignes.map((l) => l.libelle)).toEqual([
      "/fr/blog",
      "Non attribué",
      LIBELLE_AUTRES,
    ]);
    expect(JSON.stringify(r)).not.toContain("portail");
  });

  it("rendez-vous croisés (verdict 3) : total 4, Google 4, pages 2 + 2 → rien de déductible", async () => {
    const { prisma } = base({
      rdv: {
        canaux: [{ canalArrivee: "google", _count: { _all: 4 } }],
        pages: [
          { pageArrivee: "/fr/a", _count: { _all: 2 } },
          { pageArrivee: "/fr/b", _count: { _all: 2 } },
        ],
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    if (r.rendezVous.statut !== "ok") throw new Error("attendu ok");
    // « Autres » = 4 (≥ 3) : une ligne, sans nom de page ; aucun 2 n'est lisible.
    expect(r.rendezVous.parPage).toEqual({
      statut: "ok",
      lignes: [{ libelle: LIBELLE_AUTRES, nombre: 4, estPage: false }],
    });
  });

  it("rendez-vous croisés (sens inverse) : canaux 2 + 2, une page à 4 → canaux remplacés", async () => {
    const { prisma } = base({
      rdv: {
        canaux: [
          { canalArrivee: "google", _count: { _all: 2 } },
          { canalArrivee: "bing", _count: { _all: 2 } },
        ],
        pages: [{ pageArrivee: "/fr/a", _count: { _all: 4 } }],
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    if (r.rendezVous.statut !== "ok") throw new Error("attendu ok");
    // CORRIGÉ : liste de canaux fermée → pas de ligne « Autres » (2 + 2 s'y lirait), répartition remplacée.
    expect(r.rendezVous.parCanal).toEqual({ statut: "trop_peu" });
  });

  it("rendez-vous : total de 1 ou 2 → « moins de 3 » et aucune répartition détaillée", async () => {
    const { prisma } = base({
      rdv: {
        canaux: [{ canalArrivee: "google", _count: { _all: 2 } }],
        pages: [{ pageArrivee: "/fr/a", _count: { _all: 2 } }],
      },
    });
    const r = await lireProspects({ prisma, maintenant: MAINTENANT, env: ALLUME });
    expect(r.rendezVous).toEqual({
      statut: "ok",
      total: "moins_de_3",
      parCanal: { statut: "trop_peu" },
      parPage: { statut: "trop_peu" },
    });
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
      // exemple du verdict : 12 + 1 → la déduction « devis = 1 » n'existe plus
      parType: { statut: "trop_peu" },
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
