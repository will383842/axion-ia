// @vitest-environment node
/**
 * Facture faite depuis un devis : la « date de réalisation » est celle des sessions du devis, jamais
 * la date d'émission quand elles sont connues. Émission et régénération, vraies Server Actions.
 */
import { render } from "@react-email/render";
import { beforeEach, describe, expect, it, vi } from "vitest";

interface Session {
  id: string;
  devisId: string | null;
  sessionReporteeId: string | null;
  statut: string;
  dateDebut: Date;
  dateFin: Date;
}

const h = vi.hoisted(() => ({
  sessions: [] as unknown[],
  devisFind: vi.fn(),
  factureFind: vi.fn(),
  genererFactureLibre: vi.fn(),
  generateDocument: vi.fn(),
  lectureEnPanne: { v: false },
  /** Factures réellement créées par le double d'émission (crochet `avant` passé). */
  creees: [] as unknown[],
  documentOrigine: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $executeRaw: vi.fn(async () => 0),
    $queryRaw: vi.fn(async () => [{ acquis: true }]),
    documentGenere: { findFirst: (...a: unknown[]) => h.documentOrigine(...a) },
    devis: { findUnique: (...a: unknown[]) => h.devisFind(...a) },
    documentSignature: { findMany: vi.fn().mockResolvedValue([]) },
    factureFormation: {
      findUnique: (...a: unknown[]) => h.factureFind(...a),
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({})),
    },
    trainingSession: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        (h.sessions as Session[]).find((s) => s.id === where.id) ?? null,
      findMany: async ({
        where,
      }: {
        where: {
          devisId?: string;
          sessionReporteeId?: { in: string[] };
          id?: { in?: string[]; notIn?: string[] };
          statut?: { notIn: string[] };
        };
      }) => {
        if (h.lectureEnPanne.v) throw new Error("base indisponible");
        return (h.sessions as Session[]).filter(
          (s) =>
            (where.devisId === undefined || s.devisId === where.devisId) &&
            (where.sessionReporteeId === undefined ||
              where.sessionReporteeId.in.includes(s.sessionReporteeId ?? "")) &&
            (where.id?.in === undefined || where.id.in.includes(s.id)) &&
            (where.id?.notIn === undefined || !where.id.notIn.includes(s.id)) &&
            (where.statut === undefined || !where.statut.notIn.includes(s.statut)),
        );
      },
    },
  },
}));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: (...a: unknown[]) => h.generateDocument(...a),
}));
vi.mock("@/server/qualiopi/documents/version-piece-origine", () => ({
  versionGabaritDeLaPieceOrigine: vi.fn(async () => undefined),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: vi.fn(async () => ({})),
  assertOrganismeComplet: vi.fn(),
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: vi.fn(async () => 20),
}));
vi.mock("@/lib/legal-identity", () => ({ resolveRibFacture: vi.fn(async () => null) }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn(async () => ({ userId: "adm", role: "super_admin" })),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", () => ({ formulesActives: vi.fn() }));
vi.mock("@/server/qualiopi/financements/facture-libre", () => ({
  genererFactureLibre: (...a: unknown[]) => h.genererFactureLibre(...a),
  genererAvoirFacture: vi.fn(),
  enregistrerPaiementFacture: vi.fn(),
}));
vi.mock("@/server/qualiopi/financements/dossier-financement", () => ({
  transitionnerDossier: vi.fn(),
  creerDossierDepuisSession: vi.fn(),
}));

import { FactureEnvoiEmail } from "@/lib/email/templates/facture-envoi";
import { genererPdfFactureFormation } from "@/server/qualiopi/financements/facture-formation-emission";
import { genererFactureDepuisDevisAction } from "./facturation-hub";

const DEVIS_ID = "33333333-3333-4333-8333-333333333333";
const NUMERO_DEVIS = "AXI-DEV-2030-001";
const A_VENIR = "à venir, selon le calendrier du devis";

function session(id: string, debut: string, fin: string, over: Partial<Session> = {}): Session {
  return {
    id,
    devisId: DEVIS_ID,
    sessionReporteeId: null,
    statut: "planifiee",
    dateDebut: new Date(`${debut}T09:00:00Z`),
    dateFin: new Date(`${fin}T17:00:00Z`),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.sessions = [];
  h.lectureEnPanne.v = false;
  h.devisFind.mockResolvedValue({
    id: DEVIS_ID,
    numero: NUMERO_DEVIS,
    statut: "accepte",
    activite: "formation",
    refClient: null,
    clientId: "cli-1",
    lignes: [{ designation: "L", quantite: 1, prixUnitaireHtCents: 100000, tauxTvaPercent: 20 }],
    acceptedAt: new Date("2030-01-01T00:00:00Z"),
    client: { type: "entreprise" },
    offre: null,
    formuleRetenue: null,
    facturesFormation: [],
  });
  h.creees = [];
  h.documentOrigine.mockResolvedValue(null);
  // Comme le vrai : le crochet `avant` tourne dans la transaction, puis la pièce lit `input`.
  h.genererFactureLibre.mockImplementation(
    async (input: object, options: { avant?: (tx: unknown) => Promise<unknown> }) => {
      await options.avant?.((await import("@/lib/prisma")).prisma);
      h.creees.push({ ...input });
      return { factureId: "f", numero: "N", chorusProRequis: false };
    },
  );
  h.generateDocument.mockResolvedValue({ id: "doc" });
});

async function emettre(acomptePercent?: number) {
  const r = await genererFactureDepuisDevisAction({
    devisId: DEVIS_ID,
    nature: acomptePercent === undefined ? "solde" : "acompte",
    ...(acomptePercent === undefined ? {} : { acomptePercent }),
    // Montant HT revérifié par le crochet `avant` : devis de 1 000 €.
    montantHtConfirmeCents: 1000 * (acomptePercent ?? 100),
    montantTtcConfirmeCents: 0,
    dejaFactureConfirmeCents: 0,
  });
  return r;
}

async function periodeEmise(acomptePercent?: number): Promise<string | undefined> {
  expect(await emettre(acomptePercent)).toHaveProperty("data");
  return (h.creees.at(-1) as { periodePrestation?: string }).periodePrestation;
}

async function regenerer(lignes: unknown[], sessionId: string | null = null) {
  h.factureFind.mockResolvedValue({
    id: "fac-1",
    numero: "AXI-FACT-2030-001",
    destinataireNom: "Entreprise fictive",
    destinataireSiret: null,
    destinataireAdresse: null,
    destinataireTvaIntracom: null,
    refClient: null,
    montantHtCents: 30000,
    lignes,
    regimeTva: "assujetti",
    subrogation: false,
    numeroDossierOpco: null,
    documentId: null,
    emiseAt: new Date("2030-02-01T10:00:00Z"),
    echeanceAt: new Date("2030-03-01T10:00:00Z"),
    sessionId,
    devisId: DEVIS_ID,
    devis: { numero: NUMERO_DEVIS },
    destinataire: "entreprise",
    session: null,
  });
  expect(await genererPdfFactureFormation("fac-1")).toHaveProperty("data");
  return h.generateDocument.mock.calls.at(-1)![0].buildElement().props.data as {
    numero: string;
    periodePrestation?: string;
    lignes: unknown[];
    tauxTvaStandardPercent: number;
  };
}

const LIGNE_TOTALE = [{ designation: "L", quantite: 1, prixUnitaireHtCents: 30000 }];
const LIGNE_ACOMPTE = [
  {
    designation: `Acompte de 30 % — devis ${NUMERO_DEVIS}`,
    quantite: 1,
    prixUnitaireHtCents: 30000,
  },
];

const CAS: [string, Session[], string | undefined][] = [
  ["session d'un jour", [session("a", "2030-03-04", "2030-03-04")], "04/03/2030"],
  [
    "session de plusieurs jours",
    [session("a", "2030-03-04", "2030-03-06")],
    "du 04/03/2030 au 06/03/2030",
  ],
  [
    "deux sessions : du plus tôt au plus tard",
    [session("a", "2030-04-10", "2030-04-11"), session("b", "2030-03-04", "2030-03-04")],
    "du 04/03/2030 au 11/04/2030",
  ],
  [
    "session annulée écartée",
    [
      session("a", "2030-03-04", "2030-03-04"),
      session("b", "2030-05-01", "2030-05-02", { statut: "annulee" }),
    ],
    "04/03/2030",
  ],
  [
    "session reportée : la nouvelle date gagne",
    [
      session("a", "2030-03-04", "2030-03-04", { statut: "reportee" }),
      session("b", "2030-05-06", "2030-05-06", { devisId: null, sessionReporteeId: "a" }),
    ],
    "06/05/2030",
  ],
  ["aucune session", [], undefined],
];

describe("facture totale ou solde depuis un devis", () => {
  it.each(CAS)("%s : émission et régénération identiques", async (_nom, sessions, attendu) => {
    h.sessions = sessions;
    expect(await periodeEmise()).toBe(attendu);
    expect((await regenerer(LIGNE_TOTALE)).periodePrestation).toBe(attendu);
  });
});

describe("acompte", () => {
  it("avec session : la date de la session, à l'émission comme à la régénération", async () => {
    h.sessions = [session("a", "2030-03-04", "2030-03-04")];
    expect(await periodeEmise(30)).toBe("04/03/2030");
    expect((await regenerer(LIGNE_ACOMPTE)).periodePrestation).toBe("04/03/2030");
  });

  it("sans session : « à venir », jamais la date d'émission", async () => {
    expect(await periodeEmise(30)).toBe(A_VENIR);
    expect((await regenerer(LIGNE_ACOMPTE)).periodePrestation).toBe(A_VENIR);
  });

  it("une ligne qui ne fait que ressembler à un acompte n'est pas devinée", async () => {
    const autre = [{ ...LIGNE_ACOMPTE[0]!, designation: "Acompte de 30 % — devis AUTRE" }];
    expect((await regenerer(autre)).periodePrestation).toBeUndefined();
  });
});

describe("rien d'autre ne change", () => {
  it("émission : lignes, devis, client et TVA transmis tels quels", async () => {
    h.sessions = [session("a", "2030-03-04", "2030-03-04")];
    await emettre();
    const { periodePrestation: _, ...reste } = h.genererFactureLibre.mock.calls[0]![0];
    expect(reste).toEqual({
      clientId: "cli-1",
      activite: "formation",
      devisId: DEVIS_ID,
      lignes: [{ designation: "L", quantite: 1, prixUnitaireHtCents: 100000, tauxTvaPercent: 20 }],
    });
  });

  it("régénération : numéro, montants et taux de la base", async () => {
    h.sessions = [session("a", "2030-03-04", "2030-03-04")];
    const data = await regenerer(LIGNE_TOTALE);
    expect(data).toMatchObject({
      numero: "AXI-FACT-2030-001",
      lignes: LIGNE_TOTALE,
      tauxTvaStandardPercent: 20,
    });
  });

  it("lecture de la période en panne : refus AVANT toute création", async () => {
    h.lectureEnPanne.v = true;
    expect(await emettre()).toHaveProperty("error");
    expect(h.creees).toHaveLength(0);
  });
});

describe("régénération : la période figée à l'émission prime (REFONTE-520)", () => {
  const instantane = (periodePrestation?: string) => ({
    metadata: {
      renderData: {
        data: {
          numero: "AXI-FACT-2030-001",
          ...(periodePrestation !== undefined ? { periodePrestation } : {}),
        },
      },
    },
  });
  const annulee = [session("a", "2030-03-04", "2030-03-04", { statut: "annulee" })];
  const autre = [
    session("a", "2030-03-04", "2030-03-04", { statut: "annulee" }),
    session("b", "2030-06-01", "2030-06-02"),
  ];

  it.each([
    ["session annulée après l'émission", annulee, "04/03/2030"],
    ["session remplacée après l'émission", autre, "04/03/2030"],
    ["« à venir » figé, session planifiée depuis", autre, A_VENIR],
  ])("%s : la pièce garde sa période", async (_nom, sessions, figee) => {
    h.sessions = sessions;
    h.documentOrigine.mockResolvedValue(instantane(figee));
    expect((await regenerer(LIGNE_TOTALE)).periodePrestation).toBe(figee);
  });

  const memeDestinataire = {
    metadata: {
      path: ["renderData", "data", "client", "raisonSociale"],
      equals: "Entreprise fictive",
    },
  };
  it.each([
    ["facture de session", "ses-1", [{ sessionId: "ses-1" }, memeDestinataire]],
    ["facture sans session", null, [memeDestinataire]],
  ])(
    "%s : PREMIÈRE pièce non annulée de ce numéro ET de ce dossier",
    async (_nom, sessionId, dossier) => {
      await regenerer(LIGNE_TOTALE, sessionId);
      expect(h.documentOrigine).toHaveBeenCalledWith({
        where: {
          type: "facture",
          annuleeAt: null,
          metadata: { path: ["renderData", "data", "numero"], equals: "AXI-FACT-2030-001" },
          OR: dossier,
        },
        orderBy: { createdAt: "asc" },
        select: { metadata: true },
      });
    },
  );

  it.each([
    ["aucun instantané", null],
    ["instantané sans période", instantane()],
    ["instantané illisible", { metadata: "x" }],
  ])("%s : calcul d'aujourd'hui", async (_nom, doc) => {
    h.sessions = [session("a", "2030-03-04", "2030-03-04")];
    h.documentOrigine.mockResolvedValue(doc);
    expect((await regenerer(LIGNE_TOTALE)).periodePrestation).toBe("04/03/2030");
  });
});

describe("émission : période lue dans la transaction, après le verrou (REFONTE-520)", () => {
  it("un changement de session pendant l'attente du verrou est pris en compte", async () => {
    h.sessions = [session("a", "2030-03-04", "2030-03-04")];
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.$executeRaw).mockImplementationOnce((async () => {
      h.sessions = [session("a", "2030-05-06", "2030-05-06")];
      return 0;
    }) as never);
    expect(await periodeEmise()).toBe("06/05/2030");
  });

  it("transaction rejouée : la période de la première lecture ne reste pas", async () => {
    h.sessions = [session("a", "2030-03-04", "2030-03-04")];
    h.genererFactureLibre.mockImplementationOnce(
      async (input: object, options: { avant: (tx: unknown) => Promise<unknown> }) => {
        const { prisma } = await import("@/lib/prisma");
        await options.avant(prisma);
        h.sessions = [];
        await options.avant(prisma);
        h.creees.push({ ...input });
        return { factureId: "f", numero: "N", chorusProRequis: false };
      },
    );
    expect(await periodeEmise()).toBeUndefined();
  });
});

describe("e-mail de facture et d'avoir", () => {
  it.each([
    ["fr", false, "Bonjour", "Veuillez trouver"],
    ["fr", true, "Bonjour", "Veuillez trouver"],
    ["en", false, "Hello", "Please find"],
    ["en", true, "Hello", "Please find"],
  ] as const)(
    "%s, avoir=%s : la salutation vient d'abord",
    async (locale, estAvoir, bonjour, corps) => {
      const texte = await render(
        <FactureEnvoiEmail
          locale={locale}
          payload={{ clientNom: "X", numero: "N-1", estAvoir, salutation: {} }}
        />,
        { plainText: true },
      );
      expect(texte.indexOf(bonjour)).toBeGreaterThan(-1);
      expect(texte.indexOf(bonjour)).toBeLessThan(texte.indexOf(corps));
      expect(texte.match(/PDF format|format PDF/g)).toHaveLength(1);
      if (locale === "fr") expect(texte).not.toMatch(/cet email/);
    },
  );
});
