import { beforeEach, describe, expect, it, vi } from "vitest";

// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
// RGPD du réseau d'apporteurs : l'effacement supprime aussi les PDF signés de R2 (hors
// conservation légale) ; l'export art. 15 restitue e-mail, IBAN, commissions et la preuve
// de signature (sans le texte du contrat).
vi.mock("server-only", () => ({}));
// Le retrait de la page publique a ses propres essais (PostgreSQL) : ici, aucune page.
vi.mock("@/lib/rgpd-page-publique", () => ({ pagePubliqueEnLigne: async () => null }));
vi.mock("@/features/apporteurs-reseau/page-equipe-retrait", () => ({
  retirerPageEquipeDeLApporteur: async () => ({ etat: "aucune_fiche" }),
}));

const h = vi.hoisted(() => ({
  appFindUnique: vi.fn(),
  appUpdate: vi.fn(),
  presUpdateMany: vi.fn(),
  presFindMany: vi.fn(),
  dementiFindMany: vi.fn(),
  contenuDeleteMany: vi.fn(),
  pieceUpdateMany: vi.fn(),
  pieceFindMany: vi.fn(),
  commissionFindMany: vi.fn(),
  deleteFromR2: vi.fn(),
  captureException: vi.fn(),
  messagesFindMany: vi.fn(),
  fileUpdateMany: vi.fn(),
  brouillonFind: vi.fn(),
  refusFind: vi.fn(),
  annoncesFindMany: vi.fn(),
  oppositionFindUnique: vi.fn(),
  changementFindMany: vi.fn(),
  changementFindFirst: vi.fn(),
  blocagesFindMany: vi.fn(),
  absencesFindMany: vi.fn(),
  changementUpdateMany: vi.fn(),
  origineFindMany: vi.fn(),
  origineUpdateMany: vi.fn(),
}));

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
    apporteurCarteCode: { updateMany: async () => ({ count: 0 }) },
    teamMemberDemande: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMemberDemandeAppel: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    // SIRET de l'établissement (2026-10-08) : aucun dans ces scénarios.
    apporteurReseauSiret: { findUnique: async () => null },
    crmReseauSynchro: { findUnique: async () => null },
    // Primes de challenge (lot I, #2464) : aucune dans ces scénarios.
    challengePrime: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    challengeDecisionJournee: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurReseauOpposition: {
      findUnique: (...a: unknown[]) => h.oppositionFindUnique(...a),
    },
    apporteurAvenant: { findMany: async () => [] },
    teamPageAvenant: { findMany: async () => [] },
    apporteurPageProvisoireAccord: { findUnique: async () => null },
    challengeAnnonce: { findMany: (...a: unknown[]) => h.annoncesFindMany(...a) },
    challengeMandatFacture: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    challengeAcceptation: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMember: { findMany: async () => [] },
    teamMemberPhoto: { findMany: async () => [] },
    apporteurRetour: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurMessageRecu: {
      findMany: (...a: unknown[]) => h.messagesFindMany(...a),
      deleteMany: async () => ({ count: 0 }),
    },
    // Appels de relance « À appeler » : aucun dans ces scénarios.
    apporteurAppel: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    // Historique des connexions (lot 7) : aucun dans ces scénarios.
    apporteurConnexion: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    // Changements d'adresse e-mail (plan 2026-12-12) : aucun dans la plupart des scénarios.
    apporteurBlocageDeclaration: { findMany: (...a: unknown[]) => h.blocagesFindMany(...a) },
    apporteurIndisponibilite: { findMany: (...a: unknown[]) => h.absencesFindMany(...a) },
    siteSetting: { updateMany: async () => ({ count: 0 }), findUnique: async () => null },
    apporteurChangementEmail: {
      findMany: (...a: unknown[]) => h.changementFindMany(...a),
      findFirst: (...a: unknown[]) => h.changementFindFirst(...a),
      updateMany: (...a: unknown[]) => h.changementUpdateMany(...a),
    },
    teamPageBrouillon: { findUnique: (...a: unknown[]) => h.brouillonFind(...a) },
    teamPageRefus: { findUnique: (...a: unknown[]) => h.refusFind(...a) },
    // File d'attente du réseau (2026-11-30) : les déclarations d'un apporteur effacé s'éteignent.
    declarationEnAttente: {
      updateMany: (...a: unknown[]) => h.fileUpdateMany(...a),
    },
    apporteurReseau: {
      findUnique: (...a: unknown[]) => h.appFindUnique(...a),
      update: (...a: unknown[]) => h.appUpdate(...a),
    },
    presentationCoordonnees: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    crmReseauDementi: { findMany: (...a: unknown[]) => h.dementiFindMany(...a) },
    presentationComplement: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationEntreprise: {
      updateMany: (...a: unknown[]) => h.presUpdateMany(...a),
      findMany: (...a: unknown[]) => h.presFindMany(...a),
    },
    pieceApporteurContenu: { deleteMany: (...a: unknown[]) => h.contenuDeleteMany(...a) },
    apporteurFactureRecue: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    activityLog: { findMany: async () => [] },
    pieceApporteur: {
      updateMany: (...a: unknown[]) => h.pieceUpdateMany(...a),
      findMany: (...a: unknown[]) => h.pieceFindMany(...a),
    },
    commissionApporteur: { findMany: (...a: unknown[]) => h.commissionFindMany(...a) },
    // Origine des ventes (lot 5-C1).
    factureFormation: { findMany: async () => [{ id: "fac-1", devisId: null }] },
    challengeHistorique: { findMany: async () => [] },
    venteOrigine: {
      findMany: (...a: unknown[]) => h.origineFindMany(...a),
      updateMany: (...a: unknown[]) => h.origineUpdateMany(...a),
    },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));
vi.mock("@/lib/chiffrer-parole", () => ({ dechiffrerParoleOuNull: (v: string | null) => v }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
}));
vi.mock("@/lib/r2-storage", () => ({
  deleteFromR2: (...a: unknown[]) => h.deleteFromR2(...a),
}));
vi.mock("@sentry/nextjs", () => ({
  captureException: (...a: unknown[]) => h.captureException(...a),
}));
vi.mock("@/server/partners-sync/producteurs/client", () => ({
  chargeClientAvant: vi.fn(),
  emettreFaitClient: vi.fn(),
}));

import { eraseReseauApporteurForEmail } from "../rgpd-erase";
import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => {
  vi.clearAllMocks();
  h.blocagesFindMany.mockReset();
  h.blocagesFindMany.mockResolvedValue([]);
  h.absencesFindMany.mockReset();
  h.absencesFindMany.mockResolvedValue([]);
  h.presUpdateMany.mockResolvedValue({ count: 0 });
  h.presFindMany.mockResolvedValue([]);
  h.dementiFindMany.mockReset();
  h.dementiFindMany.mockResolvedValue([]);
  h.pieceFindMany.mockResolvedValue([]);
  h.commissionFindMany.mockReset();
  h.commissionFindMany.mockResolvedValue([]);
  h.fileUpdateMany.mockResolvedValue({ count: 0 });
  h.brouillonFind.mockReset();
  h.refusFind.mockReset();
  h.brouillonFind.mockResolvedValue(null);
  h.refusFind.mockResolvedValue(null);
  h.annoncesFindMany.mockResolvedValue([]);
  h.oppositionFindUnique.mockReset();
  h.oppositionFindUnique.mockResolvedValue(null);
  h.changementFindMany.mockReset();
  h.changementFindFirst.mockReset();
  h.changementUpdateMany.mockReset();
  h.changementFindMany.mockResolvedValue([]);
  h.changementFindFirst.mockResolvedValue(null);
  h.changementUpdateMany.mockResolvedValue({ count: 0 });
  h.origineFindMany.mockResolvedValue([]);
  h.origineUpdateMany.mockResolvedValue({ count: 0 });
});

const commissionsDe = async (a: { where?: { apporteurId?: unknown } }) =>
  a.where?.apporteurId === ID ? [{ activite: "audit", factureId: "fac-1" }] : [];

describe("effacement : l'origine de ses ventes", () => {
  it("l'effacement vide la preuve et le motif, sans supprimer la ligne", async () => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      signeParSocieteAt: null,
      contratCle: null,
      contratSigneCle: null,
      _count: { commissions: 1 },
    });
    h.commissionFindMany.mockImplementation(commissionsDe);
    await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(h.origineUpdateMany).toHaveBeenCalledWith({
      where: { factureId: { in: ["fac-1"] } },
      data: { preuve: null, motif: null },
    });
  });
});

describe("effacement : la file d'attente du réseau s'éteint", () => {
  it("les déclarations en attente ou informées de l'apporteur passent à « eteinte », sans suppression", async () => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      signeParSocieteAt: null,
      contratCle: null,
      contratSigneCle: null,
      _count: { commissions: 0 },
    });
    await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(h.fileUpdateMany).toHaveBeenCalledWith({
      where: { apporteurId: ID, statut: { in: ["en_attente", "informee"] } },
      data: { statut: "eteinte", clotureeAt: expect.any(Date) },
    });
  });

  it("table de file absente (P2021) : l'effacement aboutit quand même", async () => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      signeParSocieteAt: null,
      contratCle: null,
      contratSigneCle: null,
      _count: { commissions: 0 },
    });
    h.fileUpdateMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(r.apporteur).toBe("efface");
  });
});

describe("effacement : les changements d'adresse e-mail sont neutralisés, jamais supprimés", () => {
  const fiche = (commissions: number) => ({
    id: ID,
    signeParSocieteAt: null,
    contratCle: null,
    contratSigneCle: null,
    _count: { commissions },
  });

  it.each([
    ["dossier effacé", 0, "efface"],
    ["dossier conservé (commissions)", 1, "conserve_obligation_legale"],
  ])(
    "%s : adresses, empreintes et masques vidés, efface_at posé, ligne gardée",
    async (_n, commissions, attendu) => {
      h.appFindUnique.mockResolvedValue(fiche(commissions));
      const r = await eraseReseauApporteurForEmail("claire@exemple.fr");
      expect(r.apporteur).toBe(attendu);
      expect(h.changementUpdateMany).toHaveBeenCalledTimes(1);
      const a = h.changementUpdateMany.mock.calls[0]![0];
      expect(a.where).toEqual({ apporteurId: ID, effaceAt: null });
      expect(a.data).toMatchObject({
        ancienEmail: null,
        nouvelEmail: null,
        ancienEmailHash: null,
        nouvelEmailHash: null,
        ancienMasque: "[effacé]",
        nouveauMasque: "[effacé]",
      });
      expect(a.data.effaceAt).toBeInstanceOf(Date);
    },
  );

  it("table absente (P2021) : l'effacement aboutit quand même", async () => {
    h.appFindUnique.mockResolvedValue(fiche(0));
    h.changementUpdateMany.mockRejectedValue(
      Object.assign(new Error("absente"), { code: "P2021" }),
    );
    expect((await eraseReseauApporteurForEmail("claire@exemple.fr")).apporteur).toBe("efface");
  });

  it("toute autre panne remonte (pas d'effacement à moitié silencieux)", async () => {
    h.appFindUnique.mockResolvedValue(fiche(0));
    h.changementUpdateMany.mockRejectedValue(new Error("base muette"));
    await expect(eraseReseauApporteurForEmail("claire@exemple.fr")).rejects.toThrow("base muette");
  });
});

describe("effacement : les PDF signés quittent R2 si le dossier n'est pas conservé", () => {
  it("dossier sans contresignature ni commission : PDF supprimés, clés retirées de la base", async () => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      signeParSocieteAt: null,
      contratCle: `apporteurs/${ID}/contrat-v2-apporteur-abcdef01.pdf`,
      contratSigneCle: null,
      _count: { commissions: 0 },
    });
    const r = await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(r.apporteur).toBe("efface");
    expect(h.deleteFromR2).toHaveBeenCalledTimes(1);
    expect(h.deleteFromR2).toHaveBeenCalledWith(
      `apporteurs/${ID}/contrat-v2-apporteur-abcdef01.pdf`,
    );
    const data = h.appUpdate.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      contratCle: null,
      contratSha256: null,
      contratSigneCle: null,
      contratSigneSha256: null,
    });
  });

  it("dossier conservé par obligation légale (contresigné) : AUCUN PDF supprimé", async () => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      signeParSocieteAt: new Date(),
      contratCle: "k1",
      contratSigneCle: "k2",
      _count: { commissions: 0 },
    });
    const r = await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(r.apporteur).toBe("conserve_obligation_legale");
    expect(h.deleteFromR2).not.toHaveBeenCalled();
    expect(h.appUpdate.mock.calls[0]![0].data).not.toHaveProperty("contratCle");
  });

  it.each([
    [
      "vrai dossier contresigné dont le PDF manque : conservé, signalé",
      null,
      "conserve_obligation_legale",
      1,
    ],
    ["dossier d'essai dans le même état : effacé", "ESSAI recette 10/12/2026", "efface", 0],
  ])("%s", async (_n, noteInterne, attendu, signalements) => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      signeParSocieteAt: new Date(),
      contratCle: null,
      contratSigneCle: null,
      noteInterne,
      _count: { commissions: 0 },
    });
    const r = await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(r.apporteur).toBe(attendu);
    expect(r.contratSansPdf).toBe(signalements === 1 ? true : undefined);
    expect(h.captureException).toHaveBeenCalledTimes(signalements);
    expect(JSON.stringify(h.captureException.mock.calls)).not.toContain("claire");
  });

  it("essai gardé pour sa commission : la marque d'essai reste, le reste de la note part", async () => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      signeParSocieteAt: new Date(),
      contratCle: null,
      contratSigneCle: null,
      noteInterne: "ESSAI recette 10/12/2026 : appeler Claire",
      _count: { commissions: 1 },
    });
    const r = await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(r.apporteur).toBe("conserve_obligation_legale");
    expect(r.contratSansPdf).toBeUndefined();
    const note = h.appUpdate.mock.calls[0]![0].data.noteInterne as string;
    expect(note.startsWith("ESSAI recette ")).toBe(true);
    expect(note).not.toContain("Claire");
  });

  it("dossier avec commissions : conservé, PDF gardés", async () => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      signeParSocieteAt: null,
      contratCle: "k1",
      contratSigneCle: null,
      _count: { commissions: 2 },
    });
    expect((await eraseReseauApporteurForEmail("c@e.fr")).apporteur).toBe(
      "conserve_obligation_legale",
    );
    expect(h.deleteFromR2).not.toHaveBeenCalled();
  });

  it("panne de R2 : l'effacement n'est pas bloqué, l'erreur est signalée sans donnée personnelle", async () => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      signeParSocieteAt: null,
      contratCle: "k1",
      contratSigneCle: null,
      _count: { commissions: 0 },
    });
    h.deleteFromR2.mockRejectedValue(new Error("R2 indisponible"));
    const r = await eraseReseauApporteurForEmail("claire@exemple.fr");
    expect(r.apporteur).toBe("efface");
    expect(h.captureException).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.captureException.mock.calls[0]![1])).not.toContain("claire");
    expect(h.appUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("export art. 15 : l'apporteur retrouve tout ce qui le concerne", () => {
  const signature = {
    nomTape: "Claire Durand",
    signeAt: "2026-10-05T12:34:00.000Z",
    ipHash: "hash-ip",
    navigateur: "Chrome sur Android",
    acceptations: ["a1", "a2"],
    declarations: ["d1"],
    texteSha256: "f".repeat(64),
    valeurs: { identite: "Claire DURAND", siren: "732829320" },
    texte: "TEXTE COMPLET DU CONTRAT signé par Claire DURAND",
  };

  beforeEach(() => {
    h.messagesFindMany.mockReset();
    h.messagesFindMany.mockResolvedValue([]);
    h.appFindUnique.mockResolvedValue({
      id: ID,
      prenom: "enc:Claire",
      nom: "enc:Durand",
      email: "enc:claire@exemple.fr",
      telephone: "enc:0612345678",
      iban: "enc:FR7630006000011234567890189",
      noteInterne: "Rappeler en novembre",
      signatureApporteur: signature,
      siren: "732829320",
      denomination: "Durand Conseil",
      adresse: "1 rue des Alpes",
      statut: "signe",
      regimeTva: "franchise_293b",
      signeParApporteurAt: new Date("2026-10-05T12:34:00Z"),
      signeParSocieteAt: new Date("2026-10-06T09:00:00Z"),
    });
    h.commissionFindMany.mockResolvedValue([
      {
        activite: "audit",
        parrainage: false,
        factureHtCents: 200_000,
        montantCents: 60_000,
        statut: "versee",
        creeAt: new Date("2026-10-10T00:00:00Z"),
        verseeAt: new Date("2026-11-03T00:00:00Z"),
        autofactureNumero: "AXI-APP-2026-0001",
      },
    ]);
  });

  it("l'origine de ses ventes, avec la preuve et le motif", async () => {
    h.commissionFindMany.mockReset();
    h.commissionFindMany.mockImplementation(commissionsDe);
    const ligne = { origine: "trouvee_par_apporteur", preuve: "preuve fictive", motif: null };
    h.origineFindMany.mockResolvedValue([
      { ...ligne, factureId: "fac-1", poseeLe: new Date("2026-12-10T00:00:00Z") },
    ]);
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.apporteur!.originesVentes).toMatchObject([ligne]);
  });

  it("ses entreprises présentées ne disent rien d'un démenti : qui l'a démenti est la donnée d'un tiers", async () => {
    // Présentée par personne ; la seconde lecture rend les présentations de l'apporteur.
    h.presFindMany.mockImplementation(async (q: { where: { apporteurId?: string } }) =>
      q.where.apporteurId
        ? [{ denomination: "Entreprise fictive", recueAt: new Date(0), statut: "dementie" }]
        : [],
    );
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(h.dementiFindMany).not.toHaveBeenCalled();
    expect(r.apporteur!.entreprisesPresentees).toEqual([
      { entreprise: "Entreprise fictive", presenteeLe: new Date(0), statut: "dementie" },
    ]);
  });

  it("inclut e-mail et IBAN déchiffrés, les commissions et la preuve de signature", async () => {
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    const a = r.apporteur!;
    expect(a.email).toBe("claire@exemple.fr");
    expect(a.iban).toBe("FR7630006000011234567890189");
    expect(a.commissions).toEqual([
      {
        activite: "audit",
        parrainage: false,
        factureHtCents: 200_000,
        montantCents: 60_000,
        statut: "versee",
        creeLe: new Date("2026-10-10T00:00:00Z"),
        verseeLe: new Date("2026-11-03T00:00:00Z"),
        autofacture: "AXI-APP-2026-0001",
      },
    ]);
    expect(a.preuveSignature).toEqual({
      nomTape: "Claire Durand",
      signeLe: "2026-10-05T12:34:00.000Z",
      navigateur: "Chrome sur Android",
      empreinteTexte: "f".repeat(64),
      acceptations: ["a1", "a2"],
      declarations: ["d1"],
    });
  });

  it("changements d'adresse e-mail : lignes restituées avec les adresses MASQUÉES, jamais en clair ni l'empreinte d'IP", async () => {
    h.changementFindMany.mockResolvedValue([
      {
        demandeeAt: new Date("2026-12-12T10:00:00Z"),
        origine: "espace",
        statut: "confirmee",
        ancienMasque: "a***@exemple.invalid",
        nouveauMasque: "n***@exemple.invalid",
        confirmeeAt: new Date("2026-12-12T11:00:00Z"),
        demandeNavigateur: "Chrome · Windows",
      },
    ]);
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(h.changementFindMany.mock.calls[0]![0].where).toEqual({ apporteurId: ID });
    expect(r.apporteur!.changementsEmail).toEqual([
      {
        le: new Date("2026-12-12T10:00:00Z"),
        origine: "espace",
        statut: "confirmee",
        ancienne: "a***@exemple.invalid",
        nouvelle: "n***@exemple.invalid",
        confirmeLe: new Date("2026-12-12T11:00:00Z"),
        appareil: "Chrome · Windows",
      },
    ]);
    const demande = h.changementFindMany.mock.calls[0]![0].select;
    expect(Object.keys(demande)).not.toContain("demandeIpHash");
    expect(Object.keys(demande)).not.toContain("ancienEmail");
    expect(Object.keys(demande)).not.toContain("nouvelEmail");
  });

  it("table des changements absente (P2021) : liste vide, l'export aboutit", async () => {
    h.changementFindMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.apporteur!.changementsEmail).toEqual([]);
  });

  it("JAMAIS de repli par une adresse d'historique : l'ANCIENNE adresse d'une ligne confirmée ne livre rien (aucun IBAN, téléphone ni note interne)", async () => {
    const fiche = await h.appFindUnique({ where: { id: ID } });
    // La fiche ne porte plus l'ancienne empreinte : la recherche directe ne trouve rien.
    h.appFindUnique.mockImplementation(async (a: { where: { emailHash?: string; id?: string } }) =>
      a.where.emailHash ? null : a.where.id === ID ? fiche : null,
    );
    h.changementFindFirst.mockResolvedValue({ apporteurId: ID });
    h.changementFindMany.mockResolvedValue([{ apporteurId: ID }]);
    const r = await exporterReseauApporteurPour("ancienne@exemple.invalid");
    expect(r.apporteur).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(
      /FR7630006000011234567890189|0612345678|Rappeler en novembre/,
    );
    expect(h.changementFindFirst).not.toHaveBeenCalled();
  });

  it("idem pour la NOUVELLE adresse d'une ligne remise en arrière (peut être celle d'un pirate) : apporteur null", async () => {
    const fiche = await h.appFindUnique({ where: { id: ID } });
    h.appFindUnique.mockImplementation(async (a: { where: { emailHash?: string; id?: string } }) =>
      a.where.emailHash ? null : a.where.id === ID ? fiche : null,
    );
    h.changementFindFirst.mockResolvedValue({ apporteurId: ID, statut: "annulee_retour" });
    const r = await exporterReseauApporteurPour("pirate@exemple.invalid");
    expect(r.apporteur).toBeNull();
    expect(h.changementFindFirst).not.toHaveBeenCalled();
  });

  it("aucune fiche à cette adresse : aucun dossier (on ne devine pas), table absente ou non", async () => {
    h.appFindUnique.mockImplementation(async () => null);
    expect((await exporterReseauApporteurPour("inconnue@exemple.invalid")).apporteur).toBeNull();
    h.changementFindFirst.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    expect((await exporterReseauApporteurPour("inconnue@exemple.invalid")).apporteur).toBeNull();
    expect(h.changementFindFirst).not.toHaveBeenCalled();
  });

  it("annonces de challenge : filtrées sur l'apporteur, restituées avec issue et date", async () => {
    h.annoncesFindMany.mockResolvedValue([
      { issue: "envoyee", creeAt: new Date("2027-01-02T08:00:00Z") },
    ]);
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(h.annoncesFindMany).toHaveBeenCalledTimes(1);
    expect(h.annoncesFindMany.mock.calls[0]![0].where).toEqual({ apporteurId: ID });
    expect(r.apporteur!.annoncesChallenge).toEqual([
      { issue: "envoyee", creeLe: new Date("2027-01-02T08:00:00Z") },
    ]);
  });

  it("opposition « réseau » : date et source exportées, filtrées sur l'apporteur", async () => {
    h.oppositionFindUnique.mockResolvedValue({
      opposeeLe: new Date("2026-12-20T10:00:00Z"),
      source: "crm_optout",
      eventId: "ne-sort-pas",
    });
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(h.oppositionFindUnique.mock.calls[0]![0]).toEqual({
      where: { apporteurId: ID },
      select: { opposeeLe: true, source: true },
    });
    expect(r.apporteur!.oppositionReseau).toEqual({
      opposeeLe: new Date("2026-12-20T10:00:00Z"),
      source: "crm_optout",
    });
    expect(JSON.stringify(r)).not.toContain("ne-sort-pas");
  });

  it("opposition « réseau » : table absente (P2021) → null, l'export aboutit", async () => {
    h.oppositionFindUnique.mockRejectedValue(
      Object.assign(new Error("absente"), { code: "P2021" }),
    );
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.apporteur!.oppositionReseau).toBeNull();
  });

  it("blocages de déclaration : dates et motif exportés, jamais le SIREN ni l'empreinte d'e-mail", async () => {
    h.blocagesFindMany.mockResolvedValue([
      {
        motif: "sans_clic",
        debutAt: new Date("2026-12-16T17:00:00Z"),
        finAt: new Date("2027-02-14T22:59:59Z"),
        sixMoisAt: null,
        leveAt: null,
        siren: "555000111",
        empreinteEmail: "e".repeat(64),
      },
    ]);
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(h.blocagesFindMany.mock.calls[0]![0].where).toEqual({ apporteurId: ID });
    expect(r.apporteur!.blocagesDeclaration).toEqual([
      {
        motif: "sans_clic",
        debutLe: new Date("2026-12-16T17:00:00Z"),
        finLe: new Date("2027-02-14T22:59:59Z"),
        sixMoisLe: null,
        leveLe: null,
      },
    ]);
    expect(JSON.stringify(r)).not.toContain("555000111");
    expect(JSON.stringify(r)).not.toContain("e".repeat(64));
  });

  it("blocages de déclaration : table absente (P2021) → liste vide, l'export aboutit", async () => {
    h.blocagesFindMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.apporteur!.blocagesDeclaration).toEqual([]);
  });

  it("absences (RGPD C2) : dates et annulation exportées, filtrées sur l'apporteur", async () => {
    h.absencesFindMany.mockResolvedValue([
      {
        debutJour: new Date("2027-01-04"),
        finJour: new Date("2027-01-08"),
        creeAt: new Date("2026-12-20T09:00:00Z"),
        annuleeAt: new Date("2026-12-21T09:00:00Z"),
        id: "ne-sort-pas",
      },
    ]);
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(h.absencesFindMany.mock.calls[0]![0].where).toEqual({ apporteurId: ID });
    expect(r.apporteur!.absences).toEqual([
      {
        debutJour: new Date("2027-01-04"),
        finJour: new Date("2027-01-08"),
        declareeLe: new Date("2026-12-20T09:00:00Z"),
        annuleeLe: new Date("2026-12-21T09:00:00Z"),
      },
    ]);
    expect(JSON.stringify(r)).not.toContain("ne-sort-pas");
  });

  it("absences (RGPD C2) : table absente (P2021) → liste vide, l'export aboutit", async () => {
    h.absencesFindMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.apporteur!.absences).toEqual([]);
  });

  it("messages reçus : table absente (P2021) → liste vide, l'export aboutit", async () => {
    h.messagesFindMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.apporteur!).toBeTruthy();
  });

  it("messages reçus : toute autre panne fait échouer l'export (pas de réponse légale incomplète)", async () => {
    h.messagesFindMany.mockRejectedValue(new Error("connexion perdue"));
    await expect(exporterReseauApporteurPour("claire@exemple.fr")).rejects.toThrow(
      "connexion perdue",
    );
  });

  it("la preuve de signature ne contient NI le texte du contrat NI l'empreinte d'IP", async () => {
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    const json = JSON.stringify(r.apporteur!.preuveSignature);
    expect(json).not.toContain("valeurs");
    expect(json).not.toContain("hash-ip");
    expect(json).not.toContain("732829320");
    // Le texte archivé à la signature (B3) ne sort jamais dans l'export.
    expect(json).not.toContain("TEXTE COMPLET");
    expect(JSON.stringify(r.apporteur)).not.toContain("TEXTE COMPLET");
  });

  it("pages des collaborateurs : brouillon (sans le chemin de la photo) et refus sont exportés ; table absente → null", async () => {
    const majAt = new Date("2026-12-01T10:00:00Z");
    h.brouillonFind.mockResolvedValue({
      reponses: { q1: "bonjour" },
      afficherVille: true,
      photoChemin: "abc/def.jpg",
      majAt,
    });
    const refuseAt = new Date("2026-12-02T10:00:00Z");
    h.refusFind.mockResolvedValue({ refuseAt, annuleAt: null });
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.pageBrouillon).toEqual({
      reponses: { q1: "bonjour" },
      afficherVille: true,
      photoEnregistree: true,
      majAt,
    });
    expect(JSON.stringify(r)).not.toContain("abc/def.jpg");
    expect(r.pageRefus).toEqual({ refuseAt, annuleAt: null });
    const absente = Object.assign(new Error("absente"), { code: "P2021" });
    h.brouillonFind.mockRejectedValue(absente);
    h.refusFind.mockRejectedValue(absente);
    const r2 = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r2.pageBrouillon).toBeNull();
    expect(r2.pageRefus).toBeNull();
  });

  it("la note interne du dossier fait partie de l'export", async () => {
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.apporteur!.noteInterne).toBe("Rappeler en novembre");
  });

  it("parrainage : le prix facturé du filleul n'est pas exporté (art. 4.6)", async () => {
    h.commissionFindMany.mockResolvedValue([
      {
        activite: "formation",
        parrainage: true,
        factureHtCents: 123_456,
        montantCents: 1_000,
        statut: "versee",
        creeAt: new Date("2026-10-10T00:00:00Z"),
        verseeAt: null,
        autofactureNumero: null,
      },
    ]);
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.apporteur!.commissions[0]!.factureHtCents).toBeNull();
    expect(JSON.stringify(r.apporteur!.commissions)).not.toContain("123456");
    expect(r.apporteur!.commissions[0]!.montantCents).toBe(1_000);
  });

  it("sans signature enregistrée, la preuve est nulle", async () => {
    h.appFindUnique.mockResolvedValue({
      id: ID,
      prenom: "enc:Claire",
      nom: "enc:Durand",
      email: "enc:claire@exemple.fr",
      telephone: null,
      iban: null,
      noteInterne: null,
      signatureApporteur: null,
      siren: null,
      denomination: null,
      adresse: null,
      statut: "dossier_en_cours",
      regimeTva: null,
      signeParApporteurAt: null,
      signeParSocieteAt: null,
    });
    const r = await exporterReseauApporteurPour("claire@exemple.fr");
    expect(r.apporteur!.preuveSignature).toBeNull();
    expect(r.apporteur!.iban).toBeNull();
  });
});
