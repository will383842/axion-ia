/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  interrupteur: vi.fn(),
  dossier: vi.fn(),
  accord: vi.fn(),
  fiche: vi.fn(),
  commune: vi.fn(),
  ville: vi.fn(),
  exclusion: vi.fn(),
  slugPris: vi.fn(),
  tmCreate: vi.fn(),
  tmFind: vi.fn(),
  evenement: vi.fn(),
  revalider: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    apporteurReseau: { findUnique: h.dossier },
    apporteurPageProvisoireAccord: { findUnique: h.accord, findMany: vi.fn(async () => []) },
    teamMember: { findUnique: h.fiche },
    communeGeo: { findUnique: h.commune },
    city: { findFirst: h.ville },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({
        teamMember: { findUnique: h.tmFind, findFirst: h.slugPris, create: h.tmCreate },
        teamMemberEvent: { create: h.evenement },
        authorProfile: { findUnique: async () => null },
      }),
  };
  return { prisma };
});
vi.mock("@/lib/pii-crypto", () => ({
  // Comme le vrai : un chiffré (`enc:…`) est rendu en clair, un clair (ancien) tel quel.
  decryptPii: (v: string | null) => (v?.startsWith("enc:") ? v.slice(4) : v),
  encryptPii: (v: string) => `enc:${v}`,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (e: string) => `hash:${e}` }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { pageProvisoire: "equipe.page_provisoire" },
  interrupteurEquipeActif: h.interrupteur,
}));
vi.mock("@/lib/equipe/revalider", () => ({ revaliderFicheEquipe: h.revalider }));
vi.mock("@/lib/equipe/redirections", () => ({ estSlugRedirige: async () => false }));
vi.mock("@/server/equipe/types/slugs-hubs", () => ({ slugEstUnHub: async () => false }));
vi.mock("../page-equipe-eligibilite", () => ({ exclusionsCommunesPage: h.exclusion }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { creerPageProvisoire } from "../page-provisoire";

const ID = "33333333-3333-4333-8333-333333333333";
const MAINTENANT = new Date("2026-12-16T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.dossier.mockResolvedValue({
    id: ID,
    statut: "signe",
    prenom: "Marie",
    nom: "Dupont",
    email: "marie@example.invalid",
    resilieAt: null,
  });
  h.accord.mockResolvedValue({
    accordAt: new Date("2026-12-10T10:00:00Z"),
    retireAt: null,
    departementCode: "38",
    communeInsee: null,
    afficherVille: false,
  });
  h.fiche.mockResolvedValue(null);
  h.exclusion.mockResolvedValue(null);
  h.tmFind.mockResolvedValue(null);
  h.ville.mockResolvedValue(null);
  h.slugPris.mockResolvedValue(null);
  h.tmCreate.mockImplementation(async (a: { data: { slug: string } }) => ({
    id: "m1",
    slug: a.data.slug,
  }));
  h.evenement.mockResolvedValue({});
  h.revalider.mockResolvedValue({});
});

describe("creerPageProvisoire", () => {
  it("interrupteur éteint : aucune lecture, aucune écriture", async () => {
    h.interrupteur.mockResolvedValue(false);
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "interrupteur_eteint",
    });
    expect(h.dossier).not.toHaveBeenCalled();
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("D19 : sans case acceptée à la signature, aucune page", async () => {
    h.accord.mockResolvedValue(null);
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "sans_accord",
    });
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("accord retiré : aucune page", async () => {
    h.accord.mockResolvedValue({
      accordAt: new Date(),
      retireAt: new Date(),
      departementCode: "38",
      communeInsee: null,
      afficherVille: false,
    });
    expect((await creerPageProvisoire(ID, MAINTENANT)).cree).toBe(false);
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("contrat non contresigné : aucune page", async () => {
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "a_verifier",
      prenom: "Marie",
      nom: "Dupont",
      email: "m@x.invalid",
      resilieAt: null,
    });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "contrat_non_signe",
    });
  });

  it("préavis, retrait ou refus : aucune page", async () => {
    h.exclusion.mockResolvedValue("preavis");
    expect((await creerPageProvisoire(ID, MAINTENANT)).cree).toBe(false);
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("une fiche déjà liée n'est jamais recréée", async () => {
    h.fiche.mockResolvedValue({ id: "deja" });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "fiche_existante",
    });
  });

  it("prénom contenant le nom de famille : refusé", async () => {
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "Marie Dupont",
      nom: "Dupont",
      email: "m@x.invalid",
      resilieAt: null,
    });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "prenom_refuse",
    });
  });

  it("D1 : prénom et nom chiffrés au repos : déchiffrés avant la règle, la page est créée", async () => {
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "enc:Marie",
      nom: "enc:Dupont",
      email: "enc:marie@example.invalid",
      resilieAt: null,
    });
    const r = await creerPageProvisoire(ID, MAINTENANT);
    expect(r).toEqual({ cree: true, slug: "marie-isere", memberId: "m1" });
    const data = h.tmCreate.mock.calls[0]![0].data;
    expect(data.firstName).toBe("Marie");
    expect(JSON.stringify(data)).not.toContain("enc:Marie");
    expect(JSON.stringify(data)).not.toContain("Dupont");
  });

  it("D1 : nom de famille chiffré toujours contrôlé (prénom saisi = nom complet)", async () => {
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "enc:Marie Dupont",
      nom: "enc:Dupont",
      email: "enc:m@x.invalid",
      resilieAt: null,
    });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "prenom_refuse",
    });
  });

  it("cas nominal : fiche provisoire, avatar, département, adresse figée, aucun accord de publication", async () => {
    const r = await creerPageProvisoire(ID, MAINTENANT);
    expect(r).toEqual({ cree: true, slug: "marie-isere", memberId: "m1" });
    const data = h.tmCreate.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      category: "apporteur",
      status: "provisoire",
      firstName: "Marie",
      departmentCode: "38",
      afficherVille: false,
      photoKind: "avatar",
      apporteurReseauId: ID,
      provisoireEnLigneAt: MAINTENANT,
      provisoireGabarit: "provisoire-v1",
      showOnMap: true,
    });
    // Jamais de photo ni d'accord de publication : « Ma page » reste le seul chemin vers la page définitive.
    expect(data).not.toHaveProperty("publicationConsentAt");
    expect(data).not.toHaveProperty("photoUrl256");
    expect(data).not.toHaveProperty("photoStoragePath");
    expect(data.locationLabel).toMatch(/Isère/);
    // Ni le nom de famille ni l'adresse du dossier en clair dans la ligne publique.
    expect(JSON.stringify(data)).not.toContain("Dupont");
    expect(h.revalider).toHaveBeenCalledTimes(1);
  });

  it("adresse déjà prise : la suivante est libre (marie-isere-2), jamais d'écrasement", async () => {
    h.slugPris.mockResolvedValueOnce({ id: "autre" }).mockResolvedValue(null);
    const r = await creerPageProvisoire(ID, MAINTENANT);
    expect(r).toMatchObject({ cree: true, slug: "marie-isere-2" });
  });

  it("revalidation injectée (worker) : appelée à la place de celle de l'application", async () => {
    const revalider = vi.fn(async () => true);
    await creerPageProvisoire(ID, MAINTENANT, revalider);
    expect(revalider).toHaveBeenCalledTimes(1);
    expect(h.revalider).not.toHaveBeenCalled();
  });

  it("ville choisie : commune lue par son code INSEE, adresse avec la ville, coordonnées arrondies", async () => {
    h.accord.mockResolvedValue({
      accordAt: new Date("2026-12-10T10:00:00Z"),
      retireAt: null,
      departementCode: "38",
      communeInsee: "38185",
      afficherVille: true,
    });
    h.commune.mockResolvedValue({ nom: "Grenoble", latitude: 45.188529, longitude: 5.724524 });
    const r = await creerPageProvisoire(ID, MAINTENANT);
    expect(r).toMatchObject({ cree: true, slug: "marie-grenoble" });
    const data = h.tmCreate.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      afficherVille: true,
      latitude: 45.19,
      longitude: 5.72,
      locationLabel: "Grenoble (38)",
    });
  });

  it("commune introuvable : repli sur le département, jamais une ville devinée", async () => {
    h.accord.mockResolvedValue({
      accordAt: new Date(),
      retireAt: null,
      departementCode: "38",
      communeInsee: "99999",
      afficherVille: true,
    });
    h.commune.mockResolvedValue(null);
    const r = await creerPageProvisoire(ID, MAINTENANT);
    expect(r).toMatchObject({ cree: true, slug: "marie-isere" });
    expect(h.tmCreate.mock.calls[0]![0].data.afficherVille).toBe(false);
  });
});
