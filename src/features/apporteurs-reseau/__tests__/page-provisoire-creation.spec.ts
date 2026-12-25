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
  accordEcrit: vi.fn(),
  evenementHorsTx: vi.fn(),
  nonReliee: vi.fn(),
  tmUpdate: vi.fn(),
  refusTx: vi.fn(),
  refusListe: vi.fn(),
  dossierTx: vi.fn(),
  preavisTx: vi.fn(),
  dossiersListe: vi.fn(),
  annoncer: vi.fn(),
  indexables: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    apporteurReseau: { findUnique: h.dossier, findMany: h.dossiersListe },
    teamPageRefus: { findMany: h.refusListe },
    apporteurPageProvisoireAccord: {
      findUnique: h.accord,
      findMany: vi.fn(async () => []),
      upsert: h.accordEcrit,
      create: h.accordEcrit,
    },
    teamMemberEvent: { create: h.evenementHorsTx },
    teamMember: { findUnique: h.fiche },
    communeGeo: { findUnique: h.commune },
    city: { findFirst: h.ville },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({
        teamMember: {
          findUnique: h.tmFind,
          findFirst: (a: { where?: { contactEmailHash?: string } }) =>
            a.where?.contactEmailHash ? h.nonReliee(a) : h.slugPris(a),
          create: h.tmCreate,
          updateMany: h.tmUpdate,
        },
        teamMemberEvent: { create: h.evenement },
        teamPageRefus: { findFirst: h.refusTx },
        apporteurReseau: { findUnique: h.dossierTx },
        apporteurResiliation: { findFirst: h.preavisTx },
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
vi.mock("@/server/equipe/annonce-moteurs", () => ({ annoncerPages: h.annoncer }));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({ generiquesIndexables: h.indexables }));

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
    effaceLe: null,
    signeParSocieteAt: new Date("2026-12-10T09:00:00Z"),
    contratSigneCle: "contrats/x.pdf",
    siren: "000000000",
    adresse: null,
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
  h.nonReliee.mockResolvedValue(null);
  h.tmUpdate.mockResolvedValue({ count: 1 });
  h.refusTx.mockResolvedValue(null);
  h.refusListe.mockResolvedValue([]);
  h.dossiersListe.mockResolvedValue([]);
  h.preavisTx.mockResolvedValue(null);
  h.dossierTx.mockResolvedValue({ statut: "signe", resilieAt: null, effaceLe: null });
  h.ville.mockResolvedValue(null);
  h.slugPris.mockResolvedValue(null);
  h.tmCreate.mockImplementation(async (a: { data: { slug: string } }) => ({
    id: "m1",
    slug: a.data.slug,
  }));
  h.evenement.mockResolvedValue({});
  h.revalider.mockResolvedValue({});
  h.annoncer.mockResolvedValue({ annoncees: 1 });
  h.indexables.mockResolvedValue(true);
});

/** L'annonce n'est pas attendue : on laisse passer un tour de boucle. */
const tour = () => new Promise((r) => setTimeout(r, 0));

describe("annonce aux moteurs à la création", () => {
  it("annoncée après la revalidation, avec la fiche et sa zone", async () => {
    await creerPageProvisoire(ID, MAINTENANT);
    await vi.waitFor(() => expect(h.annoncer).toHaveBeenCalledTimes(1));
    expect(h.annoncer.mock.calls[0]![0]).toEqual([
      { memberId: "m1", slug: "marie-isere", zone: expect.any(Array), page: "generique" },
    ]);
    expect(h.annoncer.mock.invocationCallOrder[0]!).toBeGreaterThan(
      h.revalider.mock.invocationCallOrder[0]!,
    );
  });

  it("coupe-circuit des génériques : pas d'annonce", async () => {
    h.indexables.mockResolvedValue(false);
    const annoncer = vi.fn(async () => undefined);
    await creerPageProvisoire(ID, MAINTENANT, undefined, annoncer);
    await tour();
    expect(annoncer).not.toHaveBeenCalled();
  });

  it("revalidation en échec : pas d'annonce", async () => {
    const annoncer = vi.fn(async () => undefined);
    await creerPageProvisoire(ID, MAINTENANT, async () => false, annoncer);
    await tour();
    expect(annoncer).not.toHaveBeenCalled();
  });

  it("une annonce qui lève ne casse rien", async () => {
    const annoncer = vi.fn(async () => {
      throw new Error("boum");
    });
    const r = await creerPageProvisoire(ID, MAINTENANT, undefined, annoncer);
    await tour();
    expect(r).toMatchObject({ cree: true });
    expect(annoncer).toHaveBeenCalledTimes(1);
  });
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

  it("sans accord : la page est créée avec le département déduit du code postal, jamais la ville", async () => {
    h.accord.mockResolvedValue(null);
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "Marie",
      nom: "Dupont",
      email: "marie@example.invalid",
      resilieAt: null,
      effaceLe: null,
      signeParSocieteAt: new Date("2026-12-10T09:00:00Z"),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      adresse: "12 rue des Lilas, 74000 Annecy",
    });
    const r = await creerPageProvisoire(ID, MAINTENANT);
    expect(r).toMatchObject({ cree: true, slug: "marie-haute-savoie" });
    const data = h.tmCreate.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      departmentCode: "74",
      afficherVille: false,
      citySlug: null,
      consentSource: "contrat_contresigne",
    });
    const brut = JSON.stringify(data);
    for (const interdit of ["Annecy", "74000", "Lilas", "Dupont"])
      expect(brut).not.toContain(interdit);
    expect(h.evenement.mock.calls[0]![0].data.details).toEqual({
      gabarit: "provisoire-v1",
      source: "contresignature",
    });
  });

  it("sans accord et sans département déduisible : aucune page (sans_departement), rien d'inventé", async () => {
    h.accord.mockResolvedValue(null);
    for (const adresse of [
      null,
      "rue sans code postal",
      "1 place X, 98000 Monaco",
      "12 rue Z, 00000 V",
    ]) {
      h.dossier.mockResolvedValue({
        id: ID,
        statut: "signe",
        prenom: "Marie",
        nom: "Dupont",
        email: "m@x.invalid",
        resilieAt: null,
        effaceLe: null,
        signeParSocieteAt: new Date(),
        contratSigneCle: "contrats/x.pdf",
        siren: "000000000",
        adresse,
      });
      expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
        cree: false,
        motif: "sans_departement",
      });
    }
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("signé mais NON contresigné : aucune page", async () => {
    h.accord.mockResolvedValue(null);
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "Marie",
      nom: "Dupont",
      email: "m@x.invalid",
      resilieAt: null,
      effaceLe: null,
      signeParSocieteAt: null,
      adresse: "1 rue A, 38000 Grenoble",
    });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "contrat_non_signe",
    });
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("dossier résilié, même contresigné : aucune page", async () => {
    h.accord.mockResolvedValue(null);
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "Marie",
      nom: "Dupont",
      email: "m@x.invalid",
      resilieAt: new Date(),
      effaceLe: null,
      signeParSocieteAt: new Date(),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      adresse: "1 rue A, 38000 Grenoble",
    });
    expect((await creerPageProvisoire(ID, MAINTENANT)).cree).toBe(false);
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it.each([
    ["sans SIREN", { siren: null }],
    ["sans contrat signé enregistré", { contratSigneCle: null }],
  ])("dossier d'essai « signé » %s : ni page, ni fiche, rien n'est modifié", async (_n, manque) => {
    h.accord.mockResolvedValue(null);
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "Prénom Inventé",
      nom: "Nom Inventé",
      email: "essai@example.invalid",
      resilieAt: null,
      effaceLe: null,
      signeParSocieteAt: new Date("2026-12-10T09:00:00Z"),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      adresse: "1 rue A, 38000 Grenoble",
      ...manque,
    });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "contrat_non_signe",
    });
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("prénom seul partout : ni nom de famille ni initiale, majuscule sur une saisie en minuscules", async () => {
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "enc:pierre",
      nom: "enc:Zorglub",
      email: "enc:p@x.invalid",
      resilieAt: null,
      effaceLe: null,
      signeParSocieteAt: new Date(),
      contratSigneCle: "c",
      siren: "000000000",
      adresse: "1 rue A, 38000 Grenoble",
    });
    await creerPageProvisoire(ID, MAINTENANT);
    const data = h.tmCreate.mock.calls[0]![0].data;
    expect(data.firstName).toBe("Pierre");
    expect(data.slug).toBe("pierre-isere");
    const brut = JSON.stringify(data);
    expect(brut).not.toMatch(/Zorglub|zorglub/);
  });

  it("dossier effacé : aucune page", async () => {
    h.accord.mockResolvedValue(null);
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "Marie",
      nom: "Dupont",
      email: "m@x.invalid",
      resilieAt: null,
      effaceLe: new Date(),
      signeParSocieteAt: new Date(),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      adresse: "1 rue A, 38000 Grenoble",
    });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "dossier_efface",
    });
  });

  it("page retirée ou refusée par la personne (exclusion commune), sans accord : aucune page", async () => {
    h.accord.mockResolvedValue(null);
    for (const e of ["retire", "refus", "preavis", "non_signe"]) {
      h.exclusion.mockResolvedValue(e);
      expect((await creerPageProvisoire(ID, MAINTENANT)).cree).toBe(false);
    }
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("fiche existante (page retirée, essai, brouillon) sans accord : jamais recréée", async () => {
    h.accord.mockResolvedValue(null);
    h.fiche.mockResolvedValue({
      id: "retiree",
      status: "retire",
      provisoireEnLigneAt: null,
      publishedAt: null,
      withdrawnAt: new Date(),
    });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "fiche_existante",
    });
  });

  it("aucune ligne d'accord n'est jamais écrite par la création", async () => {
    h.accord.mockResolvedValue(null);
    h.dossier.mockResolvedValue({
      id: ID,
      statut: "signe",
      prenom: "Marie",
      nom: "Dupont",
      email: "m@x.invalid",
      resilieAt: null,
      effaceLe: null,
      signeParSocieteAt: new Date(),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      adresse: "1 rue A, 20000 Ajaccio",
    });
    await creerPageProvisoire(ID, MAINTENANT);
    expect(h.accordEcrit).not.toHaveBeenCalled();
    expect(h.tmCreate.mock.calls[0]![0].data.departmentCode).toBe("2A");
  });

  it("revalidation en échec : trace sans donnée personnelle pour le filet, la page reste créée", async () => {
    const revalider = vi.fn(async () => {
      throw new Error("cache");
    });
    const r = await creerPageProvisoire(ID, MAINTENANT, revalider);
    expect(r.cree).toBe(true);
    const actions = h.evenement.mock.calls.map((c) => c[0].data.action);
    expect(actions).toEqual(["provisoire.creee"]);
    expect(h.evenementHorsTx).toHaveBeenCalledWith({
      data: {
        memberId: "m1",
        action: "provisoire.revalidation_a_faire",
        actor: "systeme",
        details: {},
      },
    });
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
      effaceLe: null,
      signeParSocieteAt: new Date("2026-12-10T09:00:00Z"),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      adresse: null,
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
    h.fiche.mockResolvedValue({
      id: "deja",
      status: "publie",
      provisoireEnLigneAt: null,
      publishedAt: new Date(),
      withdrawnAt: null,
    });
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
      effaceLe: null,
      signeParSocieteAt: new Date("2026-12-10T09:00:00Z"),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      adresse: null,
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
      effaceLe: null,
      signeParSocieteAt: new Date("2026-12-10T09:00:00Z"),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      adresse: null,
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
      effaceLe: null,
      signeParSocieteAt: new Date("2026-12-10T09:00:00Z"),
      contratSigneCle: "contrats/x.pdf",
      siren: "000000000",
      adresse: null,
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

describe("CARTE-2B : doublon, fiche jamais publiée, retrait, essai, refus relu, revalidation", () => {
  const FICHE_ATTENTE = {
    id: "att1",
    slug: "marie-dupont-grenoble",
    status: "a_valider",
    provisoireEnLigneAt: null,
    publishedAt: null,
    withdrawnAt: null,
    apporteurReseauId: ID,
    departmentCode: null,
    latitude: null,
    longitude: null,
    locationLabel: null,
  };
  const DOSSIER_ADRESSE = {
    id: ID,
    statut: "signe",
    prenom: "Marie",
    nom: "Dupont",
    email: "marie@example.invalid",
    resilieAt: null,
    effaceLe: null,
    signeParSocieteAt: new Date("2026-12-10T09:00:00Z"),
    contratSigneCle: "contrats/x.pdf",
    siren: "000000000",
    adresse: "1 rue A, 38000 Grenoble",
  };

  it("3 : fiche de même e-mail non reliée et PUBLIÉE : rien n'est créé (fiche_existante)", async () => {
    h.nonReliee.mockResolvedValue({
      ...FICHE_ATTENTE,
      id: "pub",
      status: "publie",
      publishedAt: new Date(),
      apporteurReseauId: null,
    });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "fiche_existante",
    });
    expect(h.tmCreate).not.toHaveBeenCalled();
    expect(h.tmUpdate).not.toHaveBeenCalled();
  });

  it("B : fiche de même e-mail non reliée au statut retiré : rien n'est recréé, le retrait l'emporte", async () => {
    h.nonReliee.mockResolvedValue({
      ...FICHE_ATTENTE,
      status: "retire",
      withdrawnAt: new Date(),
      apporteurReseauId: null,
    });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "fiche_existante",
    });
    expect(h.tmCreate).not.toHaveBeenCalled();
    expect(h.tmUpdate).not.toHaveBeenCalled();
  });

  it("3 : fiche non publiée non reliée : reliée au dossier et rendue générique, jamais de seconde fiche", async () => {
    h.nonReliee.mockResolvedValue({ ...FICHE_ATTENTE, apporteurReseauId: null });
    h.dossier.mockResolvedValue(DOSSIER_ADRESSE);
    const r = await creerPageProvisoire(ID, MAINTENANT);
    expect(r).toMatchObject({ cree: true, memberId: "att1" });
    expect(h.tmCreate).not.toHaveBeenCalled();
    const { where, data } = h.tmUpdate.mock.calls[0]![0];
    expect(where).toMatchObject({ id: "att1", apporteurReseauId: null, publishedAt: null });
    expect(data).toMatchObject({ apporteurReseauId: ID, provisoireEnLigneAt: MAINTENANT });
    // Statut, textes et photos jamais écrasés.
    for (const k of ["status", "bioMd", "photoStoragePath", "photoKind", "firstName"])
      expect(data).not.toHaveProperty(k);
  });

  it("A : fiche liée jamais publiée (a_valider) : cette ligne devient la page générique, adresse sans nom ni ville", async () => {
    h.fiche.mockResolvedValue(FICHE_ATTENTE);
    h.tmFind.mockResolvedValue(FICHE_ATTENTE);
    h.dossier.mockResolvedValue(DOSSIER_ADRESSE);
    const r = await creerPageProvisoire(ID, MAINTENANT);
    expect(r).toMatchObject({ cree: true, slug: "marie-isere", memberId: "att1" });
    expect(h.tmCreate).not.toHaveBeenCalled();
    const { data } = h.tmUpdate.mock.calls[0]![0];
    expect(data).toMatchObject({
      slug: "marie-isere",
      provisoireEnLigneAt: MAINTENANT,
      showOnMap: true,
      departmentCode: "38",
    });
    for (const k of ["status", "bioMd", "photoStoragePath", "jobTitle"])
      expect(data).not.toHaveProperty(k);
    expect(JSON.stringify(data)).not.toMatch(/Dupont|dupont|Grenoble/);
    expect(h.evenement.mock.calls[0]![0].data.action).toBe("provisoire.generique_posee");
  });

  it.each([
    ["publiée", { status: "publie", publishedAt: new Date() }],
    ["retirée", { status: "retire", withdrawnAt: new Date() }],
    ["déjà générique", { status: "provisoire", provisoireEnLigneAt: new Date() }],
  ])("A : fiche liée %s : on n'y touche pas", async (_n, extra) => {
    h.fiche.mockResolvedValue({ ...FICHE_ATTENTE, ...extra });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "fiche_existante",
    });
    expect(h.tmUpdate).not.toHaveBeenCalled();
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("C : dossier d'essai (SIREN de la Société) : ni page ni fiche", async () => {
    h.dossier.mockResolvedValue({ ...DOSSIER_ADRESSE, siren: "108018631" });
    h.dossiersListe.mockResolvedValue([
      { id: ID, siren: "108018631", nom: "Dupont", email: "m@x.invalid", noteInterne: null },
    ]);
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({
      cree: false,
      motif: "dossier_essai",
    });
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("9 : refus posé pendant le calcul (relu dans la transaction) : rien n'est créé", async () => {
    h.refusTx.mockResolvedValue({ apporteurId: ID });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({ cree: false, motif: "exclu" });
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("9 : résiliation ouverte pendant le calcul (relue dans la transaction) : rien n'est créé", async () => {
    h.preavisTx.mockResolvedValue({ apporteurId: ID });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({ cree: false, motif: "exclu" });
    h.preavisTx.mockResolvedValue(null);
    h.dossierTx.mockResolvedValue({ statut: "signe", resilieAt: new Date(), effaceLe: null });
    expect(await creerPageProvisoire(ID, MAINTENANT)).toEqual({ cree: false, motif: "exclu" });
    expect(h.tmCreate).not.toHaveBeenCalled();
  });

  it("4 : revalidation qui rend false (worker) : notée « à faire », jamais « faite »", async () => {
    const r = await creerPageProvisoire(
      ID,
      MAINTENANT,
      vi.fn(async () => false),
    );
    expect(r.cree).toBe(true);
    const actions = h.evenementHorsTx.mock.calls.map((c) => c[0].data.action);
    expect(actions).toEqual(["provisoire.revalidation_a_faire"]);
  });

  it("4 : revalidation réussie : aucune trace « à faire »", async () => {
    await creerPageProvisoire(
      ID,
      MAINTENANT,
      vi.fn(async () => true),
    );
    expect(h.evenementHorsTx).not.toHaveBeenCalled();
  });

  it("8 : « conflit » (adresse prise) n'est pas une erreur journalisée", async () => {
    const { journaliserNonCreation } = await import("../page-provisoire");
    const { signalerErreurReseau } = await import("../signaler");
    journaliserNonCreation({ cree: false, motif: "conflit" }, "test");
    expect(signalerErreurReseau).not.toHaveBeenCalled();
    journaliserNonCreation({ cree: false, motif: "sans_departement" }, "test");
    expect(signalerErreurReseau).toHaveBeenCalledTimes(1);
  });
});
