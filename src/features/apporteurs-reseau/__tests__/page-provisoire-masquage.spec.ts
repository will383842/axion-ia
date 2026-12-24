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
  signalerRetrait: vi.fn(),
}));
vi.mock("@/lib/equipe/signaler-retrait", () => ({
  signalerRetraitAuxMoteurs: h.signalerRetrait,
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

describe("retrait signalé aux moteurs (D1)", () => {
  type Evt = { action: string; details: unknown };
  let journal: Evt[];
  let point: boolean;
  const dossier = {
    id: "a1",
    statut: "signe",
    resilieAt: null,
    effaceLe: null,
    contratSigneCle: "c",
    siren: "000000000",
  };

  beforeEach(() => {
    journal = [];
    point = true;
    h.membres.mockImplementation(async () => [
      { ...fiche("f1", "a1", jours(5)), showOnMap: point },
    ]);
    h.maj.mockImplementation(async (a: { data: { showOnMap: boolean } }) => {
      point = a.data.showOnMap;
    });
    h.evenementCree.mockImplementation(async (a: { data: Evt }) => {
      journal.push({ action: a.data.action, details: a.data.details });
    });
    h.evenementDernier.mockImplementation(async () => journal[journal.length - 1] ?? null);
    h.dossiers.mockResolvedValue([dossier]);
    h.accords.mockResolvedValue([]);
    h.signalerRetrait.mockResolvedValue(true);
  });

  const passage = () =>
    masquerPagesProvisoiresInvisibles(
      T,
      vi.fn(async () => true),
      "a1",
    );
  const refuser = () => h.refus.mockResolvedValue([{ apporteurId: "a1" }]);
  const annuler = () => h.refus.mockResolvedValue([]);
  const actions = () => journal.map((e) => e.action);

  it("refus : le retrait est signalé une fois, après la revalidation ; un second passage ne signale rien", async () => {
    refuser();
    const ordre: string[] = [];
    h.signalerRetrait.mockImplementation(async () => ordre.push("signalement"));
    await masquerPagesProvisoiresInvisibles(T, async () => ordre.push("revalidation"), "a1");
    expect(ordre).toEqual(["revalidation", "signalement"]);
    expect(h.signalerRetrait).toHaveBeenCalledWith("marie-f1", expect.any(Array));
    await passage();
    expect(h.signalerRetrait).toHaveBeenCalledTimes(1);
  });

  it("revalidation en panne : le retrait est tout de même signalé", async () => {
    refuser();
    await masquerPagesProvisoiresInvisibles(
      T,
      async () => {
        throw new Error("cache");
      },
      "a1",
    );
    expect(h.signalerRetrait).toHaveBeenCalledTimes(1);
  });

  it("point déjà retiré au moment du masquage : signalé une seule fois, et le point n'est pas remis ensuite", async () => {
    point = false;
    refuser();
    await passage();
    await passage();
    expect(h.signalerRetrait).toHaveBeenCalledTimes(1);
    expect(h.membres.mock.calls[0]![0].where.OR).toContainEqual({
      events: { some: { action: "mise_en_ligne_signalee" } },
    });
    annuler();
    await passage();
    expect(point).toBe(false);
    expect(h.maj).not.toHaveBeenCalled();
    expect(actions()).toEqual(["provisoire.masquee", "provisoire.reaffichee"]);
  });

  it("refus annulé : la page revient (trace de réaffichage) ; un nouveau refus est signalé de nouveau", async () => {
    refuser();
    await passage();
    annuler();
    await passage();
    expect(point).toBe(true);
    refuser();
    await passage();
    expect(h.signalerRetrait).toHaveBeenCalledTimes(2);
  });

  it("panne du signalement : le geste aboutit quand même", async () => {
    refuser();
    h.signalerRetrait.mockRejectedValue(new Error("moteurs"));
    await expect(passage()).resolves.toMatchObject({ masquees: 1 });
    expect(h.signalerRetrait).toHaveBeenCalledTimes(1);
    expect(point).toBe(false);
  });
});

describe("AU25 B2 : revalidation non faite au masquage ou au réaffichage", () => {
  const dossier = (resilieAt: Date | null) => [
    { id: "a1", statut: "signe", resilieAt, effaceLe: null, contratSigneCle: "c", siren: "0" },
  ];
  const aRefaire = () =>
    h.evenementCree.mock.calls.filter(
      (c) => c[0].data.action === "provisoire.revalidation_a_faire",
    );

  it.each([
    ["masquage", jours(1), null],
    ["réaffichage", null, { action: "provisoire.masquee", details: {} }],
  ])("%s : `false` note la revalidation à refaire", async (_cas, resilieAt, dernier) => {
    h.membres.mockResolvedValue([{ ...fiche("p", "a1", jours(5)), showOnMap: dernier === null }]);
    h.dossiers.mockResolvedValue(dossier(resilieAt));
    h.accords.mockResolvedValue([]);
    h.evenementDernier.mockResolvedValue(dernier);
    await masquerPagesProvisoiresInvisibles(
      T,
      vi.fn(async () => false),
    );
    expect(aRefaire()).toHaveLength(1);
    expect(aRefaire()[0]![0].data.memberId).toBe("p");
  });

  it("revalidation faite : rien n'est noté", async () => {
    h.membres.mockResolvedValue([fiche("p", "a1", jours(5))]);
    h.dossiers.mockResolvedValue(dossier(jours(1)));
    h.accords.mockResolvedValue([]);
    await masquerPagesProvisoiresInvisibles(
      T,
      vi.fn(async () => true),
    );
    expect(aRefaire()).toHaveLength(0);
  });
});
