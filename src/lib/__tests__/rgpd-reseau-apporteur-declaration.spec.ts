import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const presFindMany = vi.fn();
const appFindUnique = vi.fn();
const coordFindMany = vi.fn();
const dementiFindMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurListe: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurListeInterlocuteur: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    apporteurTransmission: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    presentationContact: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    crmReseauCandidatSynchro: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    submission: { findMany: async () => [] },
    // SIRET de l'établissement (2026-10-08) : aucun dans ces scénarios.
    apporteurReseauSiret: { findUnique: async () => null },
    apporteurReseau: { findUnique: (...a: unknown[]) => appFindUnique(...a) },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    teamMemberDemandeAppel: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    apporteurChangementEmail: {
      findMany: async () => [],
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    presentationCoordonnees: { findMany: (...a: unknown[]) => coordFindMany(...a) },
    presentationComplement: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationEntreprise: { findMany: (...a: unknown[]) => presFindMany(...a) },
    crmReseauDementi: { findMany: (...a: unknown[]) => dementiFindMany(...a) },
    apporteurAvenant: { findMany: async () => [] },
    teamPageAvenant: { findMany: async () => [] },
    apporteurPageProvisoireAccord: { findUnique: async () => null },
    pieceApporteur: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));
vi.mock("@/lib/chiffrer-parole", () => ({ dechiffrerParoleOuNull: (v: string | null) => v }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

describe("RGPD — export de la personne présentée par formulaire", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    appFindUnique.mockResolvedValue(null);
    coordFindMany.mockResolvedValue([]);
    dementiFindMany.mockResolvedValue([]);
  });

  it("restitue la fonction et la date du contact déclarées", async () => {
    const contact = new Date("2026-10-01T00:00:00Z");
    presFindMany.mockResolvedValue([
      {
        id: "p1",
        denomination: "Boulangerie Martin",
        personneNom: "enc:Claire Durand",
        personneFonction: "Gérante",
        personneTelephone: "enc:0612345678",
        dateEchange: contact,
        recueAt: new Date("2026-10-05T10:00:00Z"),
      },
    ]);
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.presenteePar[0]).toMatchObject({
      nom: "Claire Durand",
      fonction: "Gérante",
      telephone: "0612345678",
      contactLe: contact,
    });
    // La requête demande bien la date du contact.
    expect(presFindMany.mock.calls[0]![0].select.dateEchange).toBe(true);
  });

  it("restitue prénom, nom de famille et adresse séparés des déclarations d'après le 10/12/2026", async () => {
    presFindMany.mockResolvedValue([
      {
        id: "p1",
        denomination: "Boulangerie Martin",
        personneNom: "enc:Claire Durand",
        personneFonction: "Gérante",
        personneTelephone: null,
        dateEchange: null,
        recueAt: new Date("2026-12-10T10:00:00Z"),
      },
      {
        id: "p0",
        denomination: "Ancienne",
        personneNom: "enc:Jean Pierre Dupont",
        personneFonction: null,
        personneTelephone: null,
        dateEchange: null,
        recueAt: new Date("2026-10-05T10:00:00Z"),
      },
    ]);
    coordFindMany.mockResolvedValue([
      {
        presentationId: "p1",
        personnePrenom: "enc:Claire",
        personneNomFamille: "enc:Durand",
        adresse: "enc:12 rue des Fleurs, 75001 Paris",
      },
    ]);
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.presenteePar[0]).toMatchObject({
      prenom: "Claire",
      nomFamille: "Durand",
      adresse: "12 rue des Fleurs, 75001 Paris",
    });
    // Une déclaration d'avant : son nom d'origine, jamais découpé.
    expect(r.presenteePar[1]).toMatchObject({
      nom: "Jean Pierre Dupont",
      prenom: null,
      nomFamille: null,
      adresse: null,
    });
  });

  it("table des coordonnées absente (P2021) : l'export se fait quand même", async () => {
    presFindMany.mockResolvedValue([
      {
        id: "p1",
        denomination: "X",
        personneNom: "enc:A B",
        personneFonction: null,
        personneTelephone: null,
        dateEchange: null,
        recueAt: new Date("2026-10-05T10:00:00Z"),
      },
    ]);
    coordFindMany.mockRejectedValue({ code: "P2021" });
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.presenteePar[0]).toMatchObject({ nom: "A B", prenom: null, adresse: null });
  });
});

describe("RGPD — export du démenti d'une présentation", () => {
  const presentation = (id: string) => ({
    id,
    denomination: "Entreprise fictive",
    personneNom: "enc:Personne Fictive",
    personneFonction: null,
    personneTelephone: null,
    dateEchange: null,
    recueAt: new Date("2026-12-20T10:00:00Z"),
  });
  const noteLe = new Date("2026-12-22T09:00:00Z");
  const confirmeLe = new Date("2026-12-22T09:00:01Z");
  const exporter = () => exporterReseauApporteurPour("personne@exemple.invalid");

  beforeEach(() => {
    vi.clearAllMocks();
    appFindUnique.mockResolvedValue(null);
    coordFindMany.mockResolvedValue([]);
    dementiFindMany.mockResolvedValue([]);
    presFindMany.mockResolvedValue([presentation("p1"), presentation("p2")]);
  });

  it("rend le démenti confirmé, sur la seule présentation qui en a un", async () => {
    dementiFindMany.mockResolvedValue([
      { presentationId: "p1", dementiPar: "personne", saisiLe: noteLe, confirmeLe },
    ]);
    const r = await exporter();
    expect(r.presenteePar[0]!.dementi).toEqual({ par: "personne", noteLe, confirmeLe });
    expect(r.presenteePar[1]).not.toHaveProperty("dementi");
    expect(dementiFindMany).toHaveBeenCalledWith({
      // Une saisie dont le démenti a été refusé reste non confirmée : elle n'est jamais rendue.
      where: { presentationId: { in: ["p1", "p2"] }, confirmeLe: { not: null } },
      select: { presentationId: true, dementiPar: true, saisiLe: true, confirmeLe: true },
    });
  });

  it("sans démenti : aucun champ", async () => {
    const r = await exporter();
    for (const p of r.presenteePar) expect(p).not.toHaveProperty("dementi");
  });

  it.each(["P2021", "P2022"])("table ou colonne absente (%s) : export inchangé", async (code) => {
    const attendu = await exporter();
    dementiFindMany.mockRejectedValue(Object.assign(new Error("absent"), { code }));
    expect(await exporter()).toEqual(attendu);
  });

  it("toute autre erreur remonte", async () => {
    dementiFindMany.mockRejectedValue(Object.assign(new Error("panne"), { code: "P1001" }));
    await expect(exporter()).rejects.toThrow("panne");
  });

  it("aucune présentation : aucune lecture", async () => {
    presFindMany.mockResolvedValue([]);
    await exporter();
    expect(dementiFindMany).not.toHaveBeenCalled();
  });
});
