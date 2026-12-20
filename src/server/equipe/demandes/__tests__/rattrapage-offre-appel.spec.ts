/**
 * @vitest-environment node
 * Rattrapage de la proposition d'appel (A1) : échec puis reprise, heure limite passée, opposition.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  emettre: vi.fn(),
  maj: vi.fn(),
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes", appelReception: "equipe.appel_reception" },
  interrupteurEquipeActif: async () => true,
  lireValeur: (v: { actif?: boolean }) => ({ actif: v.actif === true }),
}));
vi.mock("@/server/equipe/demandes/emetteurs-appel", () => ({
  emettreCoordonnees: vi.fn(),
  emettreDelaiFini: vi.fn(),
  enfilerMessageClient: vi.fn(),
  emettreOffre: (...a: unknown[]) => etat.emettre(...a),
  jobIdClientEssai: (id: string) => `c-${id}`,
  jobIdCoordonnees: (id: string) => `co-${id}`,
  jobIdDelaiFini: (id: string) => `df-${id}`,
  jobIdOffre: (id: string) => `demande-appel-offre-${id}`,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMemberDemande: { updateMany: (a: unknown) => etat.maj(a) } },
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({ alerterUrgent: vi.fn() }));

import { passerRattrapageEmailsAppel } from "../rattrapage-emails-appel";

const MIN = 60_000;
const T0 = new Date("2026-12-08T10:00:00Z");

function monde(gardeJusquAt: Date, informe = "non_envoye_erreur") {
  const evenements: { action: string; createdAt: Date; details: unknown }[] = [];
  const journal = new Set<string>();
  const ligne = {
    id: "d1",
    memberId: "m1",
    siren: null,
    submissionId: "s1",
    regime: "appel_v4",
    apporteurId: "a1",
    appelEtat: null,
    appelJusquAt: null,
    appelContactId: null,
    appelPrisAt: null,
    gardeJusquAt,
    repriseAt: null,
    affectation: null,
    c2DemandeAt: null,
    creeAt: new Date(T0.getTime() - 20 * MIN),
    informe,
  };
  vi.setSystemTime(T0);
  let horloge = T0;
  const lecture = {
    // Les deux interrupteurs de la réception sont allumés (règle `emissionAppelPermise`).
    siteSetting: {
      findUnique: async () => ({ value: { actif: true, depuis: "2026-12-01T00:00:00.000Z" } }),
    },
    emailLog: {
      findMany: async () => [...journal].map((jobId) => ({ jobId, status: "queued", error: null })),
    },
    emailOutbox: { findFirst: async () => null, findMany: async () => [] },
    teamMemberEvent: {
      findFirst: async ({ where }: { where: { action: string } }) =>
        evenements.filter((e) => e.action === where.action).at(-1) ?? null,
      count: async ({ where }: { where: { action: string } }) =>
        evenements.filter((e) => e.action === where.action).length,
      create: async ({ data }: { data: { action: string; details: unknown } }) => {
        evenements.push({ action: data.action, details: data.details, createdAt: horloge });
        return {};
      },
    },
    apporteurAffectationForcee: { findFirst: async () => null },
    teamMemberDemande: {
      findUnique: async () => ligne,
      findMany: async ({ cursor }: { cursor?: unknown }) =>
        ligne.informe === "non_envoye_opposition" || cursor ? [] : [{ id: "d1", siren: null }],
    },
  };
  const db = {
    ...lecture,
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({ ...lecture, $executeRaw: async () => 1 }),
  };
  return {
    db: db as never,
    evenements,
    journal,
    ligne,
    avancer: (min: number) => {
      horloge = new Date(horloge.getTime() + min * MIN);
      vi.setSystemTime(horloge);
    },
    maintenant: () => horloge,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  etat.emettre.mockReset();
  etat.maj.mockReset();
});

describe("rattrapage de la proposition d'appel", () => {
  it("échec puis reprise → un seul courrier ; un passage de plus ne renvoie rien", async () => {
    const m = monde(new Date(T0.getTime() + 3 * 3_600_000));
    const alerter = vi.fn();
    etat.emettre.mockRejectedValueOnce(new Error("file indisponible"));
    const p1 = await passerRattrapageEmailsAppel(m.maintenant(), m.db, { alerter });
    expect(p1.rattrapes).toBe(1);
    expect(p1.echecs).toHaveLength(1);

    m.avancer(11);
    etat.emettre.mockImplementationOnce(async () => {
      m.journal.add("demande-appel-offre-d1");
      return "mis-en-file";
    });
    const p2 = await passerRattrapageEmailsAppel(m.maintenant(), m.db, { alerter });
    expect(p2.rattrapes).toBe(1);
    expect(etat.emettre).toHaveBeenCalledTimes(2);
    expect(etat.maj).toHaveBeenCalledWith({
      where: { id: "d1", transmiseAt: null },
      data: { transmiseAt: m.maintenant() },
    });

    m.avancer(11);
    const p3 = await passerRattrapageEmailsAppel(m.maintenant(), m.db, { alerter });
    expect(p3.rattrapes).toBe(0);
    expect(etat.emettre).toHaveBeenCalledTimes(2);
    expect(alerter).not.toHaveBeenCalled();
  });

  it("heure limite passée → aucun courrier, une seule alerte, sans donnée personnelle", async () => {
    const m = monde(new Date(T0.getTime() - MIN));
    const alerter = vi.fn(async () => "envoye" as const);
    const p1 = await passerRattrapageEmailsAppel(m.maintenant(), m.db, { alerter });
    expect(p1.alertes).toBe(1);
    expect(p1.rattrapes).toBe(0);
    expect(etat.emettre).not.toHaveBeenCalled();
    expect(alerter).toHaveBeenCalledTimes(1);
    const arg = (alerter.mock.calls[0] as unknown[])[0] as { cle: string; texte: string };
    expect(arg.cle).toBe("offre-non-partie:d1");
    expect(arg.texte).not.toMatch(/@|\+33|\d{9}/);

    m.avancer(11);
    const p2 = await passerRattrapageEmailsAppel(m.maintenant(), m.db, { alerter });
    expect(p2.alertes).toBe(0);
    expect(alerter).toHaveBeenCalledTimes(1);
  });

  it("alerte non partie → pas de trace, le passage suivant recommence", async () => {
    const m = monde(new Date(T0.getTime() - MIN));
    const alerter = vi.fn(async () => "echec" as const);
    await passerRattrapageEmailsAppel(m.maintenant(), m.db, { alerter });
    await passerRattrapageEmailsAppel(m.maintenant(), m.db, { alerter });
    expect(alerter).toHaveBeenCalledTimes(2);
    expect(m.evenements).toHaveLength(0);
  });

  it("opposition : rien ne part, la ligne est close, aucune alerte", async () => {
    const m = monde(new Date(T0.getTime() + 3 * 3_600_000));
    const alerter = vi.fn();
    etat.emettre.mockResolvedValueOnce("retenu");
    await passerRattrapageEmailsAppel(m.maintenant(), m.db, { alerter });
    expect(etat.maj).toHaveBeenCalledWith({
      where: { id: "d1", transmiseAt: null },
      data: { informe: "non_envoye_opposition" },
    });
    m.ligne.informe = "non_envoye_opposition";
    m.avancer(11);
    const p = await passerRattrapageEmailsAppel(m.maintenant(), m.db, { alerter });
    expect(p.rattrapes + p.alertes).toBe(0);
    expect(etat.emettre).toHaveBeenCalledTimes(1);
    expect(alerter).not.toHaveBeenCalled();
  });
});
