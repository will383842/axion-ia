// @vitest-environment node
/**
 * Refaire un solde annulé : une facture de devis NON payée et entièrement annulée par ses avoirs ne
 * compte plus. Branché sur la vraie Server Action ET le vrai `genererFactureLibre`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  devisFind: vi.fn(),
  factureFind: vi.fn(),
  create: vi.fn(),
  transaction: vi.fn(),
  executeRaw: vi.fn(),
  queryRaw: vi.fn(),
  sessions: vi.fn(),
}));

const DEVIS_ID = "33333333-3333-4333-8333-333333333333";

vi.mock("@/lib/prisma", () => {
  const factureFormation = {
    findMany: (...a: unknown[]) => h.factureFind(...a),
    create: (...a: unknown[]) => h.create(...a),
    update: vi.fn(),
  };
  return {
    prisma: {
      devis: { findUnique: (...a: unknown[]) => h.devisFind(...a) },
      documentSignature: { findMany: vi.fn().mockResolvedValue([]) },
      client: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: "cli-1",
          raisonSociale: "Société Factice",
          siret: null,
          tvaIntracom: null,
          adresse: null,
          adresseRue: null,
          adresseCodePostal: null,
          adresseVille: null,
          contactEmail: null,
          estPublic: false,
          delaiPaiementJours: null,
        }),
      },
      factureFormation,
      $transaction: (travail: (tx: unknown) => unknown) => {
        h.transaction();
        return travail({
          factureFormation,
          trainingSession: {
            findMany: (...a: unknown[]) => h.sessions(...a),
            findUnique: vi.fn().mockResolvedValue({ sessionReporteeId: null, devisId: DEVIS_ID }),
            count: vi.fn().mockResolvedValue(1),
          },
          $executeRaw: (...a: unknown[]) => h.executeRaw(...a),
          $queryRaw: (...a: unknown[]) => h.queryRaw(...a),
        });
      },
    },
  };
});
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "adm-1", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", () => ({ formulesActives: vi.fn() }));
vi.mock("@/server/qualiopi/financements/dossier-financement", () => ({
  transitionnerDossier: vi.fn(),
  creerDossierDepuisSession: vi.fn(),
  marquerPaiementRecuSiSoldee: vi.fn(),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: vi.fn().mockResolvedValue({}),
}));
vi.mock("@/server/qualiopi/documents/conformite", () => ({ assertOrganismeComplet: vi.fn() }));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/legal-identity", () => ({ resolveRibFacture: vi.fn().mockResolvedValue(null) }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: vi.fn().mockRejectedValue(new Error("pas de PDF en test")),
}));
vi.mock("@/server/qualiopi/financements/transmission-remboursement-opco", () => ({
  preparerTransmissionRemboursementOpco: vi.fn(),
}));

import { offreFictive } from "@/server/qualiopi/devis/offre-fixtures.spec-util";
import { genererFactureLibre } from "@/server/qualiopi/financements/facture-libre";
import { genererFactureDepuisDevisAction } from "./facturation-hub";

type Facture = {
  id: string;
  numero: string;
  montantHtCents: number;
  montantTvaCents: number;
  statut: string;
  avoirs: Array<{ statut: string; montantHtCents: number; gesteCommercial: boolean }>;
  payments: Array<{ status: string }>;
};

const facture = (id: string, ht: number, surcharge: Partial<Facture> = {}): Facture => ({
  id,
  numero: `F-${id}`,
  montantHtCents: ht,
  montantTvaCents: ht / 5,
  statut: "emise",
  avoirs: [],
  payments: [],
  ...surcharge,
});
const avoir = (ht: number, statut = "emise", gesteCommercial = false) => ({
  statut,
  montantHtCents: -ht,
  gesteCommercial,
});
const eteinte = (id: string, ht: number) => facture(id, ht, { avoirs: [avoir(ht)] });
const payee = (id: string, ht: number) =>
  facture(id, ht, { statut: "payee", payments: [{ status: "succeeded" }] });

function devis(factures: Facture[], surcharge: Record<string, unknown> = {}) {
  return {
    id: DEVIS_ID,
    numero: "AXI-DEV-2030-001",
    statut: "accepte",
    activite: "implementation",
    refClient: null,
    clientId: "cli-1",
    lignes: [{ designation: "L", quantite: 1, prixUnitaireHtCents: 100000, tauxTvaPercent: 20 }],
    acceptedAt: new Date("2020-01-01T00:00:00Z"),
    client: { type: "entreprise" },
    offre: null,
    formuleRetenue: null,
    facturesFormation: factures,
    ...surcharge,
  };
}

/** Échéancier 30/20/50 sur 100 000 : le palier 2 diffère du palier 1. */
function offre() {
  const o = offreFictive();
  return {
    ...o,
    formulesProposees: ["achat" as const],
    automatisations: [],
    abonnement: undefined,
    achat: {
      ...o.achat!,
      lignes: [{ libelle: "L", quantite: 1, prixHtCents: 100000, tauxTvaBps: 2000 }],
      phases: [30, 20, 50].map((p, i) => ({
        rang: i + 1,
        libelle: `Palier ${i + 1}`,
        pourcentage: p,
        declencheur: "signature" as const,
      })),
    },
  };
}
const aFormules = { offre: offre(), formuleRetenue: "achat" };

function deuxPaliers(premier: number, second: number) {
  const o = offre();
  return {
    offre: {
      ...o,
      achat: {
        ...o.achat,
        phases: [premier, second].map((p, i) => ({
          rang: i + 1,
          libelle: `Palier ${i + 1}`,
          pourcentage: p,
          declencheur: "signature" as const,
        })),
      },
    },
    formuleRetenue: "achat",
  };
}

/** La lecture de l'action et la relecture sous verrou voient les mêmes lignes. */
function enBase(factures: Facture[], surcharge: Record<string, unknown> = {}, relues = factures) {
  h.devisFind.mockResolvedValue(devis(factures, surcharge));
  h.factureFind.mockImplementation(async (args: { where: { devisId?: string } }) =>
    args.where.devisId ? relues : [],
  );
}

const lignesCreees = () =>
  h.create.mock.calls[0]![0].data.lignes as Array<{
    quantite: number;
    prixUnitaireHtCents: number;
  }>;
const totalCree = () => h.create.mock.calls[0]![0].data.montantHtCents as number;

const solder = () => genererFactureDepuisDevisAction({ devisId: DEVIS_ID });
const acompte = (p: number) =>
  genererFactureDepuisDevisAction({ devisId: DEVIS_ID, acomptePercent: p });

beforeEach(() => {
  vi.clearAllMocks();
  h.sessions.mockResolvedValue([]);
  h.create.mockResolvedValue({ id: "f-neuve", numero: "AXI-FACT-2030-009" });
});

describe("devis 1000 : acompte 300 payé, solde 700", () => {
  it("avoir total sur le solde → nouveau solde 700, UNE seule déduction", async () => {
    enBase([payee("a", 30000), eteinte("s", 70000)]);
    expect(await solder()).toHaveProperty("data");
    expect(totalCree()).toBe(70000);
    expect(lignesCreees()).toHaveLength(2);
  });

  const s = (surcharge: Partial<Facture>) => facture("s", 70000, surcharge);
  it.each<[string, Facture]>([
    ["avoir de 699,99", s({ avoirs: [avoir(69999)] })],
    ["avoir partiel", s({ avoirs: [avoir(20000)] })],
    ["facture payée avec avoir total", { ...payee("s", 70000), avoirs: [avoir(70000)] }],
    [
      "encaissement partiel",
      s({
        statut: "partiellement_payee",
        payments: [{ status: "succeeded" }],
        avoirs: [avoir(70000)],
      }),
    ],
    ["geste commercial", s({ avoirs: [avoir(70000, "emise", true)] })],
    ["avoir annulé", s({ avoirs: [avoir(70000, "annulee")] })],
    ["avoir brouillon", s({ avoirs: [avoir(70000, "brouillon")] })],
  ])("%s → le solde reste refusé", async (_nom, solde) => {
    enBase([payee("a", 30000), solde]);
    expect(await solder()).toHaveProperty("error");
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe("devis à formules", () => {
  it("palier 1 éteint : il se représente, au même montant", async () => {
    enBase([eteinte("a", 30000)], aFormules);
    expect(await acompte(30)).toHaveProperty("data");
    expect(totalCree()).toBe(30000);
  });

  it("palier 1 éteint avec palier 2 vivant → refus qui nomme la facture à régler", async () => {
    enBase([eteinte("a", 30000), facture("b", 20000)], aFormules);
    expect(await acompte(30)).toMatchObject({ error: expect.stringContaining("F-b") });
    expect(h.create).not.toHaveBeenCalled();
  });

  it("palier 1 annulé puis refait → palier 2 accepté, à son montant", async () => {
    enBase([eteinte("a", 30000), facture("a2", 30000)], aFormules);
    expect(await acompte(20)).toHaveProperty("data");
    expect(totalCree()).toBe(20000);
  });

  it("palier 1 refait et palier 2 émis → solde accepté", async () => {
    enBase([eteinte("a", 30000), facture("a2", 30000), facture("b", 20000)], aFormules);
    expect(await solder()).toHaveProperty("data");
    expect(totalCree()).toBe(50000);
  });

  it("palier 1 payé, palier 2 annulé puis refait → solde accepté", async () => {
    enBase([payee("a", 30000), eteinte("b", 20000), facture("b2", 20000)], aFormules);
    expect(await solder()).toHaveProperty("data");
    expect(totalCree()).toBe(50000);
  });

  it("deux paliers : le premier refait, le second (solde) est accepté", async () => {
    enBase([eteinte("a", 30000), facture("a2", 30000)], deuxPaliers(30, 70));
    expect(await solder()).toHaveProperty("data");
    expect(totalCree()).toBe(70000);
  });

  it("deux paliers égaux, [palier 1 éteint, palier 2 seul] → accepté : le total reste juste", async () => {
    // Le trou est indétectable par le montant (50 % = 50 %). La facture restante occupe la place
    // du palier 1 et le solde la complète : 50 000 + 50 000 = le total du devis, rien en double.
    enBase([eteinte("a", 50000), facture("b", 50000)], deuxPaliers(50, 50));
    expect(await solder()).toHaveProperty("data");
    expect(totalCree()).toBe(50000);
  });

  it("aucune facture éteinte : inchangé, même si un montant diffère de l'échéancier", async () => {
    enBase([facture("a", 25000)], aFormules);
    expect(await acompte(20)).toHaveProperty("data");
    expect(totalCree()).toBe(20000);
  });

  it("relecture sous verrou : un échéancier rompu entre-temps → rien créé", async () => {
    // Mêmes factures comptées (même empreinte), mais une éteinte est apparue dans le devis.
    enBase([facture("b", 20000)], aFormules, [eteinte("a", 30000), facture("b", 20000)]);
    expect(await acompte(20)).toMatchObject({ error: expect.stringContaining("F-b") });
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe("particulier : plafond légal de 30 %", () => {
  const particulier = { client: { type: "particulier" } };

  it("acompte de 30 % éteint → un nouvel acompte de 30 % est accepté", async () => {
    enBase([eteinte("a", 30000)], particulier);
    expect(await acompte(30)).toHaveProperty("data");
    expect(totalCree()).toBe(30000);
  });

  it.each<[string, Facture]>([
    [
      "partiellement encaissé",
      facture("a", 30000, {
        statut: "partiellement_payee",
        payments: [{ status: "succeeded" }],
        avoirs: [avoir(30000)],
      }),
    ],
    ["payé puis remboursé", { ...payee("a", 30000), avoirs: [avoir(30000)] }],
  ])("acompte %s → refus", async (_nom, f) => {
    enBase([f], particulier);
    expect(await acompte(30)).toMatchObject({ error: expect.stringContaining("L6353-6") });
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe("une session du devis", () => {
  /** Devis de 1000 dont l'acompte de 300 est émis, et une facture globale de sa session. */
  function avecSession(globale: Record<string, unknown> | null) {
    const a = facture("a", 30000);
    enBase([a]);
    h.sessions.mockImplementation(async (q: { where: { devisId?: string } }) =>
      q.where.devisId === DEVIS_ID ? [{ id: "s-1" }] : [],
    );
    h.queryRaw.mockResolvedValue([{ acquis: true }]);
    const commun = { destinataire: "entreprise", dossierPayeurs: [], enrollmentId: null };
    h.factureFind.mockImplementation(
      async (q: {
        where: { devisId?: string; enrollmentId?: null; sessionId?: unknown; OR?: unknown[] };
      }) => {
        if (q.where.devisId) return [a];
        if (q.where.enrollmentId !== null) return [];
        return [
          // La lecture des seules factures de session n'a pas l'acompte du devis.
          ...(q.where.sessionId ? [] : [{ ...a, ...commun, sessionId: null }]),
          ...(globale
            ? [{ ...facture("g", 100000), ...commun, sessionId: "s-1", ...globale }]
            : []),
        ];
      },
    );
  }

  it("sans facture globale : le solde se facture", async () => {
    avecSession(null);
    expect(await solder()).toHaveProperty("data");
    expect(totalCree()).toBe(70000);
  });

  it("déjà facturée pour le tout à l'entreprise : solde refusé, rien n'est créé", async () => {
    avecSession({});
    expect(await solder()).toEqual({ error: expect.stringMatching(/F-g.*avoir total/) });
    expect(h.create).not.toHaveBeenCalled();
  });

  const opco = { destinataire: "opco", dossierPayeurs: [{ payeurType: "opco_subroge" }] };

  it("part d'un financeur : l'acompte est permis jusqu'au total du devis, refusé au-delà", async () => {
    avecSession({ ...opco, montantHtCents: 60000 });
    expect(await acompte(11)).toEqual({ error: expect.stringMatching(/F-g.*100,00 € HT/) });
    expect(await acompte(10)).toHaveProperty("data");
    expect(totalCree()).toBe(10000);
  });

  it.each([
    ["655,50 € : il reste 44,50 €", { montantHtCents: 65550, montantTvaCents: 13110 }, 4450, 890],
    [
      "655,50 € moins un avoir partiel de 100 €",
      { montantHtCents: 65550, montantTvaCents: 13110, avoirs: [avoir(10000)] },
      14450,
      2890,
    ],
    [
      "655,50 € et un geste commercial, qui ne libère rien",
      { montantHtCents: 65550, montantTvaCents: 13110, avoirs: [avoir(10000, "emise", true)] },
      4450,
      890,
    ],
    ["699,99 € : il reste un centime", { montantHtCents: 69999, montantTvaCents: 14000 }, 1, 0],
  ])("solde après une part OPCO de %s", async (_nom, part, ht, tva) => {
    avecSession({ ...opco, ...part });
    expect(await solder()).toHaveProperty("data");
    expect(h.create.mock.calls[0]![0].data).toMatchObject({
      montantHtCents: ht,
      montantTvaCents: tva,
      montantTtcCents: ht + tva,
    });
    expect(lignesCreees()).toHaveLength(3);
  });

  it("il ne reste rien : refus clair, qui nomme la facture", async () => {
    avecSession({ ...opco, montantHtCents: 70000 });
    expect(await solder()).toEqual({
      error: expect.stringMatching(/F-g.*Il ne reste rien à facturer/),
    });
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe("lecture des factures du devis", () => {
  it("hors avoirs et annulées, triées par `createdAt` croissant, aux deux lectures", async () => {
    enBase([payee("a", 30000)]);
    expect(await solder()).toHaveProperty("data");
    const filtre = { statut: { not: "annulee" }, avoirDeId: null };
    const tri = { createdAt: "asc" };
    expect(h.devisFind).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          facturesFormation: expect.objectContaining({ where: filtre, orderBy: tri }),
        }),
      }),
    );
    expect(h.factureFind).toHaveBeenCalledWith(
      expect.objectContaining({ where: { devisId: DEVIS_ID, ...filtre }, orderBy: tri }),
    );
  });
});

describe("crochet de relecture sous verrou", () => {
  it("relecture identique → créé, dans une vraie transaction, après les deux verrous", async () => {
    enBase([payee("a", 30000)]);
    expect(await solder()).toHaveProperty("data");
    expect(h.transaction).toHaveBeenCalledTimes(1);
    expect(h.executeRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      h.queryRaw.mock.invocationCallOrder[0]!,
    );
    expect(h.queryRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      h.create.mock.invocationCallOrder[0]!,
    );
  });

  it.each<[string, Facture[]]>([
    ["une facture de plus", [payee("a", 30000), facture("s", 70000)]],
    ["un montant différent", [payee("a", 40000)]],
    ["une facture éteinte entre-temps", [eteinte("a", 30000)]],
  ])("relecture différente (%s) → rien créé, message rendu", async (_nom, relues) => {
    enBase([payee("a", 30000)], {}, relues);
    expect(await solder()).toMatchObject({ error: expect.stringContaining("rechargez la page") });
    expect(h.create).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ["sur la transaction", "transaction"],
    ["à la création", "create"],
  ])("délai de transaction dépassé (P2028) %s → message qui invite à réessayer", async (_n, ou) => {
    enBase([payee("a", 30000)]);
    const erreur = Object.assign(new Error("Transaction already closed: timeout"), {
      code: "P2028",
    });
    if (ou === "transaction") h.executeRaw.mockRejectedValueOnce(erreur);
    else h.create.mockRejectedValueOnce(erreur);
    const r = await solder();
    expect(r).toMatchObject({ error: expect.stringContaining("réessayez") });
    expect((r as { error: string }).error).not.toContain("Transaction already closed");
  });

  it("collision de numéro : la reprise rejoue le crochet dans une transaction neuve", async () => {
    enBase([payee("a", 30000)]);
    h.create.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }));
    expect(await solder()).toHaveProperty("data");
    expect(h.transaction).toHaveBeenCalledTimes(2);
    expect(h.executeRaw).toHaveBeenCalledTimes(2);
  });

  it("sans crochet, canal Partners fermé : ancien chemin, aucune transaction", async () => {
    enBase([]);
    await genererFactureLibre({
      clientId: "cli-1",
      activite: "audit",
      lignes: [{ designation: "L", quantite: 1, prixUnitaireHtCents: 1000 }],
    });
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.transaction).not.toHaveBeenCalled();
  });
});
