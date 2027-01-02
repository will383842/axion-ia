// @vitest-environment node

/**
 * Un relevé figé AVANT le nouveau libellé (Journée IA, formation de 3 jours ou plus) part toujours et ne
 * se rectifie pas pour ce seul libellé ; toute autre différence bloque comme avant. Le calcul est le VRAI.
 * Valeurs inventées.
 *
 * Le contenu « d'avant » est obtenu avec la même commission SANS palier : l'ancien calcul écrivait alors
 * l'activité, exactement comme pour ces deux paliers, et rien d'autre du contenu ne dépend du palier.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Statut = "prepare" | "envoi_en_cours" | "envoye" | "echec" | "ecarte";

const s = vi.hoisted(() => ({
  ligne: null as null | Record<string, unknown>,
  envoyer: vi.fn(),
  entree: vi.fn(),
  create: vi.fn(),
  pdf: vi.fn(),
  ecritures: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    lotReleveMensuel: { create: async () => ({ id: "lot-1" }), update: async () => ({}) },
    releveMensuelApporteur: {
      findMany: async ({ where }: { where: { statut?: Statut; id?: { notIn?: string[] } } }) => {
        const l = s.ligne!;
        // Deux lecteurs : la tranche de l'envoi (filtre de statut) et la liste des versions.
        if (where.statut === undefined) return [l];
        return l.statut === where.statut && !where.id?.notIn?.includes(l.id as string) ? [l] : [];
      },
      findUnique: async () => s.ligne,
      updateMany: async ({ data }: { data: Record<string, unknown> }) => {
        s.ecritures.push(data);
        return { count: 1 };
      },
      create: s.create,
    },
    commissionApporteur: { findMany: async () => [] },
    pieceAutofactureApporteur: { findMany: async () => [] },
    activityLog: { findFirst: async () => null },
    apporteurReseau: {
      findUnique: async () => ({ prenom: "Alex", nom: "Fictif", denomination: null }),
    },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("../../envois", () => ({ envoyer: s.envoyer }));
vi.mock("../../commissions", () => ({ dejaEnvoye: async () => false }));
vi.mock("../preparation", async (orig) => ({
  ...(await orig<typeof import("../preparation")>()),
  anomaliesDeCompletude: async () => [],
}));
vi.mock("../reprise", async (orig) => ({
  ...(await orig<typeof import("../reprise")>()),
  reprendreEnvoisEnCours: vi.fn(),
  abandonnerLotsMorts: vi.fn(),
}));
vi.mock("../lecture", () => ({ lireEntreeReleve: s.entree }));
vi.mock("../pdf", () => ({ rendreEtStockerPdfReleve: s.pdf }));
vi.mock("../../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ emailsQueue: null }));

import { calculerReleve } from "../calcul";
import { envoyerLot } from "../envoi";
import { etablirRectificatif } from "../rectificatif";
import type { CommissionLue, ContenuReleveV1, EntreeReleve } from "../types";
import { commission, piece } from "./fixtures";

const MAINTENANT = new Date("2026-11-10T08:00:00Z");
const PERIODE = "2026-10";

const entree = (commissions: CommissionLue[]): EntreeReleve => ({
  periode: PERIODE,
  preparationAt: MAINTENANT,
  commissions,
  pieces: [piece()],
});

/** La commission, et une seconde en attente d'autofacture (l'autre lecteur du libellé). */
const paire = (over: Partial<CommissionLue>): CommissionLue[] => [
  commission(over),
  commission({
    ...over,
    id: "c-attente",
    entreprise: "Entreprise en attente",
    autofactureNumero: null,
    autofactureEmiseAt: null,
    autofactureAttenteDepuis: new Date("2026-10-20T10:00:00Z"),
    autofactureAttenteMotif: "donnée manquante",
  }),
];

const CAS: Array<[string, Partial<CommissionLue>]> = [
  ...(["formation", "audit", "implementation"] as const).map(
    (activite): [string, Partial<CommissionLue>] => [
      `Journée IA, activité ${activite}`,
      { activite, palier: "journee-ia", regleAppliquee: "journee_ia" },
    ],
  ),
  ["3 jours ou plus", { palier: "formation-generale-3j-plus", regleAppliquee: "forfait_palier" }],
  [
    "3 jours ou plus, 2 sessions",
    { palier: "formation-metier-3j-plus-2s", regleAppliquee: "forfait_sessions" },
  ],
];

const avantLaMiseEnLigne = (over: Partial<CommissionLue>): ContenuReleveV1 =>
  calculerReleve(entree(paire({ ...over, palier: null }))).contenu;

function poser(statut: Statut, contenu: ContenuReleveV1) {
  s.ligne = {
    id: "id-0",
    numero: "REL-2026-10-0004",
    apporteurId: "a1",
    periode: PERIODE,
    rang: 0,
    statut,
    contenu: structuredClone(contenu),
    pdfR2Key: "apporteurs/releves/a1/REL-2026-10-0004-abcd1234.pdf",
    envoyeAt: new Date("2026-11-02T09:00:00Z"),
    prepareAt: new Date("2026-11-02T07:00:00Z"),
    apporteur: { prenom: "Alex", email: "apporteur@exemple.invalid" },
  };
}

const envoyerLeLot = (mode: "tous" | "echecs") =>
  envoyerLot({ periode: PERIODE, declenchePar: "console:admin-1", mode, maintenant: MAINTENANT });

beforeEach(() => {
  vi.clearAllMocks();
  s.ecritures = [];
  s.envoyer.mockResolvedValue("envoye");
  s.create.mockResolvedValue({ id: "id-1" });
  s.pdf.mockImplementation(async (_c: unknown, cle: string) => ({
    r2Key: cle,
    sha256: "e".repeat(64),
  }));
});

describe.each(CAS)("relevé figé avant le nouveau libellé : %s", (_nom, over) => {
  beforeEach(() => s.entree.mockResolvedValue(entree(paire(over))));

  it.each([
    ["prepare", "tous"],
    ["echec", "echecs"],
  ] as const)("ligne %s : l'envoi passe, contenu figé inchangé", async (statut, mode) => {
    const avant = avantLaMiseEnLigne(over);
    poser(statut, avant);
    expect(await envoyerLeLot(mode)).toMatchObject({ nbEnvoyes: 1, nbBloques: 0 });
    expect(s.ligne!.contenu).toEqual(avant);
    for (const e of s.ecritures) {
      expect(e).not.toHaveProperty("contenu");
      expect(e).not.toHaveProperty("empreinteSha256");
      expect(e).not.toHaveProperty("pdfR2Key");
    }
    expect(s.pdf).not.toHaveBeenCalled();
  });

  it("ligne envoyée : pas de rectificatif pour ce seul libellé", async () => {
    poser("envoye", avantLaMiseEnLigne(over));
    expect(await etablirRectificatif("id-0", MAINTENANT)).toEqual({
      ok: false,
      message: "Aucun changement depuis le relevé envoyé : rien à rectifier.",
    });
    expect(s.create).not.toHaveBeenCalled();
  });

  const AUTRES: Array<[string, () => CommissionLue[]]> = [
    ["un centime changé", () => paire({ ...over, montantCents: 10_001 })],
    [
      "une ligne ajoutée",
      () => [...paire(over), commission({ ...over, id: "c-plus", entreprise: "Autre société" })],
    ],
    ["une entreprise renommée", () => paire({ ...over, entreprise: "Société renommée" })],
    [
      "une date changée",
      () => paire({ ...over, factureClientDate: new Date("2026-09-21T10:00:00Z") }),
    ],
  ];

  it.each(AUTRES)("%s : l'envoi reste bloqué, le rectificatif possible", async (_d, donnees) => {
    s.entree.mockResolvedValue(entree(donnees()));
    poser("prepare", avantLaMiseEnLigne(over));
    expect(await envoyerLeLot("tous")).toMatchObject({ nbEnvoyes: 0, nbBloques: 1 });
    expect(s.envoyer).not.toHaveBeenCalled();
    poser("envoye", avantLaMiseEnLigne(over));
    expect(await etablirRectificatif("id-0", MAINTENANT)).toMatchObject({ ok: true });
  });
});

describe("relevé calculé désormais", () => {
  it("Journée IA : le nouveau libellé, sur la ligne facturée et sur la ligne en attente", () => {
    const c = calculerReleve(entree(paire(CAS[0]![1]))).contenu;
    expect(c.facturees.lignes[0]!.prestation).toBe("Journée IA");
    expect(c.report.enAttenteAutofacture[0]!.prestation).toBe("Journée IA");
  });

  it.each([
    ["formation-generale-3j-plus", "Formation générale, 3 jours ou plus"],
    ["formation-metier-3j-plus-2s", "Formation par métier, 3 jours ou plus, 2 sessions"],
    ["formation-secteur-3j-plus", "Formation par secteur, 3 jours ou plus"],
  ])("palier %s : libellé dans la prestation et dans la règle", (palier, libelle) => {
    const c = calculerReleve(
      entree([commission({ palier, regleAppliquee: "forfait_palier" })]),
    ).contenu;
    expect(c.facturees.lignes[0]!.prestation).toBe(libelle);
    expect(c.facturees.lignes[0]!.regle!.libelle).toBe(`Forfait du palier ${libelle}`);
  });
});
