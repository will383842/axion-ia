/**
 * @vitest-environment node
 */
// Page provisoire masquée (90 jours, préavis, accord retiré) : le point de carte est retiré et le cache de la carte
// est expiré (revalidation injectée). Une page encore visible n'est pas touchée.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  membres: vi.fn(),
  maj: vi.fn(),
  dossiers: vi.fn(),
  accords: vi.fn(),
  resiliations: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findMany: h.membres, update: h.maj },
    apporteurReseau: { findMany: h.dossiers },
    apporteurPageProvisoireAccord: { findMany: h.accords },
    apporteurResiliation: { findMany: h.resiliations },
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { pageProvisoire: "equipe.page_provisoire" },
  interrupteurEquipeActif: vi.fn(),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { masquerPagesProvisoiresInvisibles } from "../page-provisoire";

const T = new Date("2026-12-16T10:00:00Z");
const jours = (n: number) => new Date(T.getTime() - n * 86_400_000);
const fiche = (id: string, apporteur: string, enLigne: Date) => ({
  id,
  slug: `marie-${id}`,
  status: "provisoire",
  provisoireEnLigneAt: enLigne,
  erasureRequestedAt: null,
  apporteurReseauId: apporteur,
  departmentCode: "38",
  citySlug: null,
  afficherVille: false,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.maj.mockResolvedValue({});
  h.resiliations.mockResolvedValue([]);
});

describe("masquerPagesProvisoiresInvisibles", () => {
  it("retire le point de carte et expire le cache pour préavis et accord retiré (plus de limite de 90 jours) — pas pour une page visible", async () => {
    h.membres.mockResolvedValue([
      fiche("vieille", "a1", jours(400)),
      fiche("preavis", "a2", jours(5)),
      fiche("retiree", "a3", jours(5)),
      fiche("visible", "a4", jours(5)),
    ]);
    h.dossiers.mockResolvedValue(
      ["a1", "a2", "a3", "a4"].map((id) => ({
        id,
        statut: "signe",
        resilieAt: id === "a2" ? jours(1) : null,
        effaceLe: null,
        contratSigneCle: "c",
        siren: "000000000",
      })),
    );
    h.accords.mockResolvedValue(
      ["a1", "a2", "a3", "a4"].map((apporteurId) => ({
        apporteurId,
        retireAt: apporteurId === "a3" ? jours(1) : null,
      })),
    );
    const revalider = vi.fn(async () => undefined);
    const r = await masquerPagesProvisoiresInvisibles(T, revalider);
    expect(r).toEqual({ examines: 4, masquees: 2 });
    expect(h.maj.mock.calls.map((c) => c[0])).toEqual([
      { where: { id: "preavis" }, data: { showOnMap: false } },
      { where: { id: "retiree" }, data: { showOnMap: false } },
    ]);
    expect(revalider.mock.calls.map((c) => (c as unknown[])[0])).toEqual([
      "marie-preavis",
      "marie-retiree",
    ]);
  });
  it("une page de 400 jours sans accord reste sur la carte : pas d'accord n'est pas un retrait", async () => {
    h.membres.mockResolvedValue([fiche("ancienne", "a9", jours(400))]);
    h.dossiers.mockResolvedValue([
      {
        id: "a9",
        statut: "signe",
        resilieAt: null,
        effaceLe: null,
        contratSigneCle: "c",
        siren: "000000000",
      },
    ]);
    h.accords.mockResolvedValue([]);
    const r = await masquerPagesProvisoiresInvisibles(T, vi.fn());
    expect(r).toEqual({ examines: 1, masquees: 0 });
    expect(h.maj).not.toHaveBeenCalled();
  });
  it("aucune page en ligne sur la carte : aucune écriture", async () => {
    h.membres.mockResolvedValue([]);
    expect(await masquerPagesProvisoiresInvisibles(T, vi.fn())).toEqual({
      examines: 0,
      masquees: 0,
    });
    expect(h.maj).not.toHaveBeenCalled();
  });
});

describe("masquerPagesProvisoiresInvisibles : démission notifiée", () => {
  it("retire le point d'une démission notifiée non exécutée, même dossier encore signé (retrait immédiat en échec)", async () => {
    h.membres.mockResolvedValue([fiche("demiss", "a1", jours(5))]);
    h.dossiers.mockResolvedValue([
      {
        id: "a1",
        statut: "signe",
        resilieAt: null,
        effaceLe: null,
        contratSigneCle: "c",
        siren: "000000000",
      },
    ]);
    h.accords.mockResolvedValue([{ apporteurId: "a1", retireAt: null }]);
    h.resiliations.mockResolvedValue([
      { apporteurId: "a1", initiative: "apporteur", executeeAt: null },
    ]);
    const revalider = vi.fn(async () => undefined);
    const r = await masquerPagesProvisoiresInvisibles(T, revalider);
    expect(r).toEqual({ examines: 1, masquees: 1 });
    expect(h.maj).toHaveBeenCalledWith({ where: { id: "demiss" }, data: { showOnMap: false } });
  });
});
