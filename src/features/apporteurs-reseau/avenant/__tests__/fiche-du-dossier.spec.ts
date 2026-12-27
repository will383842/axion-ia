// Chacun lit la fiche des commissions qu'il a signée. Deux apporteurs, jamais la preuve de l'autre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  avenants: {} as Record<string, { statut: string; preuve: unknown }[]>,
  versions: [] as { cleR2: string; deposeAt: Date; retireeAt: Date | null }[],
  enService: null as { cle: string; sha256: string } | null,
  panne: null as unknown,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: {
      findMany: async ({ where }: { where: { apporteurId: string } }) =>
        h.avenants[where.apporteurId] ?? [],
    },
  },
}));
vi.mock("../../annexes-versions", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  listerVersions: async () => {
    if (h.panne) throw h.panne;
    return h.versions;
  },
}));
vi.mock("../fiche-acceptee", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  ficheEnService: async () => h.enService,
}));
vi.mock("../../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { CLE_R2_FICHE_COMMISSIONS } from "../../documents-prives";
import { cleFicheDuDossier } from "../fiche-du-dossier";

const cle = (c: string) => `documents-apporteurs/fiche-commissions/${c.repeat(64)}.pdf`;
const v = (c: string, jour: string, retireeAt: Date | null = null) => ({
  cleR2: cle(c),
  deposeAt: new Date(jour),
  retireeAt,
});
const A = "apporteur-a";
const B = "apporteur-b";
const lire = (
  id: string,
  signe: string | null,
  proposee = false,
  statut: "signe" | "a_completer" = "signe",
) =>
  cleFicheDuDossier(
    { id, statut, signeParApporteurAt: signe ? new Date(signe) : null },
    { proposee },
  );
const quatre = (statut: string, c: string) => ({
  statut,
  preuve: { ficheCommissions: { cle: cle(c), sha256: c } },
});

beforeEach(() => {
  h.avenants = {};
  h.versions = [v("a", "2026-12-01"), v("b", "2027-01-15")];
  h.enService = { cle: cle("b"), sha256: "b" };
  h.panne = null;
});

describe("fiche des commissions du dossier", () => {
  it("la version en service le jour de la signature, jamais celle déposée ensuite", async () => {
    expect(await lire(A, "2027-01-10")).toBe(cle("a"));
    expect(await lire(B, "2027-02-01")).toBe(cle("b"));
  });

  it("signature antérieure à la première version enregistrée : cette première version", async () => {
    expect(await lire(A, "2026-10-01")).toBe(cle("a"));
  });

  it("une version retirée reste celle de ses signataires, plus celle des suivants", async () => {
    h.versions = [v("a", "2026-12-01"), v("c", "2026-12-20", new Date("2027-01-01"))];
    expect(await lire(A, "2026-12-25")).toBe(cle("c"));
    expect(await lire(B, "2027-01-05")).toBe(cle("a"));
    expect(await lire(B, null)).toBe(cle("a"));
  });

  it("dossier rouvert « à compléter » : la fiche en service, celle qu'il va signer", async () => {
    expect(await lire(A, "2026-12-10", false, "a_completer")).toBe(cle("b"));
    h.panne = new Error("base en panne");
    expect(await lire(A, "2026-12-10", false, "a_completer")).toBe(CLE_R2_FICHE_COMMISSIONS);
  });

  it("avenant n° 4 enregistré : la fiche de SA preuve, pas celle de l'autre", async () => {
    h.avenants = { [A]: [quatre("enregistre", "d")], [B]: [quatre("enregistre", "e")] };
    expect(await lire(A, "2026-12-10")).toBe(cle("d"));
    expect(await lire(B, "2026-12-10")).toBe(cle("e"));
  });

  it("avenant n° 4 en cours : la fiche signée reste servie, la proposée sur demande", async () => {
    h.avenants = { [A]: [quatre("propose", "d")], [B]: [quatre("accepte", "e")] };
    expect(await lire(A, "2026-12-10")).toBe(cle("a"));
    expect(await lire(A, "2026-12-10", true)).toBe(cle("b"));
    expect(await lire(B, "2026-12-10")).toBe(cle("a"));
    expect(await lire(B, "2026-12-10", true)).toBe(cle("e"));
    h.enService = null;
    expect(await lire(A, "2026-12-10", true)).toBeNull();
  });

  it("sans version ou sans registre : la clé fixe ; autre panne : rien pour un signataire", async () => {
    h.versions = [];
    expect(await lire(A, "2026-12-10")).toBe(CLE_R2_FICHE_COMMISSIONS);
    h.panne = { code: "P2021" };
    expect(await lire(A, "2026-12-10")).toBe(CLE_R2_FICHE_COMMISSIONS);
    h.panne = new Error("base en panne");
    expect(await lire(A, "2026-12-10")).toBeNull();
    expect(await lire(A, null)).toBe(CLE_R2_FICHE_COMMISSIONS);
  });
});
