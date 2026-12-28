/**
 * Changer le type « particulier / entreprise » d'une fiche client SANS pièce.
 * Base simulée, données FICTIVES. Écrit AVANT le code (tests rouges d'abord).
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "11111111-1111-4111-8111-111111111111";
const AUTRE = "22222222-2222-4222-8222-222222222222";

const MODELES = vi.hoisted(() => [
  "devis",
  "factureFormation",
  "documentGenere",
  "trainingSession",
  "dossierFinancement",
  "enrollment",
  "coachingContract",
  "planRecurrent",
  "auditMission",
  "clientFactureHorsConsole",
]);

const m = vi.hoisted(() => ({
  update: vi.fn(),
  findUnique: vi.fn(),
  queryRaw: vi.fn(),
  fusionFindFirst: vi.fn(),
  fusionFindMany: vi.fn(),
  contactWrite: vi.fn(),
  definirContact: vi.fn(),
  membres: vi.fn(),
  accesEcrits: vi.fn(),
  journal: vi.fn(),
  /** `activityLog.create` du client de TRANSACTION : la seule voie admise pour la trace. */
  log: vi.fn(),
  /** Les deux voies interdites : le client global, et l'appel après coup (toléré). */
  logHorsTransaction: vi.fn(),
  logApresCoup: vi.fn(),
  contexte: vi.fn(),
  transaction: vi.fn(),
  /** Vrai dès que la transaction est VALIDÉE (jamais si son travail a levé). */
  validee: vi.fn(),
  porte: vi.fn(),
  avant: vi.fn(),
  emettre: vi.fn(),
  revalidate: vi.fn(),
  sirenLibre: vi.fn(),
  compteurs: {} as Record<string, ReturnType<typeof vi.fn>>,
}));

vi.mock("@/lib/prisma", () => {
  const tx: Record<string, unknown> = {
    client: { update: m.update, findUnique: m.findUnique },
    $queryRaw: m.queryRaw,
    $executeRaw: m.queryRaw,
    clientFusion: { findFirst: m.fusionFindFirst, findMany: m.fusionFindMany },
    clientContact: { update: m.contactWrite, create: m.contactWrite, updateMany: m.contactWrite },
    clientContactAdresse: { create: m.contactWrite, deleteMany: m.contactWrite },
    espaceClientMembre: { findMany: m.membres, updateMany: m.accesEcrits },
    espaceClientLien: { updateMany: m.accesEcrits },
    espaceClientSession: { updateMany: m.accesEcrits },
    espaceClientJournal: { create: m.journal },
    activityLog: { create: m.log },
  };
  for (const nom of MODELES) {
    m.compteurs[nom] = vi.fn();
    tx[nom] = { count: m.compteurs[nom] };
  }
  // Le client global n'est PAS le client de transaction : une trace écrite à côté se voit.
  const global = {
    ...tx,
    activityLog: { create: m.logHorsTransaction },
    $transaction: async (fn: (t: unknown) => unknown) => {
      m.transaction();
      const rendu = await fn(tx);
      m.validee();
      return rendu;
    },
  };
  return { prisma: global };
});
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "admin-uuid", role: "super_admin" }),
  logQualiopiActivity: m.logApresCoup,
}));
vi.mock("@/server/qualiopi/journal/contexte-requete", () => ({
  contexteRequeteQualiopi: m.contexte,
}));
vi.mock("@/server/partners-sync/producteurs/client", () => ({
  chargeClientAvant: m.avant,
  emettreFaitClient: m.emettre,
}));
vi.mock("@/server/qualiopi/crm/contact-facturation", () => ({
  definirContactFacturation: m.definirContact,
}));
vi.mock("@/server/qualiopi/crm/porte-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qualiopi/crm/porte-client")>()),
  exigerSirenLibre: m.sirenLibre,
  creerOuRetrouverClient: m.porte,
}));
vi.mock("@/server/qualiopi/crm/naf-opco", () => ({ inferOpcoDepuisTable: async () => null }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidate }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import {
  changerTypeClientAction,
  changerTypeClientFormAction,
  createClientAction,
  updateClientAction,
} from "./clients";

function ficheEnBase(sur: Record<string, unknown> = {}) {
  return {
    type: "particulier",
    raisonSociale: "Anne Dupont",
    contactNom: "DUPONT Anne",
    siret: null,
    siren: null,
    nafCode: null,
    conventionCollective: null,
    idcc: null,
    taille: null,
    opcoIdentifie: null,
    opcoNumeroAdherent: null,
    opcoEnveloppeAnnuelleCents: null,
    opco: null,
    effectif: null,
    opcoAdhesionOffreMobilites: null,
    opcoVersementVolontaire: null,
    tvaIntracom: null,
    opcoAdhesionsRenseigneesLe: null,
    effectifSource: null,
    effectifReleveLe: null,
    ...sur,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.findUnique.mockResolvedValue(ficheEnBase());
  m.update.mockResolvedValue({});
  m.log.mockResolvedValue({ id: "trace" });
  m.contexte.mockResolvedValue({ ipAddress: "0123456789abcdef", userAgent: "Navigateur de test" });
  m.queryRaw.mockResolvedValue([{ "?column?": 1 }]);
  m.fusionFindFirst.mockResolvedValue(null);
  m.fusionFindMany.mockResolvedValue([]);
  m.avant.mockResolvedValue(null);
  m.emettre.mockResolvedValue(null);
  m.sirenLibre.mockResolvedValue(undefined);
  m.membres.mockResolvedValue([]);
  m.accesEcrits.mockResolvedValue({ count: 2 });
  for (const nom of MODELES) m.compteurs[nom]!.mockResolvedValue(0);
});

/** Aucune trace, par aucune voie. */
function attendreAucuneTrace() {
  expect(m.log).not.toHaveBeenCalled();
  expect(m.logHorsTransaction).not.toHaveBeenCalled();
  expect(m.logApresCoup).not.toHaveBeenCalled();
}

const versEntreprise = { id: ID, type: "entreprise" as const, raisonSociale: "Dupont Conseil SAS" };

describe("changerTypeClientAction — espace client (ADR 0086)", () => {
  it("ferme les accès AVANT de changer le type, et le journal en dit le nombre", async () => {
    m.membres.mockResolvedValue(
      ["membre-1", "membre-2"].map((id) => ({ id, clientId: ID, retireLe: null })),
    );
    m.queryRaw.mockResolvedValue([{ present: true }]);
    expect(await changerTypeClientAction(versEntreprise)).toEqual({ data: { id: ID } });
    // Liens, sessions, puis membres.
    expect(m.accesEcrits).toHaveBeenCalledTimes(3);
    expect(m.accesEcrits.mock.calls[2]?.[0]).toMatchObject({
      data: { retireLe: expect.any(Date), retireMotif: "entreprise_changee" },
    });
    expect(m.accesEcrits.mock.invocationCallOrder[2]!).toBeLessThan(
      m.update.mock.invocationCallOrder[0]!,
    );
    expect(m.journal.mock.calls.map(([x]) => x.data)).toEqual(
      ["membre-1", "membre-2"].map((membreId) =>
        expect.objectContaining({
          action: "membre_retire",
          membreId,
          clientId: ID,
          motif: "entreprise_changee",
          acteurType: "console",
          acteurId: "admin-uuid",
        }),
      ),
    );
    // Dans la trace écrite par la transaction, et nulle part ailleurs.
    expect(m.log).toHaveBeenCalledTimes(1);
    expect(m.log.mock.calls[0]?.[0]).toMatchObject({
      data: { changes: { typeApres: "entreprise", accesEspaceClientRetires: 2 } },
    });
    expect(m.logApresCoup).not.toHaveBeenCalled();
  });

  it("changement refusé : aucun accès touché", async () => {
    m.compteurs["devis"]!.mockResolvedValue(1);
    expect(await changerTypeClientAction(versEntreprise)).toHaveProperty("error");
    expect(m.accesEcrits).not.toHaveBeenCalled();
  });
});

describe("changerTypeClientAction — refus avec pièces", () => {
  it.each([
    ["devis", "devis"],
    ["factureFormation", "facture"],
    ["documentGenere", "convention"],
    ["trainingSession", "session"],
    ["clientFactureHorsConsole", "factures hors console"],
  ])("refuse s'il y a des %s, nomme la pièce, aucun client.update", async (modele, mot) => {
    m.compteurs[modele]!.mockResolvedValue(2);
    const r = await changerTypeClientAction(versEntreprise);
    expect("error" in r).toBe(true);
    expect((r as { error: string }).error).toContain(mot);
    expect((r as { error: string }).error).toContain("2");
    expect(m.update).not.toHaveBeenCalled();
    attendreAucuneTrace();
  });

  it("compte aussi les pièces des fiches absorbées", async () => {
    m.fusionFindMany.mockResolvedValue([{ absorbeId: AUTRE }]);
    m.compteurs["devis"]!.mockResolvedValue(1);
    await changerTypeClientAction(versEntreprise);
    const where = m.compteurs["devis"]!.mock.calls[0]![0].where;
    expect(JSON.stringify(where)).toContain(AUTRE);
    expect(JSON.stringify(where)).toContain(ID);
  });

  it("ne compte que les documents convention / tripartite / contrat", async () => {
    await changerTypeClientAction(versEntreprise);
    const where = m.compteurs["documentGenere"]!.mock.calls[0]![0].where;
    expect(where.type.in).toEqual(["convention", "convention_tripartite", "contrat"]);
  });
});

describe("changerTypeClientAction — vers entreprise", () => {
  it("refuse sans raison sociale", async () => {
    const r = await changerTypeClientAction({ ...versEntreprise, raisonSociale: "  " });
    expect("error" in r).toBe(true);
    expect(m.update).not.toHaveBeenCalled();
  });

  it("refuse une raison sociale égale au nom du contact (« Anne Dupont » / « DUPONT Anne »)", async () => {
    const r = await changerTypeClientAction({ ...versEntreprise, raisonSociale: "Anne Dupont" });
    expect("error" in r).toBe(true);
    expect(m.update).not.toHaveBeenCalled();
  });

  it("refuse une raison sociale égale à l'ancienne", async () => {
    m.findUnique.mockResolvedValue(ficheEnBase({ contactNom: null }));
    const r = await changerTypeClientAction({ ...versEntreprise, raisonSociale: "dupont ANNE" });
    expect("error" in r).toBe(true);
    expect(m.update).not.toHaveBeenCalled();
  });

  it("refuse si le type demandé est déjà celui de la base", async () => {
    m.findUnique.mockResolvedValue(ficheEnBase({ type: "entreprise" }));
    const r = await changerTypeClientAction(versEntreprise);
    expect("error" in r).toBe(true);
    expect(m.update).not.toHaveBeenCalled();
    attendreAucuneTrace();
  });

  it("écrit type et raisonSociale seulement, aucune personne touchée, journal posé", async () => {
    const r = await changerTypeClientAction({ ...versEntreprise, motif: "Société du client" });
    expect(r).toEqual({ data: { id: ID } });

    expect(m.queryRaw).toHaveBeenCalled(); // SELECT … FOR UPDATE
    expect(m.update).toHaveBeenCalledTimes(1);
    expect(m.update.mock.calls[0]![0]).toEqual({
      where: { id: ID },
      data: { type: "entreprise", raisonSociale: "Dupont Conseil SAS" },
    });
    expect(m.contactWrite).not.toHaveBeenCalled();
    expect(m.definirContact).not.toHaveBeenCalled();

    // Le cliquet exige la charge avant, puis le fait, dans la même transaction.
    expect(m.avant).toHaveBeenCalledWith(expect.anything(), ID);
    expect(m.emettre).toHaveBeenCalledWith(expect.anything(), ID, { avant: null });
    expect(m.avant.mock.invocationCallOrder[0]!).toBeLessThan(
      m.update.mock.invocationCallOrder[0]!,
    );
    expect(m.update.mock.invocationCallOrder[0]!).toBeLessThan(
      m.emettre.mock.invocationCallOrder[0]!,
    );

    expect(m.log).toHaveBeenCalledWith({
      data: {
        adminUserId: "admin-uuid",
        action: "qualiopi.client.type_change",
        targetType: "Client",
        targetId: ID,
        changes: {
          typeAvant: "particulier",
          typeApres: "entreprise",
          // Le nom de la personne (avant) n'est PAS recopié ; la raison sociale d'entreprise l'est.
          raisonSocialeApres: "Dupont Conseil SAS",
          nomDePersonneNonRecopie: true,
          motif: "Société du client",
        },
        ipAddress: "0123456789abcdef",
        userAgent: "Navigateur de test",
      },
    });
    const journal = JSON.stringify(m.log.mock.calls);
    expect(journal).not.toContain("Anne Dupont");
    expect(journal).not.toContain("raisonSocialeAvant");
    expect(m.revalidate).toHaveBeenCalledTimes(2);
  });
});

describe("changerTypeClientAction — vers particulier et fiche absorbée", () => {
  const versParticulier = { id: ID, type: "particulier" as const, raisonSociale: "Anne Dupont" };

  it("refuse s'il reste un SIRET en base, sans rien effacer", async () => {
    m.findUnique.mockResolvedValue(
      ficheEnBase({ type: "entreprise", raisonSociale: "Dupont SAS", siret: "55210055400013" }),
    );
    const r = await changerTypeClientAction(versParticulier);
    expect("error" in r).toBe(true);
    expect((r as { error: string }).error).toContain("employeur");
    expect(m.update).not.toHaveBeenCalled();
  });

  it.each(["opcoAdhesionsRenseigneesLe", "effectifSource", "effectifReleveLe"])(
    "refuse si « %s » est renseigné",
    async (champ) => {
      m.findUnique.mockResolvedValue(
        ficheEnBase({
          type: "entreprise",
          [champ]: champ === "effectifSource" ? "insee" : new Date(),
        }),
      );
      const r = await changerTypeClientAction(versParticulier);
      expect("error" in r).toBe(true);
      expect(m.update).not.toHaveBeenCalled();
    },
  );

  it("passe en particulier quand aucun champ d'employeur ne reste", async () => {
    m.findUnique.mockResolvedValue(
      ficheEnBase({ type: "entreprise", raisonSociale: "Dupont SAS" }),
    );
    const r = await changerTypeClientAction(versParticulier);
    expect(r).toEqual({ data: { id: ID } });
    expect(m.update.mock.calls[0]![0].data).toEqual({
      type: "particulier",
      raisonSociale: "Anne Dupont",
    });
    // Vers particulier : la raison sociale d'entreprise d'avant est publique (journalisée) ;
    // le nom de la personne d'après ne l'est pas.
    const changes = m.log.mock.calls[0]![0].data.changes;
    expect(changes).toMatchObject({
      typeAvant: "entreprise",
      typeApres: "particulier",
      raisonSocialeAvant: "Dupont SAS",
      nomDePersonneNonRecopie: true,
    });
    expect(changes).not.toHaveProperty("raisonSocialeApres");
    expect(JSON.stringify(m.log.mock.calls)).not.toContain("Anne Dupont");
  });

  it("refuse une fiche absorbée : « Changez le type sur la fiche principale »", async () => {
    m.fusionFindFirst.mockResolvedValue({ id: "f1" });
    const r = await changerTypeClientAction(versEntreprise);
    expect((r as { error: string }).error).toContain("Changez le type sur la fiche principale");
    expect(m.update).not.toHaveBeenCalled();
    attendreAucuneTrace();
  });
});

describe("changerTypeClientAction — la trace est écrite dans la transaction", () => {
  it("une seule trace : après le changement, avant le fait, avant la validation", async () => {
    const r = await changerTypeClientAction(versEntreprise);
    expect(r).toEqual({ data: { id: ID } });

    expect(m.log).toHaveBeenCalledTimes(1);
    expect(m.logHorsTransaction).not.toHaveBeenCalled();
    expect(m.logApresCoup).not.toHaveBeenCalled();
    const ordre = [m.contexte, m.transaction, m.update, m.log, m.emettre, m.validee].map(
      (f) => f.mock.invocationCallOrder[0]!,
    );
    expect(ordre).toEqual([...ordre].sort((a, b) => a - b));
  });

  it("trace en échec : refus lisible, transaction annulée, aucun fait émis", async () => {
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // Le message d'une erreur de base peut citer les valeurs écrites.
    m.log.mockRejectedValue(new Error("échec sur Anne Dupont"));
    const r = await changerTypeClientAction(versEntreprise);

    expect(r).toEqual({ error: expect.stringMatching(/n'a pas été changé.*trace/) });
    expect(m.validee).not.toHaveBeenCalled();
    expect(m.emettre).not.toHaveBeenCalled();
    expect(m.revalidate).not.toHaveBeenCalled();
    expect(m.logHorsTransaction).not.toHaveBeenCalled();
    expect(m.logApresCoup).not.toHaveBeenCalled();
    expect(JSON.stringify([r, erreurs.mock.calls])).not.toContain("Anne Dupont");
    erreurs.mockRestore();
  });

  it("contexte de requête illisible : même refus, aucune transaction ouverte", async () => {
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.contexte.mockRejectedValue(new Error("en-têtes"));
    const r = await changerTypeClientAction(versEntreprise);
    expect(r).toEqual({ error: expect.stringMatching(/trace/) });
    expect(m.transaction).not.toHaveBeenCalled();
    attendreAucuneTrace();
    erreurs.mockRestore();
  });

  it("une autre panne remonte telle quelle, sans être prise pour un échec de trace", async () => {
    m.emettre.mockRejectedValue(new Error("file en panne"));
    await expect(changerTypeClientAction(versEntreprise)).rejects.toThrow("file en panne");
    expect(m.validee).not.toHaveBeenCalled();
  });
});

describe("createClientAction — la trace de création porte le type", () => {
  beforeEach(() => {
    m.porte.mockResolvedValue({
      statut: "cree",
      id: ID,
      numero: "AXI-CLI-001",
      proches: [],
      creationForcee: false,
    });
  });

  it.each([
    ["particulier", "particulier"],
    ["entreprise", "entreprise"],
    [undefined, "entreprise"],
  ] as const)("type saisi « %s » : trace « %s »", async (type, attendu) => {
    await createClientAction({ raisonSociale: "Nom fictif", ...(type ? { type } : {}) });
    expect(m.logApresCoup).toHaveBeenCalledTimes(1);
    expect(m.logApresCoup.mock.calls[0]![0]).toMatchObject({
      action: "qualiopi.client.create",
      targetId: ID,
      changes: { type: attendu },
    });
  });

  it("le type par défaut de la trace est celui de la base", () => {
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    const modele = /^model Client \{[\s\S]*?^\}/m.exec(schema)![0];
    expect(modele).toMatch(/^\s+type\s+ClientType\s+@default\(entreprise\)/m);
  });
});

describe("changerTypeClientFormAction — le motif", () => {
  it("transmet le motif saisi jusqu'au journal", async () => {
    const fd = new FormData();
    fd.set("id", ID);
    fd.set("type", "entreprise");
    fd.set("raisonSociale", "Dupont Conseil SAS");
    fd.set("motif", "Création de la société en septembre");
    await changerTypeClientFormAction(fd);
    expect(m.log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(m.log.mock.calls[0]![0])).toContain(
      "Création de la société en septembre",
    );
  });
});

describe("updateClientAction — l'ancienne porte est fermée", () => {
  it("refuse de changer le type (particulier → entreprise)", async () => {
    m.findUnique.mockResolvedValue({ type: "particulier" });
    const r = await updateClientAction({ id: ID, type: "entreprise" });
    expect((r as { error: string }).error).toContain("Changer le type");
    expect(m.update).not.toHaveBeenCalled();
  });

  it("accepte le MÊME type", async () => {
    m.findUnique.mockResolvedValue({ type: "particulier" });
    const r = await updateClientAction({ id: ID, type: "particulier", notes: "x" });
    expect("error" in r).toBe(false);
    expect(m.update).toHaveBeenCalledTimes(1);
  });

  it("n'écrit jamais `type` dans l'update (le type a été lu hors verrou)", async () => {
    m.findUnique.mockResolvedValue({ type: "particulier" });
    await updateClientAction({ id: ID, type: "particulier", notes: "x" });
    const data = m.update.mock.calls[0]![0].data as Record<string, unknown>;
    expect("type" in data).toBe(false);
    expect(data["notes"]).toBe("x");
  });
});

describe("la synchro CRM reste l'affaire du balayage", () => {
  it("changerTypeClientAction n'appelle aucune synchro directement", () => {
    const src = readFileSync("src/server/actions/qualiopi/clients.ts", "utf8");
    const debut = src.indexOf("export async function changerTypeClientAction");
    expect(debut).toBeGreaterThan(-1);
    const fin = src.indexOf("\nexport async function ", debut + 10);
    const corps = src.slice(debut, fin === -1 ? undefined : fin);
    expect(corps).not.toMatch(
      /crm-sync|synchroniserDossierClient|balayerDossiersClients|enqueueCrmSyncEvent/,
    );
  });
});

describe("changerTypeClientAction — SIREN facultatif", () => {
  // SIREN FICTIF, clé de Luhn valide.
  const SIREN = "732829320";

  it("SIREN valide (espaces retirés) : écrit dans la même mise à jour, sous verrou, cliquet respecté, journalisé", async () => {
    const r = await changerTypeClientAction({ ...versEntreprise, siren: "732 829 320" });
    expect(r).toEqual({ data: { id: ID } });
    expect(m.update).toHaveBeenCalledTimes(1);
    expect(m.update.mock.calls[0]![0]).toEqual({
      where: { id: ID },
      data: { type: "entreprise", raisonSociale: "Dupont Conseil SAS", siren: SIREN },
    });
    expect(m.sirenLibre).toHaveBeenCalledWith(expect.anything(), ID, SIREN);
    expect(m.avant.mock.invocationCallOrder[0]!).toBeLessThan(
      m.update.mock.invocationCallOrder[0]!,
    );
    expect(m.update.mock.invocationCallOrder[0]!).toBeLessThan(
      m.emettre.mock.invocationCallOrder[0]!,
    );
    expect(m.log).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "qualiopi.client.type_change",
          changes: expect.objectContaining({ typeApres: "entreprise", siren: SIREN }),
        }),
      }),
    );
  });

  it.each([
    ["clé de Luhn fausse", "732829321", /clé de contrôle/],
    ["trop court", "73282932", /9 chiffres/],
    ["trop long", "7328293200", /9 chiffres/],
    ["lettres", "73282932A", /9 chiffres/],
  ])("SIREN invalide (%s) : refusé, aucune écriture", async (_nom, siren, motif) => {
    const r = await changerTypeClientAction({ ...versEntreprise, siren });
    expect(r).toEqual({ error: expect.stringMatching(motif) });
    expect(m.update).not.toHaveBeenCalled();
    attendreAucuneTrace();
  });

  it("SIREN déjà pris par une autre fiche : refus qui propose « Fusionner cette fiche », sans nom", async () => {
    const { ErreurSirenDejaPris } = await import("@/server/qualiopi/crm/porte-client");
    m.sirenLibre.mockRejectedValue(
      new ErreurSirenDejaPris({
        ficheId: AUTRE,
        numero: "AXI-CLI-004",
        raisonSociale: "Martin Industrie",
        signal: "siren",
        force: "bloquant",
      } as never),
    );
    const r = await changerTypeClientAction({ ...versEntreprise, siren: SIREN });
    const message = (r as { error: string }).error;
    expect(message).toContain("AXI-CLI-004");
    expect(message).toContain("Fusionner cette fiche");
    expect(message).not.toContain("Martin");
    expect(m.update).not.toHaveBeenCalled();
    attendreAucuneTrace();
  });

  it("repasser en particulier avec un SIREN : refusé, jamais écrit", async () => {
    m.findUnique.mockResolvedValue(ficheEnBase({ type: "entreprise" }));
    const r = await changerTypeClientAction({
      id: ID,
      type: "particulier",
      raisonSociale: "Anne Dupont",
      siren: SIREN,
    });
    expect(r).toEqual({ error: expect.stringMatching(/particulier/) });
    expect(m.update).not.toHaveBeenCalled();
  });

  it("repasser en particulier sans SIREN : aucun SIREN dans l'écriture", async () => {
    m.findUnique.mockResolvedValue(ficheEnBase({ type: "entreprise" }));
    const r = await changerTypeClientAction({
      id: ID,
      type: "particulier",
      raisonSociale: "Anne Dupont",
      siren: "",
    });
    expect(r).toEqual({ data: { id: ID } });
    expect(m.update.mock.calls[0]![0].data).toEqual({
      type: "particulier",
      raisonSociale: "Anne Dupont",
    });
    expect(m.sirenLibre).not.toHaveBeenCalled();
  });

  it("champ vide ou espaces : accepté, aucun SIREN écrit, aucun contrôle d'unicité", async () => {
    for (const siren of ["", "   ", undefined]) {
      m.update.mockClear();
      const r = await changerTypeClientAction({ ...versEntreprise, siren });
      expect(r).toEqual({ data: { id: ID } });
      expect(m.update.mock.calls[0]![0].data).toEqual({
        type: "entreprise",
        raisonSociale: "Dupont Conseil SAS",
      });
    }
    expect(m.sirenLibre).not.toHaveBeenCalled();
  });

  it("ordre des verrous : le SIREN d'abord, la ligne ensuite (comme updateClientAction)", async () => {
    await changerTypeClientAction({ ...versEntreprise, siren: SIREN });
    expect(m.sirenLibre.mock.invocationCallOrder[0]!).toBeLessThan(
      m.queryRaw.mock.invocationCallOrder[0]!,
    );
  });

  it("SIRET de la fiche dont les 9 premiers chiffres diffèrent du SIREN saisi : refusé", async () => {
    m.findUnique.mockResolvedValue(ficheEnBase({ siret: "55210055400013" }));
    const r = await changerTypeClientAction({ ...versEntreprise, siren: SIREN });
    expect(r).toEqual({ error: expect.stringMatching(/ne correspond pas au SIRET/) });
    expect(m.update).not.toHaveBeenCalled();
    attendreAucuneTrace();
  });

  it("fiche qui porte déjà un autre SIREN : refusé", async () => {
    m.findUnique.mockResolvedValue(ficheEnBase({ siren: "552100554" }));
    const r = await changerTypeClientAction({ ...versEntreprise, siren: SIREN });
    expect(r).toEqual({ error: expect.stringMatching(/déjà un autre SIREN/) });
    expect(m.update).not.toHaveBeenCalled();
  });

  it("fiche qui porte déjà ce même SIREN : accepté", async () => {
    m.findUnique.mockResolvedValue(ficheEnBase({ siren: SIREN }));
    const r = await changerTypeClientAction({ ...versEntreprise, siren: SIREN });
    expect(r).toEqual({ data: { id: ID } });
  });

  it("longueur maximale : 20 caractères, comme le formulaire", async () => {
    const r = await changerTypeClientAction({ ...versEntreprise, siren: "7".repeat(21) });
    expect("error" in r).toBe(true);
    expect(m.update).not.toHaveBeenCalled();
  });
});
