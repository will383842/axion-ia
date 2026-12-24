// @vitest-environment node

/**
 * Lot L8-5, corrections de relecture — les DÉCISIONS d'indemnité sur une base en
 * mémoire : verrou consultatif (une transaction à la fois par clé), retour en
 * arrière si une transaction lève, et les e-mails qui ne sont pas partis.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;

const M = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const T = "22222222-2222-4222-8222-222222222222";
const S = "33333333-3333-4333-8333-333333333333";

const h = vi.hoisted(() => {
  const base = {
    missions: [] as Record<string, unknown>[],
    lignes: [] as Record<string, unknown>[],
    outbox: [] as Record<string, unknown>[],
    journal: [] as Record<string, unknown>[],
    traces: [] as Record<string, unknown>[],
  };

  function vaut(v: unknown, cond: unknown): boolean {
    if (cond === null || typeof cond !== "object" || cond instanceof Date) return v === cond;
    const c = cond as Record<string, unknown>;
    if ("in" in c) return (c.in as unknown[]).includes(v);
    if ("notIn" in c) return !(c.notIn as unknown[]).includes(v);
    if ("not" in c) return v !== c.not;
    if ("gte" in c) return v instanceof Date && v >= (c.gte as Date);
    return true;
  }
  function filtre(l: Record<string, unknown>, where: Record<string, unknown> = {}): boolean {
    return Object.entries(where).every(([k, c]) => {
      if (k === "OR") return (c as Record<string, unknown>[]).some((w) => filtre(l, w));
      if (k === "NOT") return !(c as Record<string, unknown>[]).some((w) => filtre(l, w));
      return vaut(l[k], c);
    });
  }
  type Q = {
    where?: Record<string, unknown>;
    data?: Record<string, unknown>;
    take?: number;
    orderBy?: Record<string, unknown>;
  };
  const table = (nom: keyof typeof base) => ({
    findMany: vi.fn(async (q: Q = {}) => {
      const r = base[nom].filter((l) => filtre(l, q.where));
      const [cle, sens] = Object.entries(q.orderBy ?? {})[0] ?? [];
      if (cle !== undefined) {
        const t = (l: Record<string, unknown>) => Number(l[cle] ?? 0);
        r.sort((a, b) => (sens === "asc" ? t(a) - t(b) : t(b) - t(a)));
      }
      return structuredClone(q.take === undefined ? r : r.slice(0, q.take));
    }),
    findFirst: vi.fn(async (q: Q = {}) =>
      structuredClone(base[nom].find((l) => filtre(l, q.where)) ?? null),
    ),
    findUnique: vi.fn(async (q: Q = {}) =>
      structuredClone(base[nom].find((l) => filtre(l, q.where)) ?? null),
    ),
    updateMany: vi.fn(async (q: Q = {}) => {
      const r = base[nom].filter((l) => filtre(l, q.where));
      r.forEach((l) => Object.assign(l, q.data));
      return { count: r.length };
    }),
    create: vi.fn(async (q: Q = {}) => {
      base[nom].push({ ...q.data });
      return q.data;
    }),
  });

  const verrous = new Map<string, Promise<void>>();
  const prisma = {
    missionFormateur: table("missions"),
    trainerFeeLine: table("lignes"),
    emailOutbox: table("outbox"),
    emailLog: table("traces"),
    activityLog: table("journal"),
    formationTransition: { findFirst: vi.fn(async () => null) },
    sessionFormateurRetire: { findFirst: vi.fn(async () => null) },
    async $transaction(f: (tx: unknown) => Promise<unknown>): Promise<unknown> {
      const pris: (() => void)[] = [];
      let avant: typeof base | null = null;
      const tx = {
        ...prisma,
        $executeRawUnsafe: async (sql: string) => {
          while (verrous.has(sql)) await verrous.get(sql);
          let lacher!: () => void;
          verrous.set(
            sql,
            new Promise<void>((ok) => {
              lacher = () => {
                verrous.delete(sql);
                ok();
              };
            }),
          );
          pris.push(lacher);
          avant ??= structuredClone(base);
        },
      };
      try {
        return await f(tx);
      } catch (e) {
        if (avant !== null) Object.assign(base, avant);
        throw e;
      } finally {
        pris.forEach((l) => l());
      }
    },
  };
  return { base, prisma, envoyer: vi.fn(), ecrire: vi.fn() };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("../../envois", () => ({ envoyer: h.envoyer }));
vi.mock("../corrections-mission", () => ({ ecrireIndemniteAnnulation: h.ecrire }));
vi.mock("../../moteur-mission", () => ({
  MOTIF_FERMEE_LETTRE_SIGNEE: "SIGNEE",
  MOTIF_INDEMNITE_A_DECIDER: "A_DECIDER",
  MOTIF_AUCUNE_INDEMNITE: "AUCUNE",
  MOTIF_INDEMNITE_A_LA_MAIN: "A_LA_MAIN",
  MOTIF_FERMETURE: {
    changement_formateur: "remplacé",
    session_annulee: "annulée",
    session_reportee: "reportée",
  },
  causeFermeture: (f: { sessionStatut: string }) =>
    f.sessionStatut === "annulee" ? "session_annulee" : null,
}));

import { declarerAucuneIndemnite } from "../aucune-indemnite";
import { lireEmailsARemettre, remettreEmailIndemnite } from "../emails-indemnite";
import { declarerIndemniteALaMain } from "../indemnite-a-la-main";
import { ecrireIndemniteDecidee, lireMissionsAIndemniser } from "../indemnite-annulation-base";

const MAINTENANT = new Date("2026-11-15T09:00:00Z");

function mission(o: Ligne = {}): Ligne {
  return {
    id: M,
    trainerId: T,
    sessionId: S,
    statut: "acceptee",
    lettreMissionId: null,
    lettreMission: null,
    reponduAt: new Date("2026-11-01T08:00:00Z"),
    accordHorsOutilAt: null,
    tarifHtCents: 60_000,
    regimeTvaFige: "assujetti_20",
    lettreBlocageMotif: "A_DECIDER",
    lettreBlocageNotifieAt: new Date("2026-11-14T09:00:00Z"),
    trainer: { email: "marie@example.test", prenom: "Marie", nom: "Dupont" },
    session: {
      numero: "S-1",
      titreSession: "IA",
      statut: "annulee",
      formateurPrincipalId: T,
      dateDebut: new Date("2026-11-16T00:00:00Z"),
      sessionFormateurs: [{ trainerId: T }],
      emargementContresignatures: [],
      jours: [
        {
          date: new Date("2026-11-16T00:00:00Z"),
          heureDebut: "09:00",
          heureFin: "17:00",
          trainerId: null,
        },
      ],
    },
    ...o,
  };
}
const garee = (statut = "a_valider"): Ligne => ({
  id: "o-1",
  jobId: `formateur-formation-annulee-${M}`,
  template: "formateur-formation-annulee",
  statut,
  payload: { prenom: "Marie", etape: 5, valeurs: { intitulé: "IA" } },
});
const marqueur = () => h.base.missions[0]!.lettreBlocageMotif;
const aucune = () => declarerAucuneIndemnite({ missionId: M, motif: "Force majeure", auteurId: T });
const ecrire = () =>
  ecrireIndemniteDecidee({
    missionId: M,
    annuleeA: new Date("2026-11-14T08:00:00Z"),
    parAxion: true,
  });
const aLaMain = (o: Partial<{ montantCents: number; reference: string }> = {}) =>
  declarerIndemniteALaMain({
    missionId: M,
    montantCents: 35_000,
    reference: "Virement 42",
    auteurId: T,
    ...o,
  });

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(h.base, {
    missions: [mission()],
    lignes: [],
    outbox: [garee()],
    journal: [],
    traces: [],
  });
  // Comme le vrai envoi : une trace au journal, sous la clé d'envoi.
  h.envoyer.mockImplementation(async (e: { jobId: string }) => {
    h.base.traces.push({ jobId: e.jobId, status: "pending" });
    return "envoye";
  });
  h.ecrire.mockImplementation(async () => {
    h.base.lignes.push({
      trainerId: T,
      sessionId: S,
      objet: "indemnite_annulation",
      statut: "due",
    });
    return "ecrite";
  });
});

describe("deux décisions simultanées : une seule passe", () => {
  it("« aucune » et « écrire » à la même seconde : jamais les deux", async () => {
    const [a, e] = await Promise.all([aucune(), ecrire()]);
    const faites = [a.issue === "faite", e.issue === "ecrite"].filter(Boolean);
    expect(faites).toHaveLength(1);
    if (e.issue === "ecrite") {
      expect(a.issue).toBe("deja_ecrite");
      expect(marqueur()).toBe("A_DECIDER");
      expect(h.base.outbox[0]!.statut).toBe("a_valider");
    } else {
      expect(e.issue).toBe("refusee");
      expect(h.base.lignes).toHaveLength(0);
    }
  });

  it("dans l'autre ordre aussi", async () => {
    const [e, a] = await Promise.all([ecrire(), aucune()]);
    expect([a.issue === "faite", e.issue === "ecrite"].filter(Boolean)).toHaveLength(1);
  });

  it("deux « aucune » : une seule variante envoyée, un seul journal", async () => {
    await Promise.all([aucune(), aucune()]);
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    expect(h.base.journal).toHaveLength(1);
  });
});

describe("aucune indemnité due", () => {
  it("refus, motif au journal et marqueur dans la même transaction", async () => {
    h.prisma.activityLog.create.mockRejectedValueOnce(new Error("journal"));
    await expect(aucune()).rejects.toThrow("journal");
    expect(marqueur()).toBe("A_DECIDER");
    expect(h.base.outbox[0]!.statut).toBe("a_valider");
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("envoie la variante sans promesse (étape 3)", async () => {
    expect(await aucune()).toEqual({ issue: "faite", envoi: "envoye" });
    expect(h.base.outbox[0]).toMatchObject({
      statut: "refuse",
      refuseMotif: "Aucune indemnité due : Force majeure",
    });
    expect(h.envoyer.mock.calls[0]![0]).toMatchObject({
      jobId: `formateur-formation-annulee-${M}-sans-indemnite`,
      payload: { etape: 3 },
    });
  });

  it("panne d'envoi : le second clic renvoie, le troisième ne renvoie pas", async () => {
    h.envoyer.mockResolvedValueOnce("indisponible");
    expect(await aucune()).toEqual({ issue: "faite", envoi: "indisponible" });
    expect(await lireEmailsARemettre(MAINTENANT)).toMatchObject([{ sorte: "sans-indemnite" }]);
    expect(await aucune()).toEqual({ issue: "faite", envoi: "envoye" });
    expect(await aucune()).toEqual({ issue: "faite", envoi: "aucun" });
    expect(h.envoyer).toHaveBeenCalledTimes(2);
  });

  it("promesse déjà approuvée : rien ne bouge", async () => {
    h.base.outbox = [garee("approuve")];
    expect((await aucune()).issue).toBe("promesse_partie");
    expect(marqueur()).toBe("A_DECIDER");
  });
});

describe("indemnité traitée à la main", () => {
  it("montant et référence au journal, marqueur propre, AUCUNE ligne payable", async () => {
    expect(await aLaMain()).toBe("faite");
    expect(marqueur()).toBe("A_LA_MAIN");
    expect(h.base.lignes).toHaveLength(0);
    expect(h.prisma.trainerFeeLine.create).not.toHaveBeenCalled();
    expect(h.ecrire).not.toHaveBeenCalled();
    expect(h.base.journal[0]).toMatchObject({
      action: "qualiopi.mission.indemnite_traitee_a_la_main",
    });
    expect(JSON.stringify(h.base.journal[0])).toContain("Virement 42");
    expect(JSON.stringify(h.base.journal[0])).toContain('"montantTtcCents":35000');
    expect(await lireMissionsAIndemniser()).toHaveLength(0);
  });

  it("sans montant ou sans référence : refusée", async () => {
    expect(await aLaMain({ montantCents: 0 })).toBe("refusee");
    expect(await aLaMain({ reference: "  " })).toBe("refusee");
    expect(marqueur()).toBe("A_DECIDER");
  });

  it("journal en panne : rien n'est marqué", async () => {
    h.prisma.activityLog.create.mockRejectedValueOnce(new Error("journal"));
    await expect(aLaMain()).rejects.toThrow("journal");
    expect(marqueur()).toBe("A_DECIDER");
  });

  it("tarif non figé : acceptée ; ligne déjà écrite : refusée", async () => {
    h.base.missions = [mission({ tarifHtCents: null })];
    expect(await aLaMain()).toBe("faite");
    h.base.missions = [mission()];
    await h.ecrire();
    expect(await aLaMain()).toBe("deja_ecrite");
  });
});

describe("e-mail de promesse non retenu", () => {
  beforeEach(() => {
    h.base.outbox = [];
  });

  it("se remet dans la file à valider (étape 5), une seule fois", async () => {
    expect(await lireEmailsARemettre(MAINTENANT)).toMatchObject([
      { missionId: M, sorte: "promesse" },
    ]);
    expect((await remettreEmailIndemnite(M)).envoi).toBe("envoye");
    expect(h.envoyer.mock.calls[0]![0]).toMatchObject({
      gabarit: "formateur-formation-annulee",
      jobId: `formateur-formation-annulee-${M}`,
      exigerValidation: true,
      payload: { etape: 5 },
    });
    expect((await remettreEmailIndemnite(M)).envoi).toBe("rien");
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });

  it("deux clics à la même seconde : un seul envoi", async () => {
    await Promise.all([remettreEmailIndemnite(M), remettreEmailIndemnite(M)]);
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });

  it("lettre annulée par le moteur : étape 4 ; annulée à la main ou report : aucun e-mail", async () => {
    const lettre = (annuleeMotif: string) =>
      mission({ lettreMissionId: "l", lettreMission: { annuleeAt: MAINTENANT, annuleeMotif } });
    h.base.missions = [lettre("annulée")];
    await remettreEmailIndemnite(M);
    expect(h.envoyer.mock.calls[0]![0].payload.etape).toBe(4);
    for (const motif of ["reportée", "erreur de saisie"]) {
      h.base.missions = [lettre(motif)];
      h.base.traces = [];
      expect(await lireEmailsARemettre(MAINTENANT)).toHaveLength(0);
    }
  });
});

describe("liste des missions à décider", () => {
  it("les décidées sont écartées AVANT le plafond de 50", async () => {
    h.base.missions = [
      ...Array.from({ length: 50 }, (_, i) => mission({ id: `m-${i}`, sessionId: `s-${i}` })),
      mission(),
    ];
    h.base.lignes = Array.from({ length: 50 }, (_, i) => ({
      trainerId: T,
      sessionId: `s-${i}`,
      objet: "indemnite_annulation",
      statut: "due",
    }));
    expect((await lireMissionsAIndemniser()).map((m) => m.missionId)).toEqual([M]);
  });

  it("base en panne : erreur, jamais une liste vide", async () => {
    h.prisma.missionFormateur.findMany.mockRejectedValueOnce(new Error("base"));
    await expect(lireMissionsAIndemniser()).rejects.toThrow("base");
  });
});

describe("relecture 2 — deux décisions l'une après l'autre", () => {
  it("écrire puis « aucune » : déjà écrite, rien ne bouge", async () => {
    expect((await ecrire()).issue).toBe("ecrite");
    expect((await aucune()).issue).toBe("deja_ecrite");
    expect(marqueur()).toBe("A_DECIDER");
    expect(h.base.outbox[0]!.statut).toBe("a_valider");
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("« aucune » puis à la main : refusée, un seul journal", async () => {
    await aucune();
    expect(await aLaMain()).toBe("refusee");
    expect(marqueur()).toBe("AUCUNE");
    expect(h.base.journal).toHaveLength(1);
  });

  it("à la main puis écrire : refusée, aucune ligne", async () => {
    expect(await aLaMain()).toBe("faite");
    expect((await ecrire()).issue).toBe("refusee");
    expect(h.base.lignes).toHaveLength(0);
  });
});

describe("relecture 2 — variante retenue au départ", () => {
  const cles = () => h.envoyer.mock.calls.map((c) => (c[0] as { jobId: string }).jobId);
  const retenir = () => (h.base.traces.at(-1)!.status = "cancelled");

  it("repart sous une clé suffixée, une seule fois à chaque retenue", async () => {
    await aucune();
    retenir();
    expect(await lireEmailsARemettre(MAINTENANT)).toMatchObject([{ sorte: "sans-indemnite" }]);
    expect((await remettreEmailIndemnite(M)).envoi).toBe("envoye");
    expect((await remettreEmailIndemnite(M)).envoi).toBe("rien");
    retenir();
    await remettreEmailIndemnite(M);
    const cle = `formateur-formation-annulee-${M}-sans-indemnite`;
    expect(cles()).toEqual([cle, `${cle}-2`, `${cle}-3`]);
  });
});

describe("relecture 2 — au-delà de 50, les plus anciennes restent", () => {
  it("la mission à l'échéance la plus proche est dans la liste", async () => {
    h.base.missions = [
      ...Array.from({ length: 50 }, (_, i) => mission({ id: `m-${i}`, sessionId: `s-${i}` })),
      mission({ lettreBlocageNotifieAt: new Date("2026-11-01T09:00:00Z") }),
    ];
    expect((await lireMissionsAIndemniser()).map((m) => m.missionId)).toContain(M);
  });
});
