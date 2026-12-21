/**
 * @vitest-environment node
 */
// Filet quotidien : part des dossiers contresignés SANS fiche (plus des accords), y compris les personnes déjà
// contresignées avant ce régime. Borné, idempotent, journal sans donnée personnelle.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  interrupteur: vi.fn(),
  candidats: vi.fn(),
  fiches: vi.fn(),
  dossier: vi.fn(),
  accord: vi.fn(),
  fiche: vi.fn(),
  exclusion: vi.fn(),
  tmCreate: vi.fn(),
  evenementsAFaire: vi.fn(),
  signaler: vi.fn(),
  refus: vi.fn(),
  dossierTx: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findMany: h.candidats, findUnique: h.dossier },
    apporteurPageProvisoireAccord: { findUnique: h.accord, findMany: vi.fn(async () => []) },
    teamMember: { findMany: h.fiches, findUnique: h.fiche },
    teamPageRefus: { findMany: h.refus },
    teamMemberEvent: { findMany: h.evenementsAFaire, findFirst: vi.fn(), create: vi.fn() },
    communeGeo: { findUnique: vi.fn() },
    city: { findFirst: vi.fn(async () => null) },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({
        teamMember: {
          findUnique: async () => null,
          findFirst: async () => null,
          create: h.tmCreate,
        },
        teamMemberEvent: { create: vi.fn() },
        teamPageRefus: { findFirst: async () => null },
        apporteurReseau: { findUnique: h.dossierTx },
        apporteurResiliation: { findFirst: async () => null },
        authorProfile: { findUnique: async () => null },
      }),
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v?.startsWith("enc:") ? v.slice(4) : v),
  encryptPii: (v: string) => `enc:${v}`,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (e: string) => `h:${e}` }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { pageProvisoire: "equipe.page_provisoire" },
  interrupteurEquipeActif: h.interrupteur,
}));
vi.mock("@/lib/equipe/redirections", () => ({ estSlugRedirige: async () => false }));
vi.mock("@/server/equipe/types/slugs-hubs", () => ({ slugEstUnHub: async () => false }));
vi.mock("../page-equipe-eligibilite", () => ({ exclusionsCommunesPage: h.exclusion }));
vi.mock("../signaler", () => ({ signalerErreurReseau: h.signaler }));

import { rattraperPagesProvisoires } from "../page-provisoire";

const T = new Date("2026-12-21T17:00:00Z");
const dossier = (id: string, adresse: string | null) => ({
  id,
  statut: "signe",
  prenom: "Marie",
  nom: "Dupont",
  email: "m@x.invalid",
  resilieAt: null,
  effaceLe: null,
  signeParSocieteAt: new Date("2026-11-01T09:00:00Z"),
  contratSigneCle: "contrats/x.pdf",
  siren: "000000000",
  adresse,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.fiches.mockResolvedValue([]);
  h.refus.mockResolvedValue([]);
  h.dossierTx.mockResolvedValue({ statut: "signe", resilieAt: null, effaceLe: null });
  h.accord.mockResolvedValue(null);
  h.fiche.mockResolvedValue(null);
  h.exclusion.mockResolvedValue(null);
  h.evenementsAFaire.mockResolvedValue([]);
  h.tmCreate.mockImplementation(async (a: { data: { slug: string } }) => ({
    id: "m",
    slug: a.data.slug,
  }));
});

describe("rattraperPagesProvisoires", () => {
  it("interrupteur éteint : aucune lecture de la base", async () => {
    h.interrupteur.mockResolvedValue(false);
    expect(await rattraperPagesProvisoires(T, vi.fn())).toEqual({ examines: 0, crees: 0 });
    expect(h.candidats).not.toHaveBeenCalled();
  });

  it("crée la page d'une personne DÉJÀ contresignée, sans aucun accord", async () => {
    h.candidats.mockResolvedValue([{ id: "a1" }]);
    h.dossier.mockResolvedValue(dossier("a1", "1 rue A, 69003 Lyon"));
    const r = await rattraperPagesProvisoires(
      T,
      vi.fn(async () => true),
    );
    expect(r).toEqual({ examines: 1, crees: 1 });
    expect(h.tmCreate.mock.calls[0]![0].data).toMatchObject({
      departmentCode: "69",
      consentSource: "contrat_contresigne",
    });
  });

  it("ne sélectionne que les dossiers contresignés, non résiliés, non effacés", async () => {
    h.candidats.mockResolvedValue([]);
    await rattraperPagesProvisoires(T, vi.fn());
    expect(h.candidats.mock.calls[0]![0].where).toEqual({
      statut: "signe",
      signeParSocieteAt: { not: null },
      // Valeurs nulles ET chaînes vides écartées en base (7).
      AND: [
        { contratSigneCle: { not: null } },
        { contratSigneCle: { not: "" } },
        { siren: { not: null } },
        { siren: { not: "" } },
      ],
      resilieAt: null,
      effaceLe: null,
    });
  });

  it("les refus actifs sont exclus en base (la requête les écarte, ils ne consomment aucune tentative)", async () => {
    h.refus.mockResolvedValue([{ apporteurId: "r1" }]);
    h.candidats.mockResolvedValue([]);
    await rattraperPagesProvisoires(T, vi.fn());
    expect(h.candidats.mock.calls[0]![0].where.id).toEqual({ notIn: ["r1"] });
  });

  it("une page déjà là (même retirée) n'est jamais recréée : le filet l'écarte", async () => {
    h.candidats.mockResolvedValue([{ id: "a1" }, { id: "a2" }]);
    h.fiches.mockResolvedValue([
      {
        apporteurReseauId: "a1",
        status: "provisoire",
        provisoireEnLigneAt: new Date("2026-12-10T00:00:00Z"),
        publishedAt: null,
        withdrawnAt: null,
      },
    ]);
    h.dossier.mockResolvedValue(dossier("a2", "1 rue A, 38000 Grenoble"));
    const r = await rattraperPagesProvisoires(
      T,
      vi.fn(async () => true),
    );
    expect(r).toEqual({ examines: 1, crees: 1 });
    expect(h.dossier).toHaveBeenCalledTimes(1);
    expect(h.dossier.mock.calls[0]![0].where.id).toBe("a2");
  });

  it("un dossier sans département ne bloque pas les suivants et est journalisé sans donnée personnelle", async () => {
    h.candidats.mockResolvedValue([{ id: "a1" }, { id: "a2" }]);
    h.dossier.mockImplementation(async (a: { where: { id: string } }) =>
      a.where.id === "a1"
        ? dossier("a1", "adresse sans code")
        : dossier("a2", "2 rue B, 74000 Annecy"),
    );
    const r = await rattraperPagesProvisoires(
      T,
      vi.fn(async () => true),
    );
    expect(r).toEqual({ examines: 2, crees: 1 });
    const journal = JSON.stringify(h.signaler.mock.calls.map((c) => c[0]));
    expect(journal).toContain("sans_departement");
    for (const interdit of ["Dupont", "Marie", "adresse sans code", "Annecy", "74000"])
      expect(journal).not.toContain(interdit);
  });

  it("borné : au plus 50 créations par passage", async () => {
    h.candidats.mockResolvedValue(Array.from({ length: 80 }, (_, i) => ({ id: `a${i}` })));
    h.dossier.mockImplementation(async (a: { where: { id: string } }) =>
      dossier(a.where.id, "1 rue A, 38000 Grenoble"),
    );
    const r = await rattraperPagesProvisoires(
      T,
      vi.fn(async () => true),
    );
    expect(r.crees).toBe(50);
  });

  it("une panne sur un dossier est signalée et n'arrête pas le passage", async () => {
    h.candidats.mockResolvedValue([{ id: "a1" }, { id: "a2" }]);
    h.dossier.mockImplementation(async (a: { where: { id: string } }) => {
      if (a.where.id === "a1") throw new Error("base");
      return dossier("a2", "1 rue A, 38000 Grenoble");
    });
    const r = await rattraperPagesProvisoires(
      T,
      vi.fn(async () => true),
    );
    expect(r.crees).toBe(1);
    expect(h.signaler).toHaveBeenCalled();
  });
});
