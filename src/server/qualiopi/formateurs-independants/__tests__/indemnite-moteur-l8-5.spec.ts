// @vitest-environment node

/**
 * Lot L8-5 (F30/F31) — le moteur des missions et l'indemnité d'annulation
 * (contrat-cadre art. 11) : due à MOINS de 72 heures de la première demi-journée
 * annulée. Due (ou instant inconnu) : l'e-mail est RETENU en corbeille et la
 * mission attend une décision ; sinon le comportement d'avant.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const MISSION = "00000000-0000-4000-8000-000000000021";
const TRAINER = "00000000-0000-4000-8000-000000000011";
const AUTRE = "00000000-0000-4000-8000-000000000012";
const LETTRE = "00000000-0000-4000-8000-000000000031";

const h = vi.hoisted(() => {
  const etat = {
    mission: null as Record<string, unknown> | null,
    /** Instant de la dernière transition de la session, ou `null` (introuvable). */
    transition: null as Date | null,
    retrait: null as Date | null,
  };
  const prisma = {
    setting: {
      findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
        ["formateurs.lettre_auto", "formateurs.lettre_v2"].includes(where.key)
          ? { value: { actif: true } }
          : null,
      ),
    },
    formationTransition: {
      findFirst: vi.fn(async (_q: unknown) =>
        etat.transition === null ? null : { createdAt: etat.transition },
      ),
    },
    sessionFormateurRetire: {
      findFirst: vi.fn(async (_q: unknown) =>
        etat.retrait === null ? null : { retireAt: etat.retrait },
      ),
    },
    missionFormateur: {
      findUnique: vi.fn(async () => structuredClone(etat.mission)),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(etat.mission!, data);
        return { count: 1 };
      }),
      findMany: vi.fn(async (_q: unknown) => [] as unknown[]),
      count: vi.fn(async () => 0),
    },
    emailOutbox: { findFirst: vi.fn(async () => null as unknown) },
    emailLog: { findMany: vi.fn(async () => [] as unknown[]) },
    $executeRawUnsafe: vi.fn(async (_sql: string) => 1),
    documentGenere: {
      findMany: vi.fn(async (_q: unknown) => [] as unknown[]),
      count: vi.fn(async () => 1),
      findUnique: vi.fn(async () => ({ metadata: {} })),
      findFirst: vi.fn(async () => null),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    $transaction: vi.fn(
      async (f: ((tx: unknown) => unknown) | Promise<unknown>[]): Promise<unknown> =>
        Array.isArray(f)
          ? Promise.all(f)
          : f({ ...prisma, $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn() }),
    ),
  };
  return {
    etat,
    prisma,
    envoyer: vi.fn(async (_e: unknown) => "en-validation"),
    telegram: vi.fn(async (_m: unknown) => true),
    journaliser: vi.fn(async () => true),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: h.telegram }));
vi.mock("@/server/journal/journaliser", () => ({ journaliser: h.journaliser }));
vi.mock("@/server/qualiopi/documents/lettre-mission-v2-generation", () => ({
  genererLettreMissionV2: vi.fn(),
  MOTIF_CHANGEMENT_FORMATEUR: "Formateur remplacé sur cette session",
}));
vi.mock("../envois", () => ({ envoyer: h.envoyer }));
vi.mock("../garde-mission-portes", () => ({
  controlerGardeMission: vi.fn(async () => ({ mode: "coupee", refus: [], avertissements: [] })),
}));

import {
  MOTIF_AUCUNE_INDEMNITE,
  MOTIF_FERMEE_LETTRE_DEJA_ANNULEE,
  MOTIF_FERMEE_LETTRE_SIGNEE,
  MOTIF_FERMEE_SANS_LETTRE,
  MOTIF_INDEMNITE_A_DECIDER,
  fermerEcartesAvantLettreManuelle,
  passerMoteurMissions,
  reevaluerMission,
} from "../moteur-mission";

interface Jour {
  date: string;
  heureDebut?: string;
  trainerId?: string | null;
}

/** Une mission dont la session est annulée ; début : 4/11/2026 à 9 h (08:00Z). */
function mission(
  o: {
    lettre?: "aucune" | "non_signee";
    sessionStatut?: string;
    statut?: string;
    affecte?: boolean;
    jours?: Jour[];
    reponduAt?: Date | null;
    accordHorsOutilAt?: Date | null;
    blocage?: string | null;
  } = {},
) {
  const jours = o.jours ?? [{ date: "2026-11-04" }];
  const avecLettre = (o.lettre ?? "aucune") === "non_signee";
  const affecte = o.affecte ?? true;
  return {
    id: MISSION,
    statut: o.statut ?? "acceptee",
    role: "principal",
    trainerId: TRAINER,
    sessionId: "s-1",
    lettreMissionId: avecLettre ? LETTRE : null,
    lettreBlocageMotif: o.blocage ?? null,
    reponduAt: o.reponduAt === undefined ? new Date("2026-10-01T08:00:00Z") : o.reponduAt,
    accordHorsOutilAt: o.accordHorsOutilAt ?? null,
    tarifHtCents: 35_000,
    forfaitDeplacementParJourHtCents: 0,
    regimeTvaFige: "franchise_293b",
    trainer: {
      statut: "sous_traitant",
      organismeSousTraitantId: null,
      regimeTvaHonoraires: "franchise_293b",
      prenom: "Marie",
      nom: "Dupont",
      email: "marie@example.test",
    },
    session: {
      numero: "AXI-SESS-TEST",
      titreSession: "IA pour managers",
      statut: o.sessionStatut ?? "annulee",
      dateDebut: new Date(`${jours[0]!.date}T00:00:00Z`),
      dateFin: new Date(`${jours.at(-1)!.date}T16:00:00Z`),
      formateurPrincipalId: affecte ? TRAINER : AUTRE,
      lieuType: "sur_site",
      lieuAdresse: "12 rue Exemple",
      lieuCodePostal: "69003",
      lieuVille: "Lyon",
      sessionFormateurs: affecte ? [{ trainerId: TRAINER }] : [{ trainerId: AUTRE }],
      emargementContresignatures: [],
      jours: jours.map((j) => ({
        date: new Date(`${j.date}T00:00:00Z`),
        heureDebut: j.heureDebut ?? "09:00",
        heureFin: "17:00",
        trainerId: j.trainerId ?? null,
      })),
    },
    lettreMission: avecLettre ? { annuleeAt: null, metadata: {}, signatures: [] } : null,
  };
}

async function jouer(
  o: Parameters<typeof mission>[0],
  transition: string | null,
  maintenant: string,
) {
  h.etat.mission = mission(o);
  h.etat.transition = transition === null ? null : new Date(transition);
  return reevaluerMission(MISSION, "passage", new Date(maintenant));
}

const envoi = () => h.envoyer.mock.calls[0]?.[0] as Record<string, unknown> | undefined;
const etape = () => (envoi()?.payload as { etape?: number } | undefined)?.etape;
const marqueur = () => h.etat.mission!.lettreBlocageMotif;

/** La demande est retenue en corbeille et la mission attend une décision. */
function retenue(n: 4 | 5) {
  expect(h.envoyer).toHaveBeenCalledTimes(1);
  expect(etape()).toBe(n);
  expect(envoi()!.exigerValidation).toBe(true);
  expect(marqueur()).toBe(MOTIF_INDEMNITE_A_DECIDER);
}

/** Comportement d'avant : envoi automatique, rien à décider. */
function automatique(n: 2 | 3) {
  expect(h.envoyer).toHaveBeenCalledTimes(1);
  expect(etape()).toBe(n);
  expect(envoi()!.exigerValidation).toBeUndefined();
  expect(marqueur()).not.toBe(MOTIF_INDEMNITE_A_DECIDER);
}

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.retrait = null;
  h.etat.transition = null;
});

describe("la borne des 72 heures (instant réel de la transition)", () => {
  // Début 4/11 à 9 h à Paris = 08:00Z ; la limite est le 1/11 à 08:00Z. Le passage a lieu
  // plus tard (à 70 h du début) : seul l'instant RÉEL dit que rien n'est dû.
  const passage = "2026-11-01T10:00:00Z";
  it("72 h pile : rien n'est dû, envoi automatique", async () => {
    await jouer({}, "2026-11-01T08:00:00.000Z", passage);
    automatique(3);
  });
  it("72 h + 1 ms : rien n'est dû", async () => {
    await jouer({}, "2026-11-01T07:59:59.999Z", passage);
    automatique(3);
  });
  it("72 h - 1 ms : retenu, à décider", async () => {
    await jouer({}, "2026-11-01T08:00:00.001Z", passage);
    retenue(5);
  });
  it("lettre non signée : étape 2 si non due, étape 4 si due, lettre annulée dans les deux cas", async () => {
    await jouer({ lettre: "non_signee" }, "2026-11-01T08:00:00.000Z", passage);
    automatique(2);
    expect(h.prisma.documentGenere.updateMany).toHaveBeenCalledTimes(1);
    vi.clearAllMocks();
    await jouer({ lettre: "non_signee" }, "2026-11-01T08:00:00.001Z", passage);
    retenue(4);
    expect(h.prisma.documentGenere.updateMany).toHaveBeenCalledTimes(1);
  });
  it("changement d'heure de mars : début lundi 29/03 9 h, limite vendredi 8 h", async () => {
    const o = { jours: [{ date: "2027-03-29" }] };
    await jouer(o, "2027-03-26T07:00:00.000Z", "2027-03-27T09:00:00Z");
    automatique(3);
    vi.clearAllMocks();
    await jouer(o, "2027-03-26T07:00:00.001Z", "2027-03-27T09:00:00Z");
    retenue(5);
  });
  it("changement d'heure de novembre : début 1/11 9 h, limite 29/10 10 h", async () => {
    const o = { jours: [{ date: "2027-11-01" }] };
    await jouer(o, "2027-10-29T08:00:00.000Z", "2027-10-30T09:00:00Z");
    automatique(3);
    vi.clearAllMocks();
    await jouer(o, "2027-10-29T08:00:00.001Z", "2027-10-30T09:00:00Z");
    retenue(5);
  });
  it("annulée à 86 h, vue à 66 h : rien n'est dû", async () => {
    await jouer({}, "2026-10-31T17:30:00Z", "2026-11-01T14:00:00Z");
    automatique(3);
  });
  it("instant introuvable et moins de 72 h au passage : retenu, l'humain vérifie", async () => {
    await jouer({}, null, "2026-11-01T14:00:00Z");
    retenue(5);
  });
  it("instant introuvable mais encore à plus de 72 h au passage : rien n'est dû", async () => {
    await jouer({}, null, "2026-10-20T09:00:00Z");
    automatique(3);
  });
  it("une transition antérieure à l'acceptation est ignorée", async () => {
    await jouer(
      { reponduAt: new Date("2026-11-01T09:00:00Z") },
      "2026-10-20T09:00:00Z",
      "2026-11-01T14:00:00Z",
    );
    retenue(5);
  });
});

describe("les journées du formateur", () => {
  it("mission commençant l'après-midi : la demi-journée part à 14 h, pas à 9 h", async () => {
    await jouer(
      { jours: [{ date: "2026-11-04", heureDebut: "14:00" }] },
      "2026-11-01T10:00:00Z",
      "2026-11-01T11:00:00Z",
    );
    automatique(3);
  });
  it("co-animation : la journée proche d'un AUTRE formateur ne compte pas", async () => {
    await jouer(
      {
        jours: [
          { date: "2026-11-04", trainerId: AUTRE },
          { date: "2026-11-09", trainerId: TRAINER },
        ],
      },
      "2026-11-01T12:00:00Z",
      "2026-11-01T13:00:00Z",
    );
    automatique(3);
  });
  it("formateur RETIRÉ (plus affecté) : ses journées sans formateur désigné comptent", async () => {
    h.etat.retrait = new Date("2026-11-01T12:00:00Z");
    await jouer(
      { sessionStatut: "planifiee", statut: "retiree", affecte: false },
      null,
      "2026-11-01T13:00:00Z",
    );
    retenue(5);
    expect(envoi()!.gabarit).toBe("formateur-mission-retiree");
  });
});

describe("report, session commencée, accord hors outil", () => {
  it("report à moins de 72 h : à décider, AUCUN e-mail (avec ou sans lettre)", async () => {
    for (const lettre of ["aucune", "non_signee"] as const) {
      vi.clearAllMocks();
      await jouer(
        { lettre, sessionStatut: "reportee" },
        "2026-11-02T10:00:00Z",
        "2026-11-02T11:00:00Z",
      );
      expect(h.envoyer).not.toHaveBeenCalled();
      expect(marqueur()).toBe(MOTIF_INDEMNITE_A_DECIDER);
      expect(h.telegram).toHaveBeenCalled();
      expect(JSON.stringify(h.telegram.mock.calls)).not.toMatch(/Marie|IA pour managers|€/);
    }
  });
  it("report à plus de 72 h : comme avant", async () => {
    await jouer({ sessionStatut: "reportee" }, "2026-10-20T10:00:00Z", "2026-10-20T11:00:00Z");
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(marqueur()).toBe(MOTIF_FERMEE_SANS_LETTRE);
  });
  it("session commencée, annulée à moins de 72 h : à décider, aucun e-mail", async () => {
    await jouer({}, "2026-11-03T10:00:00Z", "2026-11-04T09:30:00Z");
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(marqueur()).toBe(MOTIF_INDEMNITE_A_DECIDER);
  });
  it("session commencée, instant introuvable : à décider", async () => {
    await jouer({}, null, "2026-11-04T09:30:00Z");
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(marqueur()).toBe(MOTIF_INDEMNITE_A_DECIDER);
  });
  it("toutes les demi-journées commencées, instant introuvable : à décider quand même", async () => {
    await jouer({}, null, "2026-11-04T15:00:00Z");
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(marqueur()).toBe(MOTIF_INDEMNITE_A_DECIDER);
  });
  it("accord HORS OUTIL seul, mission retirée : la mission n'est plus ignorée", async () => {
    h.etat.retrait = new Date("2026-11-02T10:00:00Z");
    await jouer(
      {
        sessionStatut: "planifiee",
        statut: "retiree",
        affecte: false,
        reponduAt: null,
        accordHorsOutilAt: new Date("2026-10-01T08:00:00Z"),
      },
      null,
      "2026-11-02T11:00:00Z",
    );
    retenue(5);
  });
});

describe("un seul e-mail, une seule décision", () => {
  it("deux passages : un seul e-mail garé", async () => {
    await jouer({}, "2026-11-02T10:00:00Z", "2026-11-02T11:00:00Z");
    await reevaluerMission(MISSION, "passage", new Date("2026-11-02T12:00:00Z"));
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });
  it("« aucune indemnité » décidée : plus rien, lettre signée comprise", async () => {
    await jouer({ blocage: MOTIF_AUCUNE_INDEMNITE }, null, "2026-11-02T11:00:00Z");
    const m = mission({ lettre: "non_signee", blocage: MOTIF_AUCUNE_INDEMNITE });
    m.lettreMission!.signatures = [{ partie: "formateur" }] as never;
    h.etat.mission = m;
    await reevaluerMission(MISSION, "passage", new Date("2026-11-02T11:00:00Z"));
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.prisma.missionFormateur.updateMany).not.toHaveBeenCalled();
  });
  it("le passage ne relit plus les missions marquées « à décider » ni « aucune indemnité »", async () => {
    await passerMoteurMissions(new Date("2026-11-02T11:00:00Z"));
    const fermees = JSON.stringify(h.prisma.missionFormateur.findMany.mock.calls[1]![0]);
    for (const motif of [
      MOTIF_FERMEE_LETTRE_SIGNEE,
      MOTIF_FERMEE_SANS_LETTRE,
      MOTIF_INDEMNITE_A_DECIDER,
      MOTIF_AUCUNE_INDEMNITE,
    ]) {
      expect(fermees).toContain(JSON.stringify(motif));
    }
  });
});

describe("corrections de relecture — annulation de la lettre et marqueur", () => {
  const passage = "2026-11-01T10:00:00Z";
  const due = "2026-11-01T08:00:00.001Z";

  it("marqueur en échec : la lettre n'est PAS annulée, la mission est reprise au passage suivant", async () => {
    // Ce qui est écrit par le client de la transaction n'est acquis qu'à son succès ;
    // ce qui est écrit par le client global l'est tout de suite, comme en base.
    let lettreAnnulee = false;
    const transaction = h.prisma.$transaction.getMockImplementation()!;
    h.prisma.$transaction.mockImplementation(async (f) => {
      if (Array.isArray(f)) return Promise.all(f);
      let enAttente = false;
      const resultat = await f({
        ...h.prisma,
        $queryRaw: vi.fn(async () => []),
        $executeRaw: vi.fn(),
        documentGenere: {
          ...h.prisma.documentGenere,
          updateMany: async () => {
            enAttente = true;
            return { count: 1 };
          },
        },
      });
      lettreAnnulee ||= enAttente;
      return resultat;
    });
    h.prisma.documentGenere.updateMany.mockImplementation(async () => {
      lettreAnnulee = true;
      return { count: 1 };
    });
    h.prisma.missionFormateur.updateMany.mockRejectedValueOnce(new Error("base"));

    const r = await jouer({ lettre: "non_signee" }, due, passage);
    expect(r.action).toBe("erreur");
    expect(lettreAnnulee).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();

    await reevaluerMission(MISSION, "passage", new Date(passage));
    expect(lettreAnnulee).toBe(true);
    retenue(4);
    h.prisma.$transaction.mockImplementation(transaction);
    h.prisma.documentGenere.updateMany.mockImplementation(async () => ({ count: 1 }));
  });

  it("lettre déjà annulée ou signée entre-temps (count 0) : aucun marqueur", async () => {
    h.prisma.documentGenere.updateMany.mockResolvedValueOnce({ count: 0 });
    await jouer({ lettre: "non_signee" }, due, passage);
    expect(marqueur()).toBeNull();
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("corrections de relecture — l'e-mail qui n'est pas retenu se dit", () => {
  const alertes = () =>
    h.telegram.mock.calls.map((c) => (c[0] as { body: string }).body).join(" | ");

  it.each(["aucune", "non_signee"] as const)(
    "texte non validé (lettre %s) : « NON retenu », prévenir à la main",
    async (lettre) => {
      h.envoyer.mockResolvedValueOnce("texte-non-valide");
      await jouer({ lettre }, "2026-11-01T08:00:00.001Z", "2026-11-01T10:00:00Z");
      expect(alertes()).toContain("e-mail NON retenu : prévenez le formateur à la main");
      expect(alertes()).not.toContain("e-mail retenu");
      expect(marqueur()).toBe(MOTIF_INDEMNITE_A_DECIDER);
    },
  );
});

describe("corrections de relecture — lettre annulée à la main avant la fermeture", () => {
  const annulee = (annuleePar: string) => {
    h.etat.mission = mission({ lettre: "non_signee" });
    (h.etat.mission as { lettreMission: unknown }).lettreMission = {
      annuleeAt: new Date("2026-10-30T08:00:00Z"),
      annuleePar,
      metadata: {},
      signatures: [],
    };
  };
  const passer = async (transition: string) => {
    h.etat.transition = new Date(transition);
    return reevaluerMission(MISSION, "passage", new Date("2026-11-01T10:00:00Z"));
  };

  it("à moins de 72 h : à décider, aucun e-mail", async () => {
    annulee("Administratrice");
    const r = await passer("2026-11-01T09:00:00Z");
    expect(r.action).toBe("mission_fermee");
    expect(marqueur()).toBe(MOTIF_INDEMNITE_A_DECIDER);
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.telegram).toHaveBeenCalledTimes(1);
  });

  it("à plus de 72 h : rien n'est dû, mission marquée pour ne plus être relue", async () => {
    annulee("Administratrice");
    await passer("2026-10-20T09:00:00Z");
    expect(marqueur()).toBe(MOTIF_FERMEE_LETTRE_DEJA_ANNULEE);
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("annulée par le moteur lui-même : rien", async () => {
    annulee("system");
    await passer("2026-11-01T09:00:00Z");
    expect(marqueur()).toBeNull();
  });

  it("le passage horaire relit ces missions", async () => {
    await passerMoteurMissions(new Date("2026-11-01T10:00:00Z"));
    const where = JSON.stringify(h.prisma.missionFormateur.findMany.mock.calls[1]![0]);
    expect(where).toContain('"annuleePar":{"not":"system"}');
  });
});

describe("relecture 2 — la promesse est garée sous le verrou du formateur", () => {
  const annulation = "2026-11-02T10:00:00Z";
  const passage = "2026-11-02T11:00:00Z";
  const alertes = () =>
    h.telegram.mock.calls.map((c) => (c[0] as { body: string }).body).join(" | ");

  it("verrou de rémunération du formateur pris avant de garer", async () => {
    await jouer({}, annulation, passage);
    expect(h.prisma.$executeRawUnsafe.mock.calls.map((c) => c[0]).join()).toContain(
      `remuneration_trainer_${TRAINER}`,
    );
    retenue(5);
  });

  it("déjà garé par l'écran « Missions » : aucun second e-mail, « déjà retenu »", async () => {
    h.prisma.emailOutbox.findFirst.mockResolvedValueOnce({ id: "o-1" });
    await jouer({}, annulation, passage);
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(alertes()).toContain("e-mail déjà retenu");
  });

  it("décision prise entre le marqueur et l'envoi : rien n'est garé", async () => {
    h.journaliser.mockImplementationOnce(async () => {
      h.etat.mission!.lettreBlocageMotif = MOTIF_AUCUNE_INDEMNITE;
      return true;
    });
    await jouer({}, annulation, passage);
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(alertes()).toContain("aucun e-mail, une décision a été prise entre-temps");
  });
});

describe("relecture 2 — lettre générée en console : les écartés sont fermés d'abord", () => {
  const maintenant = new Date("2026-11-02T11:00:00Z");

  it("écarté à moins de 72 h : marqueur « à décider » et une alerte", async () => {
    h.etat.mission = mission({ lettre: "non_signee", sessionStatut: "planifiee", affecte: false });
    h.prisma.missionFormateur.findMany.mockResolvedValueOnce([structuredClone(h.etat.mission)]);
    expect(await fermerEcartesAvantLettreManuelle("s-1", AUTRE, maintenant)).toEqual([]);
    expect(marqueur()).toBe(MOTIF_INDEMNITE_A_DECIDER);
    expect(h.telegram).toHaveBeenCalledTimes(1);
  });

  it("moteur coupé : toutes les lettres vivantes des autres sont à garder", async () => {
    h.prisma.setting.findUnique.mockResolvedValueOnce(null);
    h.prisma.documentGenere.findMany.mockResolvedValueOnce([{ id: LETTRE }]);
    expect(await fermerEcartesAvantLettreManuelle("s-1", AUTRE, maintenant)).toEqual([LETTRE]);
    expect(h.prisma.missionFormateur.updateMany).not.toHaveBeenCalled();
    expect(h.prisma.documentGenere.findMany.mock.calls[0]![0]).toMatchObject({
      where: { sessionId: "s-1", trainerId: { not: AUTRE }, annuleeAt: null },
    });
  });
});

describe("retrait ancien, accord noté hors outil : aucun e-mail tardif", () => {
  const RETRAIT = "2026-10-05T10:00:00.000Z";
  const horsOutil = {
    sessionStatut: "planifiee",
    statut: "retiree",
    affecte: false,
    reponduAt: null,
    accordHorsOutilAt: new Date("2026-10-01T08:00:00Z"),
  };
  const apres = (ms: number) => new Date(Date.parse(RETRAIT) + ms).toISOString();
  const H48 = 48 * 3_600_000;

  async function retire(
    maintenant: string,
    o: Parameters<typeof mission>[0] = {},
    retrait: string | null = RETRAIT,
  ) {
    h.etat.retrait = retrait === null ? null : new Date(retrait);
    return jouer({ ...horsOutil, ...o }, null, maintenant);
  }

  function rienNiMarque(r: Awaited<ReturnType<typeof retire>>) {
    // Le moteur a bien tourné (pas « coupé »).
    expect(r).toEqual({ etape: "close", action: "rien" });
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.prisma.missionFormateur.updateMany).not.toHaveBeenCalled();
    expect(marqueur()).toBeNull();
  }

  it("retrait il y a 30 jours, session à venir : aucun e-mail, rien de garé ni de marqué", async () => {
    rienNiMarque(await retire(apres(30 * 24 * 3_600_000), { jours: [{ date: "2026-12-04" }] }));
  });
  it("48 h pile : l'e-mail part", async () => {
    await retire(apres(H48));
    automatique(3);
  });
  it("48 h + 1 ms : il ne part pas", async () => {
    rienNiMarque(await retire(apres(H48 + 1)));
  });
  it("date du retrait introuvable : traité comme ancien, aucun e-mail", async () => {
    rienNiMarque(await retire("2026-10-07T10:00:00Z", {}, null));
  });
  it("accord donné DANS l'outil, retrait ancien : inchangé", async () => {
    await retire(apres(20 * 24 * 3_600_000), {
      reponduAt: new Date("2026-10-01T08:00:00Z"),
      accordHorsOutilAt: null,
    });
    automatique(3);
  });
  it("à moins de 72 h de la session : toujours « à décider », sans e-mail", async () => {
    // Retrait le 1/11 à 10 h, début le 4/11 à 8 h UTC ; passage 50 h plus tard.
    await retire("2026-11-03T12:00:00Z", {}, "2026-11-01T10:00:00Z");
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(marqueur()).toBe(MOTIF_INDEMNITE_A_DECIDER);
    expect(h.telegram).toHaveBeenCalledTimes(1);
  });
});
