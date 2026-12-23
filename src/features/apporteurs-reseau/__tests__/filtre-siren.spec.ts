// CRM5 : lecture du paramètre `?siren=` et clauses Prisma avec / sans filtre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findMany: vi.fn(async (_args: unknown) => [] as unknown[]),
  count: vi.fn(async (_args?: unknown) => 0),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { presentationEntreprise: { findMany: h.findMany, count: h.count } },
}));

import { demanderPageConsole } from "@/lib/admin/curseur-console";
import { construirePage, preparerPage } from "@/lib/admin/liste-curseur";
import { lireSirenFiltre } from "../filtre-siren";
import { compterParOnglet, lirePresentationsPage } from "../presentations";

const SIREN = "123456789";
const A_TRAITER = { statut: "reservee", contactEnvoyeAt: null };
const PROTEGEES = {
  OR: [{ statut: "reservee", contactEnvoyeAt: { not: null } }, { statut: "confirmee" }],
};

/** Une vraie requête « page suivante » : curseur signé puis relu. */
function requeteAvecCurseur() {
  const secret = "curseur-console-hors-production";
  const premiere = preparerPage({ limite: 1 }, secret);
  const d = new Date("2026-11-01T09:00:00Z");
  const page = construirePage(
    [{ id: "p1" }, { id: "p2" }],
    premiere,
    (l) => ({ cle: -d.getTime(), id: l.id }),
    secret,
  );
  return preparerPage({ limite: 1, curseur: page.curseurSuivant }, secret);
}
const APRES = [
  { recueAt: { lt: new Date("2026-11-01T09:00:00Z") } },
  { recueAt: new Date("2026-11-01T09:00:00Z"), id: { gt: "p1" } },
];
const where = () => (h.findMany.mock.calls[0]![0] as { where: unknown }).where;

beforeEach(() => vi.clearAllMocks());

describe("lireSirenFiltre", () => {
  it("accepte exactement 9 chiffres", () => {
    expect(lireSirenFiltre(SIREN)).toBe(SIREN);
    expect(lireSirenFiltre("000000000")).toBe("000000000");
  });

  it.each([
    undefined,
    "",
    "12345678",
    "1234567890",
    "12345678900011",
    "123 456 789",
    " 123456789",
    "123456789\n",
    "12345678a",
    "１２３４５６７８９",
    [SIREN],
    [SIREN, SIREN],
  ])("ignore %j", (valeur) => {
    expect(lireSirenFiltre(valeur)).toBeUndefined();
  });
});

describe("lirePresentationsPage : clause where", () => {
  it("sans filtre : identique à avant", async () => {
    await lirePresentationsPage("toutes", demanderPageConsole(undefined).requete);
    expect(where()).toStrictEqual({});
    vi.clearAllMocks();
    await lirePresentationsPage("protegees", requeteAvecCurseur(), {});
    expect(where()).toStrictEqual({ AND: [PROTEGEES, { OR: APRES }] });
  });

  it("avec filtre : le filtre d'onglet reste, le SIREN s'ajoute", async () => {
    await lirePresentationsPage("protegees", demanderPageConsole(undefined).requete, {
      siren: SIREN,
    });
    expect(where()).toStrictEqual({ AND: [PROTEGEES, { siren: SIREN }] });
  });

  it("avec filtre et curseur : ni le OR du curseur ni celui de l'onglet ne sont écrasés", async () => {
    await lirePresentationsPage("protegees", requeteAvecCurseur(), { siren: SIREN });
    expect(where()).toStrictEqual({ AND: [PROTEGEES, { OR: APRES }, { siren: SIREN }] });
  });
});

describe("compterParOnglet", () => {
  it("sans filtre : mêmes arguments qu'avant, « toutes » sans argument", async () => {
    await compterParOnglet();
    expect(h.count.mock.calls).toStrictEqual([[{ where: A_TRAITER }], [{ where: PROTEGEES }], []]);
  });

  it("avec filtre : les trois compteurs portent le SIREN", async () => {
    await compterParOnglet({ siren: SIREN });
    expect(h.count.mock.calls).toStrictEqual([
      [{ where: { AND: [A_TRAITER, { siren: SIREN }] } }],
      [{ where: { AND: [PROTEGEES, { siren: SIREN }] } }],
      [{ where: { siren: SIREN } }],
    ]);
  });
});
