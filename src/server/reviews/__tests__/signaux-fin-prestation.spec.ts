/**
 * @vitest-environment node
 */
// L16 (C10, C11) : les signaux de fin de prestation. Chaque garde a son test, et il rougit si elle saute.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  reglage: vi.fn(),
  demander: vi.fn(),
  sessions: vi.fn(),
  missions: vi.fn(),
  seances: vi.fn(),
  contrats: vi.fn(),
  factures: vi.fn(),
  invitations: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainingSession: { findMany: m.sessions },
    auditMission: { findMany: m.missions },
    coachingSession: { findMany: m.seances },
    coachingContract: { findMany: m.contrats },
    factureFormation: { findMany: m.factures },
    reviewInvitation: { findMany: m.invitations },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  isDecryptedEmailUsable: (v: string | null) => !!v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
}));
vi.mock("../demandes-reglages", () => ({ lireReglageDemandes: m.reglage }));
vi.mock("../invitations-clients", () => ({ demanderAvisClient: m.demander }));

import {
  balayerSignauxFinPrestation,
  cleDePrestation,
  devisEncoreEnCours,
  fenetreSignal,
} from "../signaux-fin-prestation";

const DEPUIS = new Date("2026-12-10T08:00:00Z");
const NOW = new Date("2026-12-20T09:00:00Z");
const FIN = new Date("2026-12-15T17:00:00Z");
const DEVIS = { id: "d1", journeeIa: false };
const CLIENT = {
  contactEmail: "paul@societe.fr",
  contactPrenom: "Paul",
  raisonSociale: "Société",
  type: "entreprise",
};
const session = (o: Record<string, unknown> = {}) => ({
  id: "s1",
  statut: "realisee",
  dateFin: FIN,
  devis: null,
  client: CLIENT,
  ...o,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.reglage.mockResolvedValue({ actif: true, depuis: DEPUIS });
  for (const f of [m.sessions, m.missions, m.seances, m.contrats, m.factures, m.invitations])
    f.mockResolvedValue([]);
  m.demander.mockResolvedValue({ statut: "creee", invitationId: "i1" });
});

describe("interrupteur éteint", () => {
  it("rien n'est lu, rien n'est demandé", async () => {
    m.reglage.mockResolvedValue({ actif: false, depuis: null });
    m.sessions.mockResolvedValue([session()]);
    const b = await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(b.etat).toBe("eteint");
    for (const f of [m.sessions, m.missions, m.seances, m.contrats, m.factures, m.invitations])
      expect(f).not.toHaveBeenCalled();
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("allumé sans date « depuis » = éteint", async () => {
    m.reglage.mockResolvedValue({ actif: true, depuis: null });
    expect((await balayerSignauxFinPrestation({ maintenant: NOW })).etat).toBe("eteint");
    expect(m.demander).not.toHaveBeenCalled();
  });
});

describe("signal 1 — session réalisée (y compris clôture automatique)", () => {
  it("session `realisee` sans devis → une demande, clé de la session", async () => {
    m.sessions.mockResolvedValue([session()]);
    const b = await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(b.creees).toBe(1);
    expect(m.demander).toHaveBeenCalledTimes(1);
    expect(m.demander.mock.calls[0]![0]).toMatchObject({
      entiteType: "TrainingSession",
      entiteId: "s1",
      signal: "session_realisee",
      dateSignal: FIN,
      email: "paul@societe.fr",
      creePar: "automatique",
    });
  });
  it("une session inter-entreprises ou sans client n'est jamais lue", async () => {
    await balayerSignauxFinPrestation({ maintenant: NOW });
    const where = m.sessions.mock.calls[0]![0].where;
    expect(where.interEntreprises).toBe(false);
    expect(where.clientId).toEqual({ not: null });
  });
});

describe("signal 3 — date de fin prévue dépassée", () => {
  it("jamais une session annulée ni reportée, ni remplacée par un report", async () => {
    await balayerSignauxFinPrestation({ maintenant: NOW });
    const where = m.sessions.mock.calls[0]![0].where;
    expect(where.statut.in).toEqual(expect.arrayContaining(["realisee", "planifiee", "en_cours"]));
    expect(where.statut.in).not.toContain("annulee");
    expect(where.statut.in).not.toContain("reportee");
    expect(where.sessionRemplacement).toEqual({ none: {} });
  });
  it("session encore planifiée dont la fin est passée → signal « fin_prevue_depassee »", async () => {
    m.sessions.mockResolvedValue([session({ statut: "planifiee" })]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander.mock.calls[0]![0].signal).toBe("fin_prevue_depassee");
  });
  it("un devis à plusieurs sessions n'est pas sollicité tant qu'une autre est à venir", async () => {
    const futur = { id: "s2", statut: "planifiee", dateFin: new Date("2026-12-30T17:00:00Z") };
    m.sessions.mockResolvedValue([
      session({
        devis: { ...DEVIS, sessions: [{ id: "s1", statut: "realisee", dateFin: FIN }, futur] },
      }),
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
    expect(devisEncoreEnCours([futur], "s1", NOW)).toBe(true);
    expect(devisEncoreEnCours([{ ...futur, statut: "annulee" }], "s1", NOW)).toBe(false);
  });
});

describe("dédoublonnage devis ↔ session : UNE demande par prestation", () => {
  it("session rattachée à un devis → clé du DEVIS (la même que le signal « livré »)", () => {
    expect(cleDePrestation("TrainingSession", "s1", "d1")).toEqual({
      entiteType: "Devis",
      entiteId: "d1",
    });
    expect(cleDePrestation("TrainingSession", "s1", null)).toEqual({
      entiteType: "TrainingSession",
      entiteId: "s1",
    });
  });
  it("devis déjà livré (invitation existante) → la session ne crée rien", async () => {
    m.sessions.mockResolvedValue([session({ devis: { ...DEVIS, sessions: [] } })]);
    m.invitations.mockResolvedValue([{ entiteType: "Devis", entiteId: "d1" }]);
    const b = await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
    expect(b.dejaDemandees).toBe(1);
  });
  it("deux sessions du même devis → une seule demande", async () => {
    const d = { ...DEVIS, sessions: [] };
    m.sessions.mockResolvedValue([
      session({ id: "s1", devis: d }),
      session({ id: "s2", devis: d }),
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).toHaveBeenCalledTimes(1);
    expect(m.demander.mock.calls[0]![0]).toMatchObject({ entiteType: "Devis", entiteId: "d1" });
  });
});

describe("AUCUNE rétroactivité", () => {
  it("la requête ne remonte jamais avant l'allumage, ni avant 30 jours", async () => {
    await balayerSignauxFinPrestation({ maintenant: NOW });
    const gte = m.sessions.mock.calls[0]![0].where.dateFin.gte as Date;
    expect(gte.getTime()).toBeGreaterThanOrEqual(DEPUIS.getTime());
    const f = fenetreSignal(new Date("2026-01-01T00:00:00Z"), NOW);
    expect(f.debut.getTime()).toBe(NOW.getTime() - 30 * 86_400_000);
  });
  it("même si la base rend une prestation antérieure à l'allumage, elle n'est PAS demandée", async () => {
    m.sessions.mockResolvedValue([session({ dateFin: new Date("2026-12-09T17:00:00Z") })]);
    m.factures.mockResolvedValue([
      {
        id: "f0",
        paidAt: new Date("2026-12-01T10:00:00Z"),
        devisId: null,
        client: CLIENT,
        devis: null,
      },
    ]);
    const b = await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
    expect(b.ecartees).toBe(2);
  });
});

describe("signal 4 — facture finale entièrement payée (lecture seule)", () => {
  const facture = (devis: unknown) => ({
    id: "f1",
    paidAt: FIN,
    devisId: "d1",
    client: CLIENT,
    devis,
  });
  const devisNu = {
    ...DEVIS,
    sessions: [],
    auditMissions: [],
    coachingSessions: [],
    facturesFormation: [],
  };
  it("prestation sans aucune date, facture soldée → une demande, signal facture_payee", async () => {
    m.factures.mockResolvedValue([facture(devisNu)]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander.mock.calls[0]![0]).toMatchObject({
      entiteType: "Devis",
      entiteId: "d1",
      signal: "facture_payee",
      dateSignal: FIN,
    });
  });
  it("jamais un avoir, une facture importée, ni une facture rattachée à une session/mission/contrat", async () => {
    await balayerSignauxFinPrestation({ maintenant: NOW });
    const where = m.factures.mock.calls[0]![0].where;
    expect(where).toMatchObject({
      statut: "payee",
      sessionId: null,
      auditMissionId: null,
      coachingContractId: null,
      avoirDeId: null,
      estImportee: false,
    });
  });
  it("acompte payé mais solde à venir → pas « finale »", async () => {
    m.factures.mockResolvedValue([facture({ ...devisNu, facturesFormation: [{ id: "solde" }] })]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("prestation qui a une date (session) → ses propres signaux la traitent, pas la facture", async () => {
    m.factures.mockResolvedValue([facture({ ...devisNu, sessions: [{ id: "s" }] })]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
});

describe("coaching : une demande par accompagnement", () => {
  const contrat = (o: Record<string, unknown> = {}) => ({
    id: "c1",
    dateSigneeAt: new Date("2026-09-01T00:00:00Z"),
    dureeContratMois: null,
    nbSeancesMax: 3,
    client: CLIENT,
    sessions: [1, 2, 3].map((n) => ({
      statut: "realisee",
      dateSeance: new Date(`2026-12-1${n}T10:00:00Z`),
      dateSeanceFin: null,
      devis: null,
    })),
    ...o,
  });
  it("toutes les séances du contrat réalisées → UNE demande, clé du contrat", async () => {
    m.contrats.mockResolvedValue([contrat()]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).toHaveBeenCalledTimes(1);
    expect(m.demander.mock.calls[0]![0]).toMatchObject({
      entiteType: "CoachingContract",
      entiteId: "c1",
      signal: "session_realisee",
    });
  });
  it("accompagnement inachevé → rien", async () => {
    m.contrats.mockResolvedValue([contrat({ nbSeancesMax: 6 })]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("séance isolée réalisée → une demande, clé de la séance (ou du devis)", async () => {
    m.seances.mockResolvedValue([
      {
        id: "k1",
        statut: "realisee",
        dateSeance: FIN,
        dateSeanceFin: null,
        beneficiaireEmail: null,
        devis: null,
        client: CLIENT,
      },
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander.mock.calls[0]![0]).toMatchObject({
      entiteType: "CoachingSession",
      entiteId: "k1",
    });
    expect(m.seances.mock.calls[0]![0].where.coachingContractId).toBeNull();
  });
});

describe("une panne n'arrête pas le balayage", () => {
  it("lecture en erreur → état « erreur », aucune exception", async () => {
    m.sessions.mockRejectedValue(new Error("boom"));
    const b = await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(b.etat).toBe("erreur");
  });
});
