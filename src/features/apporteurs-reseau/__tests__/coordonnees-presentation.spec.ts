/**
 * Déclaration d'entreprise (2026-12-10) : prénom, nom de famille et adresse vont dans la table NEUVE
 * `presentation_coordonnees`, chiffrés, DANS la transaction de `creerPresentation`. Aucune colonne n'est
 * ajoutée à `presentations_entreprise`. Les lectures tolèrent une table absente.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  coordCreate: vi.fn(),
  coordFindMany: vi.fn(),
  registre: vi.fn(),
}));

vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async () => new Map(),
    lireSiretsDevis: async () => new Map(),
    lireDecisionsAAttribuer: async () => new Map(),
    lireAAttribuerEnAttente: async () => [],
    ouvrirAAttribuer: vi.fn(async () => true),
    enregistrerEtablissement: vi.fn(async () => undefined),
  };
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => (v == null ? v : `enc:${v}`),
  decryptPii: (v: string | null) => (v == null ? v : v.replace(/^enc:/, "")),
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "h" }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: (...a: unknown[]) => h.registre(...a),
}));
vi.mock("@/server/registre-entreprises/annuaire", () => ({
  lireEtablissementParSiret: async () => ({ ok: false, raison: "indisponible" }),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../occupation", () => ({ priseEnChargeSocieteOccupe: vi.fn(async () => false) }));
vi.mock("../rebonds", () => ({ idsPriseDeContactRebondie: vi.fn(async () => new Set()) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: async () => ({ statut: "signe" }) },
    presentationEntreprise: {
      create: (...a: unknown[]) => h.create(...a),
      findMany: async () => [],
    },
    presentationReservation: { findMany: async () => [], create: vi.fn() },
    presentationRegistre: { upsert: async () => ({}) },
    presentationCoordonnees: {
      create: (...a: unknown[]) => h.coordCreate(...a),
      findMany: (...a: unknown[]) => h.coordFindMany(...a),
    },
    apporteurAvenant: { findFirst: async () => null, findMany: async () => [] },
    $transaction: async (f: (t: unknown) => unknown) =>
      f({
        // Art. 3.4 bis : `refusSousVerrou` relit les présentations de l'apporteur sur ce SIREN,
        // leurs établissements (mocké ci-dessus) et leurs réservations, DANS la transaction.
        presentationEntreprise: {
          create: (...a: unknown[]) => h.create(...a),
          findMany: async () => [],
        },
        presentationReservation: { findMany: async () => [], create: vi.fn() },
        presentationEtablissement: { findMany: async () => [] },
        presentationCoordonnees: { create: (...a: unknown[]) => h.coordCreate(...a) },
        teamMemberDemande: { findMany: async () => [] },
        $executeRaw: async () => 0,
      }),
  },
}));

import { lireCoordonnees, nomAffiche } from "../coordonnees-presentation";
import { creerPresentation } from "../presentations";

const MAINTENANT = new Date("2026-12-10T09:00:00Z");
const SAISIE = {
  apporteurId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  siret: "73282932000074",
  denomination: "Boulangerie Martin",
  personneNom: "Claire Durand",
  personneFonction: "Gérante",
  personneEmail: "claire@exemple.fr",
  personneTelephone: "+33639981234",
  besoin: null,
  dateEchange: null,
};
const COORDONNEES = {
  prenom: "Claire",
  nomFamille: "Durand",
  adresse: "12 rue des Fleurs, 75001 Paris",
  origine: "registre" as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.create.mockResolvedValue({ id: "p1" });
  h.coordCreate.mockResolvedValue({});
  h.coordFindMany.mockResolvedValue([]);
  h.registre.mockResolvedValue({ ok: false, raison: "indisponible" });
});

const registreDonne = (adresse: string | null) =>
  h.registre.mockResolvedValue({
    ok: true,
    entreprise: {
      denomination: "Boulangerie Martin",
      active: true,
      siret: "73282932000074",
      adresse,
      codePostal: "75001",
      ville: "PARIS",
    },
  });
const origineEcrite = () => h.coordCreate.mock.calls[0]![0].data.adresseOrigine;

describe("creerPresentation et les coordonnées séparées", () => {
  it("le client ment « registre » alors que le registre est muet : le serveur écrit « saisie »", async () => {
    await creerPresentation({ ...SAISIE, coordonnees: COORDONNEES }, MAINTENANT);
    expect(origineEcrite()).toBe("saisie");
  });

  it("le client ment « registre » avec une adresse tapée différente de celle du registre : « modifiee »", async () => {
    registreDonne("12 RUE DES FLEURS 75001 PARIS");
    await creerPresentation(
      {
        ...SAISIE,
        coordonnees: {
          ...COORDONNEES,
          adresse: "99 avenue Inventée, 75001 Paris",
          origine: "registre",
        },
      },
      MAINTENANT,
    );
    expect(origineEcrite()).toBe("modifiee");
  });

  it("adresse identique au registre (casse, accents, espaces, ponctuation près) : « registre », même si le client dit « saisie »", async () => {
    registreDonne("12  RUE DES FLEURS 75001 PARIS");
    await creerPresentation(
      { ...SAISIE, coordonnees: { ...COORDONNEES, origine: "saisie" } },
      MAINTENANT,
    );
    expect(origineEcrite()).toBe("registre");
  });

  it("écrit la ligne neuve CHIFFRÉE dans la transaction ; l'ancien personneNom garde « Prénom Nom »", async () => {
    registreDonne("12 RUE DES FLEURS 75001 PARIS");
    const r = await creerPresentation({ ...SAISIE, coordonnees: COORDONNEES }, MAINTENANT);
    expect(r).toMatchObject({ ok: true, id: "p1" });
    expect(h.coordCreate).toHaveBeenCalledTimes(1);
    expect(h.coordCreate.mock.calls[0]![0]).toEqual({
      data: {
        presentationId: "p1",
        personnePrenom: "enc:Claire",
        personneNomFamille: "enc:Durand",
        adresse: "enc:12 rue des Fleurs, 75001 Paris",
        adresseOrigine: "registre",
      },
    });
    // La table `presentations_entreprise` ne reçoit AUCUN champ neuf.
    const data = h.create.mock.calls[0]![0].data;
    expect(data.personneNom).toBe("enc:Claire Durand");
    expect(Object.keys(data)).not.toEqual(
      expect.arrayContaining(["personnePrenom", "adresse", "personneNomFamille"]),
    );
  });

  it("saisie console (sans coordonnées) : aucune ligne écrite, comportement d'avant", async () => {
    await creerPresentation(SAISIE, MAINTENANT);
    expect(h.coordCreate).not.toHaveBeenCalled();
  });

  it("échec de l'écriture des coordonnées : la création échoue (transaction annulée), jamais à moitié", async () => {
    h.coordCreate.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    await expect(
      creerPresentation({ ...SAISIE, coordonnees: COORDONNEES }, MAINTENANT),
    ).rejects.toThrow();
  });
});

describe("lireCoordonnees", () => {
  it("déchiffre ; une présentation sans ligne est absente de la carte (jamais découpée)", async () => {
    h.coordFindMany.mockResolvedValue([
      {
        presentationId: "p1",
        personnePrenom: "enc:Claire",
        personneNomFamille: "enc:Durand",
        adresse: "enc:12 rue des Fleurs, 75001 Paris",
        adresseOrigine: "modifiee",
      },
    ]);
    const m = await lireCoordonnees(["p1", "ancienne"]);
    expect(m.get("p1")).toEqual({
      prenom: "Claire",
      nomFamille: "Durand",
      adresse: "12 rue des Fleurs, 75001 Paris",
      origine: "modifiee",
    });
    expect(m.has("ancienne")).toBe(false);
  });

  it("table absente (P2021, migration pas encore passée) : carte vide, aucune erreur", async () => {
    h.coordFindMany.mockRejectedValue({ code: "P2021" });
    expect((await lireCoordonnees(["p1"])).size).toBe(0);
  });

  it("toute autre erreur remonte", async () => {
    h.coordFindMany.mockRejectedValue(new Error("base coupée"));
    await expect(lireCoordonnees(["p1"])).rejects.toThrow("base coupée");
  });

  it("nomAffiche écrit « Prénom Nom »", () => {
    expect(nomAffiche(" Claire ", " Durand ")).toBe("Claire Durand");
  });
});
