import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  commissions: [] as Array<{ statut: string; apporteur: { effaceLe: Date | null } }>,
  membres: [] as Array<{ status: string; photoEtat: string; erasureRequestedAt: Date | null }>,
  demandes: 3,
  dernier: null as Date | null,
}));

/** Évalue un `where` simple (égalités) sur une liste : sert de « liste filtrée ». */
function correspond(ligne: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) =>
    k === "OR"
      ? (v as Array<Record<string, unknown>>).some((w) => correspond(ligne, w))
      : v !== null && typeof v === "object" && "not" in v
        ? ligne[k] !== v.not
        : v !== null && typeof v === "object"
          ? correspond(ligne[k] as Record<string, unknown>, v as Record<string, unknown>)
          : ligne[k] === v,
  );
}
function filtrer<T extends Record<string, unknown>>(lignes: T[], where: Record<string, unknown>) {
  return lignes.filter((l) => correspond(l, where));
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      count: vi.fn(
        async ({ where }: { where: Record<string, unknown> }) =>
          filtrer(etat.commissions, where).length,
      ),
    },
    teamMember: {
      count: vi.fn(
        async ({ where }: { where: Record<string, unknown> }) =>
          filtrer(etat.membres, where).length,
      ),
    },
  },
}));
vi.mock("@/server/admin/demandes-nav-counts", () => ({
  compterDemandesNav: vi.fn(async () => ({ maintenant: etat.demandes, nonRecontactes: 0 })),
}));
vi.mock("@/features/apporteurs-reseau/surveillance-passages", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/surveillance-passages")>()),
  lireDernierPassage: vi.fn(async () => etat.dernier),
}));

import {
  CLES_FILES_A_TRAITER,
  WHERE_COMMISSIONS_A_QUALIFIER,
  WHERE_COMMISSIONS_A_VERSER,
  WHERE_PAGES_WEB_A_VALIDER,
  WHERE_PHOTOS_A_VALIDER,
  cleDeFile,
  compteursATraiter,
  hrefDeFile,
  totalATraiter,
} from "../apporteurs-compteurs-a-traiter";

const MAINTENANT = new Date("2026-12-16T12:00:00Z");

beforeEach(() => {
  vi.unstubAllEnvs();
  const actif = { effaceLe: null };
  etat.commissions = [
    { statut: "a_qualifier", apporteur: actif },
    { statut: "a_qualifier", apporteur: actif },
    { statut: "a_qualifier", apporteur: { effaceLe: new Date() } },
    { statut: "due", apporteur: actif },
    { statut: "due", apporteur: { effaceLe: new Date() } },
    { statut: "versee", apporteur: actif },
  ];
  etat.membres = [
    { status: "a_valider", photoEtat: "aucune", erasureRequestedAt: null },
    { status: "a_valider", photoEtat: "a_valider", erasureRequestedAt: new Date() },
    { status: "publie", photoEtat: "a_valider", erasureRequestedAt: null },
  ];
  etat.demandes = 3;
  etat.dernier = new Date("2026-12-16T07:00:00Z");
});

describe("compteursATraiter : chaque compte égale sa liste filtrée", () => {
  it("utilise la même clause where que la liste", async () => {
    const c = await compteursATraiter(MAINTENANT);
    expect(c["a-qualifier"].compte).toBe(
      filtrer(etat.commissions, WHERE_COMMISSIONS_A_QUALIFIER).length,
    );
    expect(c["a-verser"].compte).toBe(filtrer(etat.commissions, WHERE_COMMISSIONS_A_VERSER).length);
    expect(c["pages-web-a-valider"].compte).toBe(
      filtrer(etat.membres, WHERE_PAGES_WEB_A_VALIDER).length,
    );
    expect(c["photos-a-valider"].compte).toBe(filtrer(etat.membres, WHERE_PHOTOS_A_VALIDER).length);
    expect(c["a-qualifier"].compte).toBe(2);
    expect(c["a-verser"].compte).toBe(1);
    expect(c["pages-web-a-valider"].compte).toBe(1);
    expect(c["photos-a-valider"].compte).toBe(1);
    expect(c["demandes-non-rappelees"].compte).toBe(3);
  });

  it("AU27 A4 : une photo « à refaire » reste dans la file (brouillon compris), pas une fiche retirée", async () => {
    etat.membres = [
      { status: "brouillon", photoEtat: "a_refaire", erasureRequestedAt: null },
      { status: "retire", photoEtat: "a_refaire", erasureRequestedAt: null },
      { status: "brouillon", photoEtat: "a_refaire", erasureRequestedAt: new Date() },
      { status: "brouillon", photoEtat: "validee", erasureRequestedAt: null },
    ];
    const c = await compteursATraiter(MAINTENANT);
    expect(c["photos-a-valider"].compte).toBe(1);
    expect(filtrer(etat.membres, WHERE_PHOTOS_A_VALIDER)).toEqual([etat.membres[0]]);
  });

  it("un apporteur effacé n'est compté dans aucune file de commissions", async () => {
    const c = await compteursATraiter(MAINTENANT);
    expect(c["a-qualifier"].compte).toBe(2);
    expect(c["a-verser"].compte).toBe(1);
  });

  it("cleDeFile : une clé connue, sinon null ; hrefDeFile garde le filtre", () => {
    expect(cleDeFile("a-verser")).toBe("a-verser");
    expect(cleDeFile(["photos-a-valider", "x"])).toBe("photos-a-valider");
    expect(cleDeFile("n'importe-quoi")).toBeNull();
    expect(cleDeFile(undefined)).toBeNull();
    expect(hrefDeFile("/fr/p", "a-qualifier")).toBe(
      "/fr/p/apporteurs/commissions?file=a-qualifier",
    );
  });

  it("totalATraiter est la somme des files", async () => {
    expect(totalATraiter(await compteursATraiter(MAINTENANT))).toBe(2 + 1 + 3 + 1 + 1 + 0);
  });

  it("rend le filtre d'adresse de chaque file", async () => {
    const c = await compteursATraiter(MAINTENANT);
    for (const cle of CLES_FILES_A_TRAITER) {
      // L'écran des demandes de page ne lit pas `?file=` : pas de paramètre mort.
      expect(c[cle].filtre).toBe(cle === "demandes-non-rappelees" ? "" : `?file=${cle}`);
    }
    expect(hrefDeFile("/fr/p", "demandes-non-rappelees")).toBe("/fr/p/collaborateurs/demandes");
  });

  it("passage quotidien : 0 s'il est récent, 1 s'il est en retard ou inconnu", async () => {
    expect((await compteursATraiter(MAINTENANT))["passage-quotidien-en-erreur"].compte).toBe(0);
    etat.dernier = new Date("2026-12-14T07:00:00Z");
    expect((await compteursATraiter(MAINTENANT))["passage-quotidien-en-erreur"].compte).toBe(1);
    etat.dernier = null;
    expect((await compteursATraiter(MAINTENANT))["passage-quotidien-en-erreur"].compte).toBe(1);
  });

  it("une file en erreur vaut null (jamais 0) sans emporter les autres", async () => {
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.commissionApporteur.count).mockRejectedValueOnce(new Error("base muette"));
    const c = await compteursATraiter(MAINTENANT);
    const lus = [c["a-qualifier"].compte, c["a-verser"].compte];
    expect(lus.filter((n) => n === null)).toHaveLength(1);
    expect(c["pages-web-a-valider"].compte).toBe(1);
    expect(c["demandes-non-rappelees"].compte).toBe(3);
    expect(totalATraiter(c)).toBeGreaterThan(0);
  });

  it("Redis en stub : le passage quotidien vaut 0, pas « en erreur »", async () => {
    vi.stubEnv("REDIS_URL", "redis://stub.invalid:6379");
    etat.dernier = null;
    const c = await compteursATraiter(MAINTENANT);
    expect(c["passage-quotidien-en-erreur"].compte).toBe(0);
    expect(c["a-qualifier"].compte).toBe(2);
  });

  it("le stub rend des zéros, sans interroger la base", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    const c = await compteursATraiter(MAINTENANT);
    for (const cle of CLES_FILES_A_TRAITER) expect(c[cle].compte).toBe(0);
  });
});
