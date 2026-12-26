/**
 * « Jamais affichée » : jamais pour une page qui n'est pas voulue dans l'index (Langueux, « noindex,
 * follow », vue dans l'onglet Équipe le 25/12), et les lignes devenues fausses ne s'affichent plus.
 */
import { describe, expect, it, vi } from "vitest";

import { lireModelePilotage } from "../../ecran/lecture";
import { ajouterJours, enDate } from "../../ingestion/dates";
import { estVoulueDansIndex } from "../../inventaire/conformite";
import { lireOpportunitesParValeur } from "../../lecture-unique/opportunites-valeur";
import { collecterSectionPilotage } from "../../rapport-donnees";
import { tacheOpportunites } from "../tache";

const LANGUEUX = "/fr/implantations/bretagne/langueux";
const DIJON = "/fr/implantations/bourgogne-franche-comte/dijon";
const AUDIT = "/fr/audit";
const LUNDI = enDate("2026-12-21");
const MAINTENANT = new Date("2026-12-25T21:00:00.000Z");

interface Page {
  chemin: string;
  etatAttendu?: string;
  isIndexable: boolean | null;
  gscImpressions?: number | null;
}
interface Piste {
  id: string;
  semaine: Date;
  detecteur: string;
  cible: string;
  etat: string;
  priorite: number;
  typePage: string;
  details: Record<string, unknown>;
}

const piste = (cible: string, o: Partial<Piste> = {}): Piste => ({
  id: `${o.detecteur ?? "f"}:${cible}:${(o.semaine ?? LUNDI).toISOString()}`,
  semaine: LUNDI,
  detecteur: "f",
  cible,
  etat: "ouverte",
  priorite: 0.5,
  typePage: "ville",
  details: { motif: "Aucune impression en 90 j" },
  ...o,
});

/** Base en mémoire : filtre, trie et coupe comme PostgreSQL ; à égalité, la dernière écrite d'abord. */
function base(pages: Page[], pistes: Piste[] = []) {
  const garde = (l: Piste, w: Record<string, unknown> = {}): boolean => {
    type Filtre = { not?: string; in?: string[]; notIn?: string[]; contains?: string };
    const d = w["detecteur"] as Filtre | undefined;
    const non = (w["NOT"] as { detecteur: Filtre } | undefined)?.detecteur;
    const sauf = [...(non?.in ?? []), ...(d?.notIn ?? [])];
    return (
      (w["etat"] === undefined || w["etat"] === l.etat) &&
      (w["semaine"] === undefined || (w["semaine"] as Date).getTime() === l.semaine.getTime()) &&
      (d?.not === undefined || d.not !== l.detecteur) &&
      (d?.in === undefined || d.in.includes(l.detecteur)) &&
      (d?.contains === undefined || l.detecteur.includes(d.contains)) &&
      (non?.contains === undefined || !l.detecteur.includes(non.contains)) &&
      !sauf.includes(l.detecteur)
    );
  };
  const ecrites: Piste[] = [];
  const jours = Array.from({ length: 120 }, (_, i) => enDate(ajouterJours("2026-12-24", -i)));
  const lignes = [
    { chemin: "/fr/x", requeteId: 1, _sum: { clics: 0, impressions: 300, positionSum: 300 * 40 } },
  ];
  const suppression = vi.fn();
  const b = {
    gscImportRun: {
      findMany: async () => jours.map((jour) => ({ jour, statut: "reussi" })),
      findFirst: async (a: { orderBy?: { jour?: string } }) => ({
        jour: a.orderBy?.jour === "asc" ? jours.at(-1)! : jours[0]!,
      }),
    },
    $transaction: async (f: (tx: unknown) => Promise<unknown>) => f(b),
    gscPageRequeteJour: { groupBy: async () => lignes },
    gscPageJour: { groupBy: async () => [] },
    gscRequete: { findMany: async () => [{ id: 1, texte: "requête" }] },
    contentGenConfig: { findUnique: async () => null },
    siteRoute: {
      findMany: async (a: { where: { pathRendered?: { in?: string[] } } }) =>
        pages
          .filter((p) => a.where.pathRendered?.in?.includes(p.chemin) ?? true)
          .map((p) => ({
            pathRendered: p.chemin,
            createdAt: new Date("2026-06-01T00:00:00Z"),
            isIndexable: p.isIndexable,
            gscImpressions: p.gscImpressions ?? 0,
          })),
    },
    seoUrlConnue: {
      findMany: async (a: { where: { adresse: { in: string[] } } }) =>
        pages
          .map((p) => ({
            adresse: `https://axion-ia.com${p.chemin}`,
            etatAttendu: p.etatAttendu,
          }))
          .filter((l) => l.etatAttendu && a.where.adresse.in.includes(l.adresse)),
    },
    seoOpportunite: {
      delete: suppression,
      deleteMany: suppression,
      update: suppression,
      updateMany: suppression,
      upsert: async (a: { create: Piste }) => void ecrites.push(a.create),
      count: async (a: { where: Record<string, unknown> }) =>
        pistes.filter((l) => garde(l, a.where)).length,
      findMany: async (a: {
        where?: Record<string, unknown>;
        orderBy?: unknown;
        take?: number;
      }) => {
        const ordre = [a.orderBy ?? []].flat() as Array<Record<string, "asc" | "desc">>;
        return [...pistes]
          .reverse()
          .filter((l) => garde(l, a.where))
          .sort((x, y) => {
            for (const o of ordre) {
              const [k, sens] = Object.entries(o)[0]!;
              const [u, v] = [x[k as keyof Piste], y[k as keyof Piste]] as [never, never];
              if (u < v) return sens === "asc" ? -1 : 1;
              if (u > v) return sens === "asc" ? 1 : -1;
            }
            return 0;
          })
          .slice(0, a.take);
      },
    },
  };
  return { ecrites, suppression, prisma: b as never };
}

const PAGES: Page[] = [
  { chemin: LANGUEUX, etatAttendu: "noindex_voulu", isIndexable: false },
  { chemin: DIJON, etatAttendu: "indexable", isIndexable: true },
  { chemin: AUDIT, etatAttendu: "indexable", isIndexable: true },
];

const ecran = async (prisma: never) => {
  const m = await lireModelePilotage({
    prisma,
    env: { CONTENT_PILOTAGE_SEO: "true" },
    aujourdhui: "2026-12-25",
  });
  return m.etat === "actif" ? (m.opportunites?.map((o) => o.cible) ?? null) : null;
};
const sante = async (prisma: never) =>
  (await lireOpportunitesParValeur(prisma, MAINTENANT)).map((o) => o.chemin);

describe("estVoulueDansIndex", () => {
  it.each([
    ["indexable", true, true],
    ["indexable", null, true],
    ["indexable", false, false],
    ["noindex_voulu", true, false],
    ["redirection", null, false],
    ["bloquee_voulue", true, false],
    ["a_classer", true, true],
    ["a_classer", false, false],
    ["a_classer", null, false],
    [undefined, true, true],
    [undefined, false, false],
    [undefined, null, false],
  ])("inventaire %s, route indexable %s : %s", (etat, route, attendu) => {
    expect(estVoulueDansIndex(etat, route)).toBe(attendu);
  });
});

describe("tâche « opportunités » : pages jamais affichées", () => {
  const cibles = async (pages: Page[]) => {
    const b = base(pages);
    const r = await tacheOpportunites({ prisma: b.prisma, maintenant: () => MAINTENANT });
    expect(r.issue).toBe("fait");
    return b.ecrites.filter((l) => l.detecteur.startsWith("f")).map((l) => l.cible);
  };

  it("rien pour une page « noindex » voulue, ni piste ni signalement", async () => {
    const c = await cibles(PAGES);
    expect(c).toContain(DIJON);
    expect(c).not.toContain(LANGUEUX);
  });

  it("l'inventaire dit non, la route dit oui : rien", async () => {
    const c = await cibles([
      { chemin: LANGUEUX, etatAttendu: "noindex_voulu", isIndexable: true },
      { chemin: DIJON, isIndexable: true },
    ]);
    expect(c).toContain(DIJON);
    expect(c).not.toContain(LANGUEUX);
  });

  it("au-delà du plafond d'écriture, les pages les plus hautes sont gardées", async () => {
    const villes = Array.from({ length: 1_100 }, (_, i) => ({
      chemin: `/fr/implantations/a/ville-${String(i).padStart(4, "0")}`,
      etatAttendu: "indexable",
      isIndexable: true,
    }));
    const c = await cibles([...villes, { chemin: "/fr/zz", isIndexable: true }]);
    expect(c[0]).toBe("/fr/zz");
  });
});

describe("« À décider par une personne » : une limite à part", () => {
  const signalement = (cible: string, o: Partial<Piste> = {}) =>
    piste(cible, { detecteur: "d-fusion", priorite: 0, details: { kind: "fusion" }, ...o });
  const pistes = Array.from({ length: 150 }, (_, i) =>
    piste(`/fr/blog/p${String(i).padStart(3, "0")}#1`, { detecteur: "a", priorite: 3 }),
  );

  it("150 pistes : les signalements restent affichés, en plus des 100 pistes", async () => {
    const b = base(PAGES, [
      ...pistes,
      signalement("/fr/blog/a-fusionner#7"),
      piste(DIJON, {
        detecteur: "f-noindex_ou_fusion",
        priorite: 0,
        details: { kind: "noindex_ou_fusion" },
      }),
    ]);
    const m = await lireModelePilotage({
      prisma: b.prisma,
      env: { CONTENT_PILOTAGE_SEO: "true" },
      aujourdhui: "2026-12-25",
    });
    const lues = m.etat === "actif" ? (m.opportunites ?? []) : [];
    expect(lues.filter((o) => o.signalement).map((o) => o.cible)).toEqual([
      "/fr/blog/a-fusionner#7",
      DIJON,
    ]);
    expect(lues.filter((o) => !o.signalement)).toHaveLength(100);
    expect(m.etat === "actif" ? m.opportunitesTotal : null).toEqual({
      pistes: 150,
      signalements: 2,
    });
  });

  it("le total compte aussi les « jamais affichées », et seulement la semaine du dernier calcul", async () => {
    const b = base(PAGES, [
      ...pistes,
      piste("/fr/blog/vieux#1", { detecteur: "a", semaine: enDate("2026-12-14") }),
      piste("/fr/blog/tranche#1", { detecteur: "a", etat: "traitee" }),
      piste(DIJON),
      piste(LANGUEUX),
    ]);
    const m = await lireModelePilotage({
      prisma: b.prisma,
      env: { CONTENT_PILOTAGE_SEO: "true" },
      aujourdhui: "2026-12-25",
    });
    expect(m.etat === "actif" ? m.opportunitesTotal : null).toEqual({
      pistes: 151,
      signalements: 0,
    });
  });

  it("à l'écriture non plus, les pistes ne prennent pas la place des signalements", async () => {
    const villes = Array.from({ length: 1_100 }, (_, i) => ({
      chemin: `/fr/implantations/a/ville-${String(i).padStart(4, "0")}`,
      etatAttendu: "indexable",
      isIndexable: true,
    }));
    const b = base(villes);
    await tacheOpportunites({ prisma: b.prisma, maintenant: () => MAINTENANT });
    expect(b.ecrites.filter((l) => l.detecteur === "f")).toHaveLength(1_000);
    expect(b.ecrites.filter((l) => l.detecteur === "f-noindex_ou_fusion")).toHaveLength(1_000);
  });
});

describe("semaines passées : seul le dernier calcul compte", () => {
  const AVANT = enDate("2026-12-14");
  const rapport = async (prisma: never) => {
    const r = await collecterSectionPilotage(
      prisma,
      { CONTENT_PILOTAGE_SEO: "true" },
      () => MAINTENANT,
    );
    if (r.etat !== "ok") throw new Error(r.etat);
    return r.donnees.opportunites.map((o) => o.cible);
  };
  const compte = async (prisma: never, chemin: string) =>
    (await lireOpportunitesParValeur(prisma, MAINTENANT)).find((o) => o.chemin === chemin)
      ?.nbPistes;

  it("la même page relevée deux lundis de suite ne compte qu'une fois", async () => {
    const o = { detecteur: "a", priorite: 3 };
    const b = base(PAGES, [
      piste("/fr/blog/a#1", { ...o, semaine: AVANT }),
      piste("/fr/blog/a#1", o),
      piste("/fr/blog/a#2", { detecteur: "d-fusion", semaine: AVANT, details: { kind: "x" } }),
    ]);
    expect(await ecran(b.prisma)).toEqual(["/fr/blog/a#1"]);
    expect(await compte(b.prisma, "/fr/blog/a")).toBe(1);
    expect(await rapport(b.prisma)).toEqual(["/fr/blog/a#1"]);
    expect(b.suppression).not.toHaveBeenCalled();
  });

  it("une piste absente du dernier calcul disparaît, même si son type n'y est plus du tout", async () => {
    const b = base(PAGES, [
      piste("/fr/blog/a", { detecteur: "e", priorite: 9, semaine: AVANT }),
      piste("/fr/blog/a#1", { detecteur: "a", priorite: 3 }),
    ]);
    expect(await ecran(b.prisma)).toEqual(["/fr/blog/a#1"]);
    expect(await compte(b.prisma, "/fr/blog/a")).toBe(1);
    expect(await rapport(b.prisma)).toEqual(["/fr/blog/a#1"]);
  });

  it("tout est traité cette semaine : la semaine d'avant ne revient pas", async () => {
    const b = base(PAGES, [
      piste("/fr/blog/a#1", { detecteur: "a", semaine: AVANT }),
      piste("/fr/blog/a#1", { detecteur: "a", etat: "traitee" }),
    ]);
    expect(await ecran(b.prisma)).toEqual([]);
    expect(await sante(b.prisma)).toEqual([]);
    expect(await rapport(b.prisma)).toEqual([]);
  });

  it("une correction d'indexation (`m`) de la même semaine n'est jamais une piste", async () => {
    const b = base(PAGES, [
      piste("/fr/blog/a#1", { detecteur: "a", priorite: 1 }),
      piste("/fr/blog/z", { detecteur: "m", priorite: 9 }),
    ]);
    expect(await ecran(b.prisma)).toEqual(["/fr/blog/a#1"]);
    expect(await sante(b.prisma)).toEqual(["/fr/blog/a"]);
    expect(await rapport(b.prisma)).toEqual(["/fr/blog/a#1"]);
  });

  it("les corrections d'indexation (`m`), écrites par une autre tâche, ne décident pas de la semaine", async () => {
    const b = base(PAGES, [
      piste("/fr/blog/a#1", { detecteur: "a", semaine: AVANT }),
      piste("/fr/blog/z", { detecteur: "m" }),
    ]);
    expect(await ecran(b.prisma)).toEqual(["/fr/blog/a#1"]);
    expect(await sante(b.prisma)).toEqual(["/fr/blog/a"]);
    expect(await rapport(b.prisma)).toEqual(["/fr/blog/a#1"]);
  });
});

describe("lecture des pistes déjà en base", () => {
  it("Langueux en base n'est montrée ni par l'Équipe ni par la Santé, et rien n'est supprimé", async () => {
    const b = base(PAGES, [
      piste(LANGUEUX),
      piste(LANGUEUX, { detecteur: "f-noindex_ou_fusion", priorite: 0, details: { kind: "x" } }),
      piste(DIJON),
    ]);
    expect(await ecran(b.prisma)).toEqual([DIJON]);
    expect(await sante(b.prisma)).toEqual([DIJON]);
    expect(b.suppression).not.toHaveBeenCalled();
  });

  it("page affichée depuis, page retirée, ligne d'une semaine passée : plus montrées", async () => {
    const vue = { ...PAGES[1]!, chemin: "/fr/vue", gscImpressions: 4 };
    const b = base(
      [...PAGES, vue],
      [
        piste(AUDIT, { semaine: enDate("2026-12-14") }),
        piste("/fr/vue"),
        piste("/fr/retiree"),
        piste(DIJON),
      ],
    );
    expect(await ecran(b.prisma)).toEqual([DIJON]);
    expect(await sante(b.prisma)).toEqual([DIJON]);
  });

  it("plus de pistes que la limite : les pages les plus hautes d'abord, puis l'ordre alphabétique", async () => {
    const villes = Array.from({ length: 700 }, (_, i) => ({
      chemin: `/fr/implantations/a/ville-${String(i).padStart(4, "0")}`,
      etatAttendu: "indexable",
      isIndexable: true,
    }));
    const pages = [PAGES[2]!, ...villes];
    const b = base(
      pages,
      pages.map((p) => piste(p.chemin)),
    );
    const e = await ecran(b.prisma);
    expect(e).toHaveLength(100);
    expect(e?.slice(0, 2)).toEqual([AUDIT, villes[0]!.chemin]);
    const s = await sante(b.prisma);
    expect(s[0]).toBe(AUDIT);
    // Le « et N autres » de la Santé compte toutes les pages, pas la limite de lecture.
    expect(s).toHaveLength(701);
  });

  it("les autres pistes restent devant et ne sont pas filtrées", async () => {
    const b = base(PAGES, [piste("/fr/blog/a#1", { detecteur: "a", priorite: 3 }), piste(DIJON)]);
    expect(await ecran(b.prisma)).toEqual(["/fr/blog/a#1", DIJON]);
  });

  it("inventaire illisible : « indisponible », jamais une liste non triée", async () => {
    const b = base(PAGES, [piste(LANGUEUX)]);
    const casse = {
      ...(b.prisma as object),
      seoUrlConnue: { findMany: async () => Promise.reject(new Error("panne")) },
    } as never;
    expect(await ecran(casse)).toBeNull();
    await expect(sante(casse)).rejects.toThrow("panne");
  });

  it("rapport hebdomadaire : même règle", async () => {
    const b = base(PAGES, [piste(DIJON), piste(LANGUEUX)]);
    const r = await collecterSectionPilotage(
      b.prisma,
      { CONTENT_PILOTAGE_SEO: "true" },
      () => MAINTENANT,
    );
    if (r.etat !== "ok") throw new Error(r.etat);
    expect(r.donnees.opportunites.map((o) => o.cible)).toEqual([DIJON]);
  });
});
