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
  refus: vi.fn(),
  evenementDernier: vi.fn(),
  evenementCree: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findMany: h.membres, update: h.maj },
    apporteurReseau: { findMany: h.dossiers },
    apporteurPageProvisoireAccord: { findMany: h.accords },
    apporteurResiliation: { findMany: h.resiliations },
    teamPageRefus: { findMany: h.refus },
    teamMemberEvent: { findFirst: h.evenementDernier, create: h.evenementCree },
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
  showOnMap: true,
  latitude: 45,
  longitude: 5,
  apporteurReseauId: apporteur,
  departmentCode: "38",
  citySlug: null,
  afficherVille: false,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.maj.mockResolvedValue({});
  h.resiliations.mockResolvedValue([]);
  h.refus.mockResolvedValue([]);
  h.evenementDernier.mockResolvedValue(null);
  h.evenementCree.mockResolvedValue({});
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
    expect(r).toMatchObject({ examines: 4, masquees: 2 });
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
    expect(r).toMatchObject({ examines: 1, masquees: 0 });
    expect(h.maj).not.toHaveBeenCalled();
  });
  it("aucune page en ligne sur la carte : aucune écriture", async () => {
    h.membres.mockResolvedValue([]);
    expect(await masquerPagesProvisoiresInvisibles(T, vi.fn())).toMatchObject({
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
    expect(r).toMatchObject({ examines: 1, masquees: 1 });
    expect(h.maj).toHaveBeenCalledWith({ where: { id: "demiss" }, data: { showOnMap: false } });
  });
});

describe("refus actif, dossier d'essai, réaffichage (CARTE-2B, 2, C, F)", () => {
  const dossierSigne = (id: string, extra: object = {}) => ({
    id,
    statut: "signe",
    resilieAt: null,
    effaceLe: null,
    contratSigneCle: "c",
    siren: "000000000",
    ...extra,
  });
  it("refus actif : le point est retiré, le cache expiré tout de suite (geste d'un seul dossier)", async () => {
    h.membres.mockResolvedValue([fiche("f1", "a1", jours(5))]);
    h.dossiers.mockResolvedValue([dossierSigne("a1")]);
    h.accords.mockResolvedValue([]);
    h.refus.mockResolvedValue([{ apporteurId: "a1" }]);
    const revalider = vi.fn(async () => true);
    const r = await masquerPagesProvisoiresInvisibles(T, revalider, "a1");
    expect(r).toMatchObject({ masquees: 1 });
    expect(h.maj).toHaveBeenCalledWith({ where: { id: "f1" }, data: { showOnMap: false } });
    expect(revalider).toHaveBeenCalledTimes(1);
    expect(h.membres.mock.calls[0]![0].where.apporteurReseauId).toBe("a1");
  });
  it("dossier d'essai : le point est retiré", async () => {
    h.membres.mockResolvedValue([fiche("f1", "a1", jours(5))]);
    h.dossiers.mockResolvedValue([dossierSigne("a1", { siren: "108018631" })]);
    h.accords.mockResolvedValue([]);
    const r = await masquerPagesProvisoiresInvisibles(
      T,
      vi.fn(async () => true),
    );
    expect(r).toMatchObject({ masquees: 1 });
  });
  it("refus annulé : le point masqué par ce passage revient", async () => {
    h.membres.mockResolvedValue([{ ...fiche("f1", "a1", jours(5)), showOnMap: false }]);
    h.dossiers.mockResolvedValue([dossierSigne("a1")]);
    h.accords.mockResolvedValue([]);
    h.evenementDernier.mockResolvedValue({ action: "provisoire.masquee" });
    const revalider = vi.fn(async () => true);
    const r = await masquerPagesProvisoiresInvisibles(T, revalider, "a1");
    expect(r).toMatchObject({ masquees: 0, reaffichees: 1 });
    expect(h.maj).toHaveBeenCalledWith({ where: { id: "f1" }, data: { showOnMap: true } });
    expect(revalider).toHaveBeenCalledTimes(1);
  });
  it("point masqué par la console (aucun masquage de ce passage) : jamais remis", async () => {
    h.membres.mockResolvedValue([{ ...fiche("f1", "a1", jours(5)), showOnMap: false }]);
    h.dossiers.mockResolvedValue([dossierSigne("a1")]);
    h.accords.mockResolvedValue([]);
    h.evenementDernier.mockResolvedValue(null);
    const r = await masquerPagesProvisoiresInvisibles(
      T,
      vi.fn(async () => true),
    );
    expect(r).toMatchObject({ reaffichees: 0 });
    expect(h.maj).not.toHaveBeenCalled();
  });
  it("refus toujours actif : le point masqué ne revient pas", async () => {
    h.membres.mockResolvedValue([{ ...fiche("f1", "a1", jours(5)), showOnMap: false }]);
    h.dossiers.mockResolvedValue([dossierSigne("a1")]);
    h.accords.mockResolvedValue([]);
    h.refus.mockResolvedValue([{ apporteurId: "a1" }]);
    h.evenementDernier.mockResolvedValue({ action: "provisoire.masquee" });
    const r = await masquerPagesProvisoiresInvisibles(
      T,
      vi.fn(async () => true),
    );
    expect(r).toMatchObject({ reaffichees: 0 });
    expect(h.maj).not.toHaveBeenCalled();
  });
});
