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
  devisFindMany: vi.fn(),
  ecarter: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainingSession: { findMany: m.sessions },
    auditMission: { findMany: m.missions },
    coachingSession: { findMany: m.seances },
    coachingContract: { findMany: m.contrats },
    factureFormation: { findMany: m.factures },
    reviewInvitation: { findMany: m.invitations },
    devis: { findMany: m.devisFindMany },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  isDecryptedEmailUsable: (v: string | null) => !!v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
}));
vi.mock("../demandes-reglages", () => ({ lireReglageDemandes: m.reglage }));
vi.mock("../invitations-clients", () => ({
  demanderAvisClient: m.demander,
  ecarterParCle: m.ecarter,
}));

import {
  balayerSignauxFinPrestation,
  cleDePrestation,
  devisEncoreEnCours,
  ecarterPrestationSansDevis,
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
        avoirs: [],
        devis: null,
      },
    ]);
    const b = await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
    expect(b.ecartees).toBe(2);
  });
});

describe("signal 4 — facture finale entièrement payée (lecture seule)", () => {
  const LIGNES = [{ designation: "Prestation", quantite: 1, prixUnitaireHtCents: 100_000 }];
  const payee = (id: string, montantHtCents: number) => ({
    id,
    statut: "payee",
    montantHtCents,
    avoirDeId: null,
  });
  const facture = (devis: unknown, o: Record<string, unknown> = {}) => ({
    id: "f1",
    paidAt: FIN,
    devisId: "d1",
    client: CLIENT,
    avoirs: [],
    devis,
    ...o,
  });
  const devisNu = {
    ...DEVIS,
    lignes: LIGNES,
    sessions: [],
    auditMissions: [],
    coachingSessions: [],
    facturesFormation: [payee("f1", 100_000)],
  };
  it("prestation sans aucune date, devis entièrement facturé et payé → une demande, signal facture_payee", async () => {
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
  it("BLOQUANT 1 — la requête exclut toute facture qui a un avoir non annulé", async () => {
    await balayerSignauxFinPrestation({ maintenant: NOW });
    const where = m.factures.mock.calls[0]![0].where;
    expect(where.avoirs).toEqual({ none: { statut: { not: "annulee" } } });
  });
  it("BLOQUANT 1 — même si la base rend une facture portant un avoir, aucune demande", async () => {
    m.factures.mockResolvedValue([facture(null, { devisId: null, avoirs: [{ id: "av1" }] })]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
  // Fidèle à la base : l'avoir n'a PAS de devisId, il est rattaché par avoirDeId → il n'est jamais
  // dans devis.facturesFormation ; seule la relation `avoirs` de la facture d'origine le révèle.
  const avoirVivant = [{ id: "av1" }];
  it("BLOQUANT 1 — avoir (avoirDeId, sans devisId) sur le SOLDE, acompte intact → aucune demande", async () => {
    m.factures.mockResolvedValue([
      facture({
        ...devisNu,
        facturesFormation: [
          { ...payee("f1", 30_000), avoirs: [] },
          { ...payee("solde", 70_000), avoirs: avoirVivant },
        ],
      }),
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("BLOQUANT 1 — la lecture sélectionne les avoirs non annulés de chaque facture du devis", async () => {
    await balayerSignauxFinPrestation({ maintenant: NOW });
    const sel = m.factures.mock.calls[0]![0].select.devis.select.facturesFormation.select;
    expect(sel.avoirs.where).toEqual({ statut: { not: "annulee" } });
  });
  it("BLOQUANT 2 — acompte seul payé, aucune facture de solde → rien", async () => {
    m.factures.mockResolvedValue([
      facture({ ...devisNu, facturesFormation: [payee("f1", 30_000)] }),
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("acompte payé mais solde facturé non payé → pas « finale »", async () => {
    const solde = { id: "solde", statut: "emise", montantHtCents: 70_000, avoirDeId: null };
    m.factures.mockResolvedValue([
      facture({ ...devisNu, facturesFormation: [payee("f1", 30_000), solde] }),
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("acompte + solde tous deux payés (devis entièrement facturé) → une demande", async () => {
    m.factures.mockResolvedValue([
      facture({ ...devisNu, facturesFormation: [payee("f0", 30_000), payee("f1", 70_000)] }),
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).toHaveBeenCalledTimes(1);
  });
  it("un doute sur le total du devis (lignes illisibles) → rien", async () => {
    m.factures.mockResolvedValue([facture({ ...devisNu, lignes: "n'importe quoi" })]);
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

describe("coaching hors contrat rattaché à un devis (M04)", () => {
  const ligne = (id: string, statut: string, jour: string) => ({
    id,
    statut,
    dateSeance: new Date(`2026-12-${jour}T10:00:00Z`),
    dateSeanceFin: null,
  });
  const seance = (id: string, statut: string, jour: string, o: Record<string, unknown> = {}) => ({
    ...ligne(id, statut, jour),
    beneficiaireEmail: null,
    client: CLIENT,
    ...o,
  });
  const devisCoaching = (autres: unknown[]) => ({ ...DEVIS, coachingSessions: autres });
  it("BLOQUANT 3 — première séance réalisée, une autre encore à venir : aucune demande", async () => {
    const devis = devisCoaching([ligne("k1", "realisee", "12"), ligne("k2", "planifiee", "28")]);
    m.seances.mockResolvedValue([seance("k1", "realisee", "12", { devis })]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("dernière séance réalisée (aucune à venir) → UNE demande, clé du devis", async () => {
    const devis = devisCoaching([ligne("k1", "realisee", "12"), ligne("k2", "realisee", "14")]);
    m.seances.mockResolvedValue([
      seance("k2", "realisee", "14", { devis }),
      seance("k1", "realisee", "12", { devis }),
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).toHaveBeenCalledTimes(1);
    expect(m.demander.mock.calls[0]![0]).toMatchObject({ entiteType: "Devis", entiteId: "d1" });
  });
  it("la séance à venir s'évalue sur sa fin (dateSeanceFin), pas sur son début", async () => {
    const devis = devisCoaching([
      ligne("k1", "realisee", "12"),
      {
        id: "k2",
        statut: "planifiee",
        dateSeance: new Date("2026-12-20T08:00:00Z"),
        dateSeanceFin: new Date("2026-12-20T11:00:00Z"),
      },
    ]);
    m.seances.mockResolvedValue([seance("k1", "realisee", "12", { devis })]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("destinataire (M04) : le bénéficiaire d'abord, le contact du devis à défaut", async () => {
    m.seances.mockResolvedValue([
      seance("k1", "realisee", "12", { devis: null, beneficiaireEmail: "benef@coaching.fr" }),
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander.mock.calls[0]![0].email).toBe("benef@coaching.fr");
    m.demander.mockClear();
    m.seances.mockResolvedValue([seance("k1", "realisee", "12", { devis: null })]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander.mock.calls[0]![0].email).toBe("paul@societe.fr");
  });
});

describe("contrat de coaching : la fenêtre de 30 jours tient aussi sur la branche « nombre de séances »", () => {
  it("toutes les séances réalisées mais la dernière date de plus de 30 jours → rien", async () => {
    m.contrats.mockResolvedValue([
      {
        id: "c1",
        dateSigneeAt: new Date("2026-06-01T00:00:00Z"),
        dureeContratMois: null,
        nbSeancesMax: 2,
        client: CLIENT,
        sessions: [1, 2].map((n) => ({
          statut: "realisee",
          dateSeance: new Date(`2026-10-0${n}T10:00:00Z`),
          dateSeanceFin: null,
          devis: null,
        })),
      },
    ]);
    m.reglage.mockResolvedValue({ actif: true, depuis: new Date("2026-01-01T00:00:00Z") });
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
});

describe("la liste « sans demande » est bornée", () => {
  it("la seconde boucle respecte `limite`", async () => {
    const { listerPrestationsSansDemande } = await import("../sans-demande");
    m.devisFindMany.mockResolvedValue([]);
    m.sessions.mockResolvedValue(
      [1, 2, 3, 4, 5].map((n) =>
        session({ id: `s${n}`, dateFin: new Date(Date.now() - n * 3_600_000) }),
      ),
    );
    const lignes = await listerPrestationsSansDemande(2);
    expect(lignes).toHaveLength(2);
  });
});

describe("« Ne pas solliciter » pour une prestation sans devis (C10, remise contre témoignage)", () => {
  it("écarte la prestation par sa clé, avec l'adresse connue, avant toute création automatique", async () => {
    m.ecarter.mockResolvedValue("ecartee");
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
    const r = await ecarterPrestationSansDevis(
      "CoachingSession",
      "k1",
      "remise_temoignage",
      "u1",
      NOW,
    );
    expect(r).toBe("ecartee");
    expect(m.ecarter).toHaveBeenCalledWith(
      expect.objectContaining({
        entiteType: "CoachingSession",
        entiteId: "k1",
        email: "paul@societe.fr",
        motif: "remise_temoignage",
      }),
    );
    expect(m.demander).not.toHaveBeenCalled();
  });
  it("prestation inconnue → rien n'est écrit", async () => {
    const r = await ecarterPrestationSansDevis("TrainingSession", "zzz", "autre", "u1", NOW);
    expect(r).toBe("introuvable");
    expect(m.ecarter).not.toHaveBeenCalled();
  });
});

describe("une panne n'arrête pas le balayage", () => {
  it("lecture en erreur → état « erreur », aucune exception", async () => {
    m.sessions.mockRejectedValue(new Error("boom"));
    const b = await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(b.etat).toBe("erreur");
  });
});

describe("client remboursé : aucun chemin ne sollicite", () => {
  const rembourse = {
    ...DEVIS,
    sessions: [],
    auditMissions: [],
    coachingSessions: [],
    facturesFormation: [{ avoirs: [{ id: "av1" }] }],
  };
  it("session, mission et séance dont le devis porte un avoir → rien", async () => {
    m.sessions.mockResolvedValue([session({ devis: rembourse })]);
    m.missions.mockResolvedValue([
      { id: "m1", statut: "realisee", dateFin: FIN, devis: rembourse, client: CLIENT },
    ]);
    m.seances.mockResolvedValue([
      {
        id: "c1",
        statut: "realisee",
        dateSeance: FIN,
        dateSeanceFin: null,
        beneficiaireEmail: null,
        devis: rembourse,
        client: CLIENT,
      },
    ]);
    await balayerSignauxFinPrestation({ maintenant: NOW });
    expect(m.demander).not.toHaveBeenCalled();
  });
});
